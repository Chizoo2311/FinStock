const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Settings = require('../models/Settings');
const User = require('../models/User');
const LoginOtp = require('../models/LoginOtp');
const { SETTINGS_OTP_EXPIRATION_SECONDS, getOtpExpiryDate } = require('../config/otp');
const { safeAuditLog } = require('../utils/auditLog');
const { actorFromRequest, createForAuthorizedUsers } = require('../utils/notifications');
const { logSuspicious } = require('../utils/suspicious');

const SETTINGS_EDIT_TOKEN_TTL = '10m';

const resolveSettingsOwner = async (req) => {
  const ownerId = req.user?.effectiveUserId || req.user?.ownerId || req.user?.id;
  if (!ownerId) return null;
  return User.findById(ownerId);
};

const resolveSettingsMfaEmail = (user) =>
  String(user?.ownerEmailAddress || user?.businessEmail || '').trim().toLowerCase();

const generateAndSendSettingsOtp = async (email) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const query = LoginOtp.findOne({
    email: normalizedEmail,
    purpose: 'settings_edit',
    used: false,
    expiresAt: { $gt: new Date() }
  });
  const existingRecord = typeof query?.sort === 'function'
    ? await query.sort({ createdAt: -1 })
    : await query;

  if (existingRecord) {
    return { delivered: true, reused: true };
  }

  const otpCode = `${Math.floor(100000 + Math.random() * 900000)}`;
  const otpHash = await bcrypt.hash(otpCode, 10);
  const expiresAt = getOtpExpiryDate(SETTINGS_OTP_EXPIRATION_SECONDS);

  await LoginOtp.deleteMany({ email: normalizedEmail, purpose: 'settings_edit' });
  await LoginOtp.create({
    email: normalizedEmail,
    purpose: 'settings_edit',
    otpHash,
    expiresAt,
    used: false
  });

  try {
    const { sendOtpEmail } = require('../utils/mailer');
    await sendOtpEmail(normalizedEmail, otpCode, { expiresInSeconds: SETTINGS_OTP_EXPIRATION_SECONDS });
    return { delivered: true };
  } catch (mailError) {
    return { delivered: false };
  }
};

const requireSettingsEditToken = async (req, res, next) => {
  try {
    const editToken = req.get('x-settings-edit-token');
    if (!editToken) {
      return res.status(403).json({ message: 'MFA verification is required before editing settings.' });
    }

    const decoded = jwt.verify(editToken, process.env.JWT_SECRET);
    if (decoded?.purpose !== 'settings_edit') {
      return res.status(403).json({ message: 'Invalid settings edit token.' });
    }

    const effectiveUserId = String(req.user?.effectiveUserId || req.user?.ownerId || req.user?.id || '');
    const tokenOwnerId = String(decoded?.ownerId || '');
    const tokenActorId = String(decoded?.actorId || '');
    const requestActorId = String(req.user?.id || '');

    if (!effectiveUserId || tokenOwnerId !== effectiveUserId || !requestActorId || tokenActorId !== requestActorId) {
      return res.status(403).json({ message: 'Settings edit token does not match the active session.' });
    }

    req.settingsEditAccess = decoded;
    return next();
  } catch (error) {
    return res.status(403).json({ message: 'Settings edit token is invalid or expired.' });
  }
};

const normalizeBranding = (branding = {}) => ({
  logoUrl: typeof branding.logoUrl === 'string' ? branding.logoUrl : ''
});

const buildMergedSettings = (settings, user, userId) => {
  if (!settings && !user) return null;

  const company = settings?.company || {};
  const branding = settings?.branding || {};

  return {
    ...(settings || {}),
    userId,
    company: {
      ...company,
      businessName: company.businessName || user?.businessName || '',
      businessType: company.businessType || user?.businessType || '',
      businessAddress: company.businessAddress || company.address || user?.businessAddress || '',
      contactNumber: company.contactNumber || company.phone || user?.contactNumber || '',
      businessEmail: company.businessEmail || company.email || user?.businessEmail || '',
      email: company.email || company.businessEmail || user?.businessEmail || '',
      phone: company.phone || company.contactNumber || user?.contactNumber || '',
      address: company.address || company.businessAddress || user?.businessAddress || ''
    },
    branding: normalizeBranding(branding)
  };
};

// ===== GET SETTINGS =====
const getSettings = async (req, res, next) => {
  try {
    const userId = req.user.effectiveUserId;
    const settings = await Settings.findOne({ userId }).lean();
    const user = await User.findById(userId).lean();
    res.json({ success: true, settings: buildMergedSettings(settings, user, userId) });
  } catch (error) {
    next(error);
  }
};

const requestSettingsEditOtp = async (req, res, next) => {
  try {
    const owner = await resolveSettingsOwner(req);
    const email = resolveSettingsMfaEmail(owner);

    if (!owner || !email) {
      return res.status(403).json({ message: 'Owner/Admin MFA email is not configured.' });
    }

    const result = await generateAndSendSettingsOtp(email);
    if (!result.delivered) {
      return res.status(202).json({
        message: 'OTP generated but email delivery failed; check SMTP settings.',
        email
      });
    }

    return res.json({
      message: result.reused ? 'An OTP is already active. Please check the owner/admin email.' : 'OTP sent to the owner/admin email.',
      email
    });
  } catch (error) {
    next(error);
  }
};

const verifySettingsEditOtp = async (req, res, next) => {
  try {
    const owner = await resolveSettingsOwner(req);
    const email = resolveSettingsMfaEmail(owner);

    if (!owner || !email) {
      return res.status(403).json({ message: 'Owner/Admin MFA email is not configured.' });
    }

    const query = LoginOtp.findOne({ email, purpose: 'settings_edit', used: false });
    const record = typeof query?.sort === 'function'
      ? await query.sort({ createdAt: -1 })
      : await query;
    if (!record || record.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invalid or expired OTP.' });
    }

    const otp = String(req.body?.otp || '').trim();
    const match = await bcrypt.compare(otp, record.otpHash);
    record.attempts += 1;
    await record.save();

    if (!match) {
      return res.status(400).json({ message: 'Invalid OTP.' });
    }

    record.used = true;
    await record.save();
    await LoginOtp.deleteMany({ email, purpose: 'settings_edit' });

    const editToken = jwt.sign(
      {
        purpose: 'settings_edit',
        ownerId: String(owner._id),
        actorId: String(req.user.id),
        email
      },
      process.env.JWT_SECRET,
      { expiresIn: SETTINGS_EDIT_TOKEN_TTL }
    );

    return res.json({
      message: 'MFA verified.',
      email,
      editToken
    });
  } catch (error) {
    next(error);
  }
};

// ===== UPDATE SETTINGS =====
const updateSettings = async (req, res, next) => {
  try {
    const payload = req.body || {};
    const userId = req.user.effectiveUserId;
    const normalizedPayload = { ...payload };
    const existingSettings = await Settings.findOne({ userId }).lean();
    const existingUser = await User.findById(userId).lean();

    if (payload.company) {
      const company = payload.company;
      const existingCompany = buildMergedSettings(existingSettings, existingUser, userId)?.company || {};
      const normalizedCompany = {
        ...existingCompany,
        ...company,
        businessName: company.businessName ?? existingCompany.businessName ?? '',
        businessType: company.businessType ?? existingCompany.businessType ?? '',
        businessAddress: company.businessAddress ?? company.address ?? existingCompany.businessAddress ?? existingCompany.address ?? '',
        contactNumber: company.contactNumber ?? company.phone ?? existingCompany.contactNumber ?? existingCompany.phone ?? '',
        businessEmail: company.businessEmail ?? company.email ?? existingCompany.businessEmail ?? existingCompany.email ?? '',
        address: company.businessAddress ?? company.address ?? existingCompany.businessAddress ?? existingCompany.address ?? '',
        phone: company.contactNumber ?? company.phone ?? existingCompany.contactNumber ?? existingCompany.phone ?? '',
        email: company.businessEmail ?? company.email ?? existingCompany.businessEmail ?? existingCompany.email ?? ''
      };

      normalizedPayload.company = normalizedCompany;

      await User.findByIdAndUpdate(userId, {
        $set: {
          businessName: normalizedCompany.businessName,
          businessType: normalizedCompany.businessType,
          businessAddress: normalizedCompany.businessAddress,
          contactNumber: normalizedCompany.contactNumber,
          businessEmail: normalizedCompany.businessEmail
        }
      });
    }

    if (payload.branding) {
      normalizedPayload.branding = normalizeBranding(payload.branding);
    }

    const updated = await Settings.findOneAndUpdate(
      { userId },
      { $set: normalizedPayload },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    const user = await User.findById(userId).lean();
    const mergedSettings = buildMergedSettings(updated, user, userId);
    await safeAuditLog({
      req,
      entity: 'Settings',
      action: 'Update',
      details: {
        companyUpdated: Boolean(payload.company),
        brandingUpdated: Boolean(payload.branding),
        hasLogo: Boolean(mergedSettings?.branding?.logoUrl),
        logoLength: mergedSettings?.branding?.logoUrl?.length || 0
      }
    });
    const changedSections = [
      payload.company ? 'company information' : '',
      payload.branding ? 'branding' : ''
    ].filter(Boolean);
    const sectionCopy = changedSections.length
      ? changedSections.join(' and ')
      : 'system settings';
    const settingsTab = payload.branding && !payload.company ? 'branding' : 'company';
    await createForAuthorizedUsers({
      ownerId: userId,
      permissionKey: 'settings',
      actionPermissionKey: 'settings',
      category: 'system',
      eventType: 'settings_updated',
      relatedModule: 'Settings',
      severity: 'info',
      title: 'Important Settings Updated',
      description: `The store's ${sectionCopy} ${changedSections.length === 1 ? 'was' : 'were'} updated by ${actorFromRequest(req).actorName}.`,
      route: `/owner/settings?tab=${settingsTab}`,
      actionRoute: `/owner/settings?tab=${settingsTab}`,
      actionLabel: 'View settings',
      entityType: 'Settings',
      entityId: String(updated._id),
      reference: changedSections.map((section) => section.replace(/\b\w/g, (letter) => letter.toUpperCase())).join(', ') || 'System Settings',
      context: actorFromRequest(req).actorName,
      ...actorFromRequest(req),
      metadata: { changedSections, updatedBy: actorFromRequest(req).actorName },
      dedupeKey: `settings-updated:${updated._id}:${crypto.createHash('sha1').update(JSON.stringify(req.body || {})).digest('hex').slice(0, 16)}`
    }).catch(() => null);
    logSuspicious(req, 'sensitive_action', 'settings_update', {
      entityId: updated?._id?.toString?.() || null
    });
    res.json({ success: true, settings: mergedSettings });
  } catch (error) {
    next(error);
  }
};

// ===== EXPORTS =====
module.exports = {
  getSettings,
  requestSettingsEditOtp,
  verifySettingsEditOtp,
  requireSettingsEditToken,
  updateSettings
};
