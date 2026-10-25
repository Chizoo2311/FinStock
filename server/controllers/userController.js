const { resolveArchiveNames } = require('../utils/archiveNames');
const crypto = require('crypto');
const User = require('../models/User');
const { safeAuditLog, serializeDoc: serializeRecord } = require('../utils/auditLog');
const serializeDoc = (doc) => {
  const { password, sessionVersion, ...safeUser } = serializeRecord(doc);
  return safeUser;
};
const { actorFromRequest, createForAuthorizedUsers } = require('../utils/notifications');
const { normalizeRole } = require('./authController');
const { hasOwnerRole } = require('../middleware/auth');
const { canReport } = require('../utils/reportPermissions');
const { releasedContactFields } = require('../utils/deletedAccounts');
const { TEMPORARY_PASSWORD_HOURS, generateTemporaryPassword, temporaryPasswordExpiry } = require('../utils/temporaryPassword');

const NAME_REGEX = /^[A-Za-z\s]+$/;
const REQUIRED_ACCOUNT_PERMISSION = 'settingsAccountsSecurity';
const withRequiredAccountPermission = (permissions = {}) => ({
  ...require('../utils/reportPermissions').normalizeReportPermissions(permissions),
  [REQUIRED_ACCOUNT_PERMISSION]: true
});
// A staff member who manages users may only hand out access they hold themselves, and may not name anyone
// Manager or Supervisor, because those names allow approving item replacements. The owner is not limited.
// Access the account already had (given earlier by the owner) is not a new grant and stays allowed.
const APPROVER_ROLE_NAMES = ['manager', 'supervisor'];
const delegationProblem = (req, permissions, customRoleName, existing = null) => {
  if (hasOwnerRole(req.user)) return null;
  const own = req.user?.permissions || {};
  const before = existing?.permissions || {};
  const extra = Object.keys(permissions || {})
    .filter((key) => key !== REQUIRED_ACCOUNT_PERMISSION && permissions[key] === true && own[key] !== true && before[key] !== true);
  for (const [report, sections] of Object.entries(permissions?.reportAccess || {})) {
    for (const [section, enabled] of Object.entries(sections || {})) {
      if (enabled === true && !canReport(req.user, report, section) && before.reportAccess?.[report]?.[section] !== true) extra.push(`${report}.${section}`);
    }
  }
  if (extra.length) return `You can only give access that you have yourself. Not allowed: ${[...new Set(extra)].join(', ')}. Nothing was changed.`;
  const name = String(customRoleName ?? '').trim().toLowerCase();
  if (customRoleName !== undefined && APPROVER_ROLE_NAMES.includes(name) && String(existing?.customRoleName || '').trim().toLowerCase() !== name) {
    return 'Only the owner can make a staff member a Manager or Supervisor. Nothing was changed.';
  }
  return null;
};

const hasAnyPermissionEnabled = (permissions) => (
  permissions
  && typeof permissions === 'object'
  && Object.values(permissions).some((value) => Boolean(value))
);

// Get all staff users for the current owner
const getAllUsers = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const staff = await User.find({ ownerId: owner._id, accountType: 'staff', archived: { $ne: true } }).lean();
    res.json({
      users: staff.map((user) => ({
        ...serializeDoc(user),
        permissions: withRequiredAccountPermission(user.permissions)
      }))
    });
  } catch (error) {
    next(error);
  }
};

const formatUserResponse = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.ownerEmailAddress,
  role: normalizeRole(user.role),
  customRoleName: user.customRoleName || '',
  ownerContactNumber: user.ownerContactNumber,
  permissions: withRequiredAccountPermission(user.permissions),
  isActive: user.isActive,
  lastActive: user.lastActive,
  lastLogin: user.lastLogin,
  createdAt: user.createdAt,
  archived: user.archived,
  archivedAt: user.archivedAt,
  archivedBy: user.archivedBy
});

const getArchivedUsers = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const users = await User.find({
      ownerId: owner._id,
      accountType: 'staff',
      archived: true,
      archiveDeletedAt: null
    }).sort({ archivedAt: -1, updatedAt: -1 }).lean();

    res.json({ users: (await resolveArchiveNames(users, owner._id)).map(formatUserResponse) });
  } catch (error) {
    next(error);
  }
};

// A phone number belongs to one account within a business (the owner and that owner's staff).
// Other businesses are not checked, and a blank number is always allowed.
const phoneTakenInBusiness = async (ownerId, number, excludeId) => {
  const value = String(number || '').trim();
  if (!value) return false;
  const scope = [{ $or: [{ _id: ownerId }, { ownerId }] }];
  if (excludeId) scope.push({ _id: { $ne: excludeId } });
  return Boolean(await User.findOne({ ownerContactNumber: value, archiveDeletedAt: null, $and: scope }).select('_id').lean());
};

// Create new staff user
const createUser = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { fullName, email, role, permissions, ownerContactNumber, phone, customRoleName } = req.body;
    if (!['employee', 'staff'].includes(role)) {
      return res.status(400).json({ message: 'Staff accounts must use a staff role' });
    }
    const resolvedPermissions = withRequiredAccountPermission(permissions);
    if (!fullName || !email || !role) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (String(fullName).trim().length > 129 || !NAME_REGEX.test(String(fullName).trim())) {
      return res.status(400).json({ message: 'Full name must contain letters and spaces only and be 129 characters or less' });
    }
    if (String(email).trim().length > 64) {
      return res.status(400).json({ message: 'Email must be 64 characters or less' });
    }
    if (!hasAnyPermissionEnabled(resolvedPermissions)) {
      return res.status(400).json({ message: 'At least one permission module is required' });
    }
    const createProblem = delegationProblem(req, resolvedPermissions, customRoleName);
    if (createProblem) return res.status(403).json({ message: createProblem });

    // The server always makes the temporary password; a password sent by the browser is ignored.
    const temporaryPassword = generateTemporaryPassword();
    const normalizedEmail = String(email).trim().toLowerCase();

    const existingUser = await User.findOne({
      $or: [
        { ownerEmailAddress: normalizedEmail },
        { businessEmail: normalizedEmail }
      ]
    });
    if (existingUser?.archiveDeletedAt) {
      // Deleted from the archive before deletions released the email: release it now (on its own this is the
      // state a deletion leaves today, so it stays correct even if adding the new user fails below).
      await User.updateOne({ _id: existingUser._id, archiveDeletedAt: { $ne: null } }, { $set: releasedContactFields(existingUser._id) });
    } else if (existingUser?.archived && String(existingUser.ownerId) === String(owner._id)) {
      return res.status(409).json({ message: 'This email belongs to an archived user. Restore them from Settings > Archive, or delete them there first. The user was not added.' });
    } else if (existingUser) {
      return res.status(409).json({ message: 'User already exists with this email' });
    }
    if (await phoneTakenInBusiness(owner._id, ownerContactNumber || phone)) {
      return res.status(409).json({ message: 'Another account in this business already uses this phone number. The user was not added.' });
    }

    const user = new User({
      fullName,
      ownerEmailAddress: normalizedEmail,
      businessEmail: normalizedEmail,
      ownerContactNumber: ownerContactNumber || phone || '',
      password: temporaryPassword,
      role: normalizeRole(role),
      customRoleName: String(customRoleName || '').trim(),
      accountType: 'staff',
      ownerId: owner._id,
      permissions: resolvedPermissions,
      isActive: true,
      mustChangePassword: true,
      temporaryPasswordExpiresAt: temporaryPasswordExpiry()
    });

    await user.save();

    // The temporary password only lets the person choose their own password at the first sign-in, and expires.
    const { sendEmail } = require('../utils/mailer');
    const loginUrl = process.env.SYSTEM_LOGIN_URL || 'https://fin-stock-six.vercel.app/login';
    const subject = 'Your Account Has Been Created - David Home Finishing Center';
    const html = `
      <div style="font-family:system-ui,Segoe UI,Roboto,Arial;color:#10213d;line-height:1.5">
        <h2>Hello ${fullName.split(' ')[0]},</h2>
        <p>Your staff account for the David Home Finishing Center System has been successfully created by the administrator.</p>
        <p style="margin-bottom:4px"><b>Account Details</b></p>
        <ul style="margin-top:0">
          <li><b>Email:</b> ${normalizedEmail}</li>
          <li><b>Temporary Password:</b> <code style="font-size:15px;background:#f1f5f9;padding:2px 6px;border-radius:4px">${temporaryPassword}</code></li>
        </ul>
        <p>You can now log in using the credentials provided above.</p>
        <p>For your security, you will be asked to change this temporary password as soon as you log in. It expires in ${TEMPORARY_PASSWORD_HOURS} hours. Do not share your password with anyone.</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#1f3bb9;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">Login to Your Account</a></p>
        <p>Welcome to the system! If you experience any login issues, please contact your system administrator for assistance.</p>
        <p>Best regards,<br/>David Home Finishing Center<br/>System Administration</p>
      </div>
    `;
    let invitationDelivered = false;
    try {
      await sendEmail({ to: normalizedEmail, subject, html });
      invitationDelivered = true;
    } catch (mailErr) {
      console.error('Account invitation delivery failed');
    }

    await safeAuditLog({
      req,
      entity: 'User',
      action: 'Create',
      details: { user: serializeDoc(user) }
    });
    await createForAuthorizedUsers({
      ownerId: owner._id,
      permissionKey: 'userManagement',
      actionPermissionKey: 'userManagement',
      category: 'system',
      eventType: 'user_created',
      relatedModule: 'User Management',
      severity: 'success',
      title: 'New User Added',
      description: `${user.fullName} was added as a system user.`,
      route: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionRoute: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionLabel: 'View user',
      entityType: 'User',
      entityId: String(user._id),
      reference: user.fullName,
      context: user.customRoleName || normalizeRole(user.role),
      ...actorFromRequest(req),
      metadata: { userName: user.fullName, role: user.customRoleName || normalizeRole(user.role), status: 'Active' },
      dedupeKey: `user-created:${user._id}`
    }).catch(() => null);

    res.status(201).json({
      message: invitationDelivered ? `User account created. A temporary password was emailed to the user; it expires in ${TEMPORARY_PASSWORD_HOURS} hours.` : 'User account created, but the email with the temporary password could not be sent. Ask the user to choose Forgot Password on the login page to set their password.',
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.ownerEmailAddress,
        role: normalizeRole(user.role),
        customRoleName: user.customRoleName || '',
        ownerContactNumber: user.ownerContactNumber,
        permissions: user.permissions,
        isActive: user.isActive,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    next(error);
  }
};

// Update staff user
const updateUser = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { fullName, email, role, permissions, isActive, ownerContactNumber, phone, customRoleName } = req.body;
    if (role !== undefined && !['employee', 'staff'].includes(role)) {
      return res.status(400).json({ message: 'Staff accounts must use a staff role' });
    }
    const resolvedPermissions = permissions === undefined
      ? undefined
      : withRequiredAccountPermission(permissions);
    if (fullName !== undefined && (String(fullName).trim().length > 129 || !NAME_REGEX.test(String(fullName).trim()))) {
      return res.status(400).json({ message: 'Full name must contain letters and spaces only and be 129 characters or less' });
    }
    if (email !== undefined && String(email).trim().length > 64) {
      return res.status(400).json({ message: 'Email must be 64 characters or less' });
    }
    if (resolvedPermissions !== undefined && !hasAnyPermissionEnabled(resolvedPermissions)) {
      return res.status(400).json({ message: 'At least one permission module is required' });
    }
    // Nobody changes their own role, permissions or status here; another authorized user must do it.
    if (String(req.params.id) === String(req.user.id || req.user._id || '')) {
      return res.status(403).json({ message: 'You cannot change your own account access. Ask the owner or another administrator. Nothing was changed.' });
    }
    if (resolvedPermissions !== undefined || customRoleName !== undefined) {
      const target = await User.findOne({ _id: req.params.id, ownerId: owner._id }).select('permissions customRoleName').lean();
      const editProblem = target ? delegationProblem(req, resolvedPermissions || {}, customRoleName, target) : null;
      if (editProblem) return res.status(403).json({ message: editProblem });
    }
    const normalizedEmail = email === undefined ? undefined : String(email).trim().toLowerCase();
    if (normalizedEmail !== undefined) {
      const emailOwner = await User.findOne({
        _id: { $ne: req.params.id },
        $or: [{ ownerEmailAddress: normalizedEmail }, { businessEmail: normalizedEmail }]
      }).select('_id').lean();
      if (emailOwner) return res.status(409).json({ message: 'Another account already uses this email. Nothing was changed.' });
    }
    if (await phoneTakenInBusiness(owner._id, ownerContactNumber || phone, req.params.id)) {
      return res.status(409).json({ message: 'Another account in this business already uses this phone number. Nothing was changed.' });
    }
    const updatePayload = {
      fullName,
      // Both sign-in email fields change together, so the old address stops working.
      ownerEmailAddress: normalizedEmail,
      businessEmail: normalizedEmail,
      ownerContactNumber: ownerContactNumber || phone,
      role: role ? normalizeRole(role) : undefined,
      customRoleName: customRoleName !== undefined ? String(customRoleName || '').trim() : undefined,
      permissions: resolvedPermissions,
      isActive
    };

    Object.keys(updatePayload).forEach((key) => updatePayload[key] === undefined && delete updatePayload[key]);

    const currentUser = await User.findOne({ _id: req.params.id, ownerId: owner._id, accountType: 'staff' }).lean();
    if (!currentUser) return res.status(404).json({ message: 'User not found' });
    if (normalizedEmail !== undefined && normalizedEmail !== currentUser.ownerEmailAddress) { updatePayload.emailVerified = false; updatePayload.emailVerifiedAt = null; }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, ownerId: owner._id, accountType: 'staff' },
      { $set: updatePayload, $inc: { sessionVersion: 1 } },
      { new: true, runValidators: true }
    ).lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await safeAuditLog({
      req,
      entity: 'User',
      action: 'Update',
      details: { user: serializeDoc(user) }
    });
    await createForAuthorizedUsers({
      ownerId: owner._id,
      permissionKey: 'userManagement',
      actionPermissionKey: 'userManagement',
      category: 'system',
      eventType: 'user_updated',
      relatedModule: 'User Management',
      severity: 'info',
      title: 'User Account Updated',
      description: `${user.fullName}'s account, role, or permissions were updated.`,
      route: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionRoute: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionLabel: 'View user',
      entityType: 'User',
      entityId: String(user._id),
      reference: user.fullName,
      context: user.customRoleName || normalizeRole(user.role),
      ...actorFromRequest(req),
      metadata: { userName: user.fullName, role: user.customRoleName || normalizeRole(user.role), status: user.isActive ? 'Active' : 'Inactive' },
      dedupeKey: `user-updated:${user._id}:${crypto.createHash('sha1').update(JSON.stringify({
        name: user.fullName,
        role: user.customRoleName || normalizeRole(user.role),
        status: user.isActive,
        permissions: user.permissions
      })).digest('hex').slice(0, 16)}`
    }).catch(() => null);

    res.json({
      message: 'User updated successfully',
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.ownerEmailAddress,
        role: normalizeRole(user.role),
        customRoleName: user.customRoleName || '',
        ownerContactNumber: user.ownerContactNumber,
        permissions: user.permissions,
        isActive: user.isActive,
        lastActive: user.lastActive,
        lastLogin: user.lastLogin
      }
    });
  } catch (error) {
    next(error);
  }
};

// Toggle only the isActive status for a staff user
const updateUserStatus = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive must be a boolean' });
    }
    if (String(req.params.id) === String(req.user.id || req.user._id || '')) {
      return res.status(403).json({ message: 'You cannot change your own account status. Nothing was changed.' });
    }

    const user = await User.findOneAndUpdate(
      { _id: req.params.id, ownerId: owner._id, accountType: 'staff' },
      { $set: { isActive }, $inc: { sessionVersion: 1 } },
      { new: true, runValidators: true }
    ).lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await createForAuthorizedUsers({
      ownerId: owner._id,
      permissionKey: 'userManagement',
      actionPermissionKey: 'userManagement',
      category: 'system',
      eventType: isActive ? 'user_activated' : 'user_deactivated',
      relatedModule: 'User Management',
      severity: isActive ? 'success' : 'warning',
      title: isActive ? 'User Account Activated' : 'User Account Deactivated',
      description: `${user.fullName}'s system access was ${isActive ? 'activated' : 'deactivated'}.`,
      route: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionRoute: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionLabel: 'View user',
      entityType: 'User',
      entityId: String(user._id),
      reference: user.fullName,
      context: user.customRoleName || normalizeRole(user.role),
      ...actorFromRequest(req),
      metadata: { userName: user.fullName, role: user.customRoleName || normalizeRole(user.role), status: isActive ? 'Active' : 'Inactive' },
      dedupeKey: `user-status:${user._id}:${isActive}`
    }).catch(() => null);

    res.json({
      message: 'User status updated successfully',
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.ownerEmailAddress,
        role: normalizeRole(user.role),
        customRoleName: user.customRoleName || '',
        ownerContactNumber: user.ownerContactNumber,
        permissions: user.permissions,
        isActive: user.isActive,
        lastActive: user.lastActive,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });

    await safeAuditLog({
      req,
      entity: 'User',
      action: 'StatusUpdate',
      details: { user: serializeDoc(user), isActive }
    });
  } catch (error) {
    next(error);
  }
};

const archiveUser = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (String(req.params.id) === String(req.user.id || req.user._id || '')) {
      return res.status(403).json({ message: 'You cannot archive your own account. Nothing was changed.' });
    }
    const archivedBy = req.user?.fullName || req.user?.email || req.user?.id || 'Unknown user';
    const user = await User.findOneAndUpdate(
      {
        _id: req.params.id,
        ownerId: owner._id,
        accountType: 'staff',
        archived: { $ne: true }
      },
      {
        $set: {
          archived: true,
          archivedAt: new Date(),
          archivedBy,
          isActive: false
        },
        $inc: { sessionVersion: 1 }
      },
      { new: true, runValidators: true }
    ).lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await createForAuthorizedUsers({
      ownerId: owner._id,
      permissionKey: 'userManagement',
      actionPermissionKey: 'userManagement',
      category: 'system',
      eventType: 'user_archived',
      relatedModule: 'User Management',
      severity: 'warning',
      title: 'User Account Archived',
      description: `${user.fullName}'s system account was archived.`,
      route: '/settings?tab=archive',
      actionRoute: '/settings?tab=archive',
      actionLabel: 'View archive',
      entityType: 'User',
      entityId: String(user._id),
      reference: user.fullName,
      context: user.customRoleName || normalizeRole(user.role),
      ...actorFromRequest(req),
      metadata: { userName: user.fullName, role: user.customRoleName || normalizeRole(user.role), status: 'Archived' },
      dedupeKey: `user-archived:${user._id}`
    }).catch(() => null);

    res.json({
      message: 'User archived successfully',
      user: formatUserResponse(user)
    });

    await safeAuditLog({
      req,
      entity: 'User',
      action: 'Archive',
      details: { user: serializeDoc(user) }
    });
  } catch (error) {
    next(error);
  }
};

const restoreUser = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user.effectiveUserId || req.user.ownerId || req.user.id).lean();
    if (!owner) {
      return res.status(404).json({ message: 'User not found' });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: req.params.id,
        ownerId: owner._id,
        accountType: 'staff',
        archived: true,
        archiveDeletedAt: null
      },
      {
        $set: {
          archived: false,
          archivedAt: null,
          archivedBy: '',
          isActive: true
        }
      },
      { new: true, runValidators: true }
    ).lean();

    if (!user) {
      return res.status(404).json({ message: 'Archived user not found' });
    }

    await createForAuthorizedUsers({
      ownerId: owner._id,
      permissionKey: 'userManagement',
      actionPermissionKey: 'userManagement',
      category: 'system',
      eventType: 'user_restored',
      relatedModule: 'User Management',
      severity: 'success',
      title: 'User Account Restored',
      description: `${user.fullName}'s system account was restored.`,
      route: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionRoute: `/user-management?user=${encodeURIComponent(user._id)}`,
      actionLabel: 'View user',
      entityType: 'User',
      entityId: String(user._id),
      reference: user.fullName,
      context: user.customRoleName || normalizeRole(user.role),
      ...actorFromRequest(req),
      metadata: { userName: user.fullName, role: user.customRoleName || normalizeRole(user.role), status: 'Active' },
      dedupeKey: `user-restored:${user._id}`
    }).catch(() => null);

    res.json({
      message: 'User restored successfully',
      user: formatUserResponse(user)
    });

    await safeAuditLog({
      req,
      entity: 'User',
      action: 'Restore',
      details: { user: serializeDoc(user) }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  _test: { delegationProblem },
  getAllUsers,
  getArchivedUsers,
  createUser,
  updateUser,
  updateUserStatus,
  archiveUser,
  restoreUser,
  deleteUser: archiveUser
};
