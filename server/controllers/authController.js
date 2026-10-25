const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const trustedDevices = require('../utils/trustedDevices');
const { generateOtp, reserveOtpAttempt, consumeOtp } = require('../utils/otpSecurity');
const mongoose = require('mongoose');
const User = require('../models/User');
const EmailVerification = require('../models/EmailVerification');
const LoginOtp = require('../models/LoginOtp');
const PasswordReset = require('../models/PasswordReset');
const RegistrationInvite = require('../models/RegistrationInvite');
const { sendOtpEmail } = require('../utils/mailer');
const {
  OTP_EXPIRATION_SECONDS,
  PASSWORD_RESET_EXPIRATION_SECONDS,
  EXPIRED_OTP_MESSAGE,
  getOtpExpiryDate,
  isExpired
} = require('../config/otp');
const { safeAuditLog, logAudit } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const { blacklistToken, getToken } = require('../middleware/auth');
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()]
});

const { PH_MOBILE_REGEX: PHONE_REGEX, PH_MOBILE_MESSAGE } = require('../utils/phone');
const FULL_NAME_REGEX = /^[A-Za-z\s]+$/;

const withPassword = async (query) => (
  typeof query?.select === 'function' ? query.select('+password +passwordHistory') : query
);

// A sign-in lasts one working day at most; the idle timeout usually ends it much sooner.
const LOGIN_SESSION_HOURS = 12;
// Cookie options
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: LOGIN_SESSION_HOURS * 60 * 60 * 1000
};
const MFA_CHALLENGE_COOKIE = 'mfa_challenge';
const PASSWORD_RESET_CHALLENGE_COOKIE = 'password_reset_challenge';
const MFA_CHALLENGE_TTL_SECONDS = 15 * 60;
const PASSWORD_RESET_RESEND_SECONDS = 60;
const PASSWORD_HISTORY_LIMIT = 5;
const PASSWORD_REUSE_MESSAGE = 'Choose a password you have not used recently.';
const PASSWORD_SAME_AS_CURRENT_MESSAGE = 'New password must be different from your current password.';
const { temporaryPasswordExpired } = require('../utils/temporaryPassword');
const TEMPORARY_PASSWORD_EXPIRED_MESSAGE = 'Your temporary password has expired. Choose Forgot Password to set your password, or ask your administrator for help.';
const mfaChallengeCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: MFA_CHALLENGE_TTL_SECONDS * 1000
};
const clearedCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production'
};

const issuePasswordResetChallenge = (record, email, res) => {
  const remainingSeconds = Math.max(1, Math.floor((new Date(record.expiresAt).getTime() - Date.now()) / 1000));
  const challenge = jwt.sign({
    purpose: 'password_reset',
    resetId: String(record._id),
    email: String(email).trim().toLowerCase()
  }, process.env.JWT_SECRET, { expiresIn: remainingSeconds });

  res.cookie(PASSWORD_RESET_CHALLENGE_COOKIE, challenge, {
    ...clearedCookieOptions,
    maxAge: remainingSeconds * 1000
  });
};

const readPasswordResetChallenge = (req, email) => {
  const challenge = req.cookies?.[PASSWORD_RESET_CHALLENGE_COOKIE];
  if (!challenge) return null;
  try {
    const payload = jwt.verify(challenge, process.env.JWT_SECRET);
    const normalizedEmail = String(email || '').trim().toLowerCase();
    return payload?.purpose === 'password_reset' && payload?.email === normalizedEmail
      ? payload
      : null;
  } catch {
    return null;
  }
};

const clearPasswordResetChallenge = (res) => {
  res.clearCookie(PASSWORD_RESET_CHALLENGE_COOKIE, clearedCookieOptions);
};

// Helper Functions
const permissionKeys = [
  'dashboard',
  'productCatalog',
  'stockManagement',
  'inventoryStatus',
  'supplyProcurement',
  'inventoryReports',
  'pointOfSale',
  'applySaleDiscount',
  'transactions',
  'returnsRefunds',
  'paymentsCash',
  'salesReports',
  'userManagement',
  'settingsAccountsSecurity',
  'settings'
];

const withRequiredAccountPermission = (permissions = {}) => ({
  ...permissions,
  settingsAccountsSecurity: true
});

const buildAllPermissions = () =>
  permissionKeys.reduce((acc, key) => {
    acc[key] = true;
    return acc;
  }, {});

const normalizeRole = (role) => {
  if (role === 'owner') return 'admin';
  if (role === 'staff') return 'employee';
  return role;
};

const isStrongPassword = (value) => {
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > 72) return false;
  if (/^(password|qwerty|welcome|letmein|admin|finstock)[^a-z]*$/i.test(value)) return false;
  const lengthOk = value.length >= 8;
  const upper = /[A-Z]/.test(value);
  const lower = /[a-z]/.test(value);
  const number = /[0-9]/.test(value);
  const symbol = /[^A-Za-z0-9]/.test(value);
  return lengthOk && upper && lower && number && symbol;
};

const resolveLoginEmail = (user) => {
  return user?.ownerEmailAddress || user?.businessEmail || '';
};

// Signing in and password recovery use the account's own login email. The Business Email set in Settings is a
// company contact address that nobody verified as the owner's, so it is not accepted here: otherwise whoever reads
// that inbox (for example a shared shop inbox) could reset the owner's password. Older accounts that have only a
// business email keep using it, because for them it is the login email.
const findUserByLoginEmail = (email) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return User.findOne({ _id: null });
  return User.findOne({
    $or: [
      { ownerEmailAddress: normalizedEmail },
      { businessEmail: normalizedEmail, ownerEmailAddress: { $in: [null, ''] } }
    ]
  });
};

const issueMfaChallenge = (user, email, res) => {
  const challenge = jwt.sign(
    {
      purpose: 'login_mfa',
      userId: String(user._id),
      sessionVersion: user.sessionVersion || 0,
      email: String(email).trim().toLowerCase()
    },
    process.env.JWT_SECRET,
    { expiresIn: MFA_CHALLENGE_TTL_SECONDS }
  );
  res.cookie(MFA_CHALLENGE_COOKIE, challenge, mfaChallengeCookieOptions);
};

const readMfaChallenge = (req, email) => {
  const challenge = req.cookies?.[MFA_CHALLENGE_COOKIE];
  if (!challenge) return null;

  try {
    const payload = jwt.verify(challenge, process.env.JWT_SECRET);
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (payload.purpose !== 'login_mfa' || payload.email !== normalizedEmail || !payload.userId) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
};

const clearMfaChallenge = (res) => {
  res.clearCookie(MFA_CHALLENGE_COOKIE, clearedCookieOptions);
};

const rejectMissingMfaChallenge = (res) => res.status(401).json({
  message: 'Your MFA login challenge has expired. Enter your email and password again.',
  requiresPrimaryLogin: true
});

const recentPasswordHashes = (user) => [
  user?.password,
  ...(Array.isArray(user?.passwordHistory) ? user.passwordHistory.map((entry) => entry?.hash) : [])
].filter(Boolean).slice(0, PASSWORD_HISTORY_LIMIT + 1);

const assertPasswordNotRecentlyUsed = async (user, candidatePassword) => {
  for (const hash of recentPasswordHashes(user)) {
    if (await bcrypt.compare(String(candidatePassword), hash)) {
      const error = new Error(PASSWORD_REUSE_MESSAGE);
      error.status = 400;
      throw error;
    }
  }
};

const passwordHistoryPush = (user) => ({
  $each: [{ hash: user.password, changedAt: new Date() }],
  $position: 0,
  $slice: PASSWORD_HISTORY_LIMIT
});

const invalidateExistingLoginSession = async (req, res) => {
  const existingToken = getToken(req);
  if (existingToken) await blacklistToken(existingToken);
  res.clearCookie('token', clearedCookieOptions);
  clearMfaChallenge(res);
};

const hashInviteToken = (token) =>
  crypto.createHash('sha256').update(String(token || '').trim()).digest('hex');

const findValidRegistrationInvite = async (token) => {
  const tokenHash = hashInviteToken(token);
  return RegistrationInvite.findOne({
    tokenHash,
    purpose: 'owner_registration',
    usedAt: null,
    expiresAt: { $gt: new Date() }
  });
};

const findActiveOtpRecord = async (Model, email) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return null;

  const query = Model.findOne({
    email: normalizedEmail,
    ...(Model === LoginOtp ? { purpose: 'login' } : {}),
    used: false,
    attempts: { $lt: 5 },
    expiresAt: { $gt: new Date() }
  });
  const record = typeof query?.sort === 'function'
    ? await query.sort({ createdAt: -1 })
    : await query;

  return record || null;
};

const generateAndSendEmailOtp = async (email) => {
  const existingRecord = await findActiveOtpRecord(EmailVerification, email);
  if (existingRecord) {
    // An active code is reused rather than reissued, so the client must count
    // down to the original expiry instead of restarting a fresh minute.
    return { delivered: true, reused: true, expiresAt: existingRecord.expiresAt };
  }

  const otpCode = generateOtp();
  const otpHash = await bcrypt.hash(otpCode, 10);
  const expiresAt = getOtpExpiryDate();

  await EmailVerification.deleteMany({ email: email.toLowerCase() });
  await EmailVerification.create({
    email: email.toLowerCase(),
    otpHash,
    expiresAt,
    used: false
  });

  try {
    await sendOtpEmail(email, otpCode, { expiresInSeconds: OTP_EXPIRATION_SECONDS });
    return { delivered: true, expiresAt };
  } catch (mailError) {
    logger.warn('Email verification send failed', { message: mailError.message });
    return { delivered: false, expiresAt };
  }
};

const generateAndSendLoginOtp = async (email) => {
  const otpCode = generateOtp();
  const otpHash = await bcrypt.hash(otpCode, 10);
  const expiresAt = getOtpExpiryDate();

  // Any previous login code is dropped first, so only the newest one verifies.
  await LoginOtp.deleteMany({ email: email.toLowerCase() });
  await LoginOtp.create({
    email: email.toLowerCase(),
    purpose: 'login',
    otpHash,
    expiresAt,
    used: false
  });

  try {
    await sendOtpEmail(email, otpCode, { expiresInSeconds: OTP_EXPIRATION_SECONDS });
    return { delivered: true, expiresAt };
  } catch (mailError) {
    logger.warn('Login OTP send failed', { message: mailError.message });
    return { delivered: false, expiresAt };
  }
};

const issueLoginToken = async (user, res, { persisted = false, authenticationMethods = ['password', 'email_otp'], trustedUntil, req } = {}) => {
  if (!persisted) {
    user.lastLogin = new Date();
    await user.save();
  }

  const resolvedPermissions = normalizeRole(user.role) === 'admin'
    ? buildAllPermissions()
    : withRequiredAccountPermission(user.permissions);

  const token = jwt.sign(
    {
      id: user._id,
      ownerId: (user.ownerId || user._id).toString(),
      sessionVersion: user.sessionVersion || 0,
      loginSessionVersion: user.loginSessionVersion || 0,
      jti: crypto.randomUUID(),
      mfaVerified: true,
      authenticationMethods
    },
    process.env.JWT_SECRET,
    { expiresIn: `${LOGIN_SESSION_HOURS}h` }
  );

  await require('../utils/activeSessions').track(req, token, jwt.decode(token));
  res.cookie('token', token, cookieOptions);
  await safeAuditLog({
    ownerId: user.ownerId || user._id,
    actorId: user.ownerEmailAddress || user.businessEmail || String(user._id),
    actor: user.ownerEmailAddress || user.businessEmail || user.fullName || '',
    entity: 'Auth',
    action: 'Login',
    details: {
      userId: user._id.toString(),
      role: normalizeRole(user.role),
      authenticationMethods
    }
  });
  res.json({
    message: 'Login successful',
    ...(trustedUntil ? { trustedUntil } : {}),
    user: {
      id: user._id,
      businessName: user.businessName,
      fullName: user.fullName,
      email: user.ownerEmailAddress,
      role: normalizeRole(user.role),
      customRoleName: user.customRoleName || '',
      accountType: user.accountType || '',
      permissions: resolvedPermissions,
      ownerId: user.ownerId ? user.ownerId.toString() : undefined
    }
  });
};

// Controller Methods
const register = async (req, res, next) => {
  let session;
  try {
    const {
      inviteToken,
      businessName,
      businessType,
      businessAddress,
      contactNumber,
      businessEmail,
      fullName,
      ownerContactNumber,
      ownerEmailAddress,
      password,
      confirmPassword
    } = req.body;

    const requestHash = crypto.createHmac('sha256', process.env.JWT_SECRET).update(JSON.stringify([businessEmail, ownerEmailAddress, password, fullName, businessName, businessType, businessAddress, contactNumber, ownerContactNumber])).digest('hex');
    const findCompletedRegistration = () => RegistrationInvite.findOne({ tokenHash: hashInviteToken(inviteToken), usedAt: { $ne: null }, requestHash });
    const prior = await findCompletedRegistration();
    if (prior) return res.status(201).json(prior.result);
    const invite = await findValidRegistrationInvite(inviteToken);
    if (!invite) {
      const completed = await findCompletedRegistration();
      if (completed) return res.status(201).json(completed.result);
      return res.status(403).json({ message: 'Invalid or expired registration invite' });
    }

    if (!businessName || !businessType || !businessAddress || !contactNumber || !businessEmail || !fullName || !ownerContactNumber || !ownerEmailAddress) {
      return res.status(400).json({ message: 'Please fill in all required fields' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match' });
    }
    if (!PHONE_REGEX.test(String(contactNumber).trim())) {
      return res.status(400).json({ message: `Business contact number ${PH_MOBILE_MESSAGE}` });
    }
    if (!FULL_NAME_REGEX.test(String(fullName).trim())) {
      return res.status(400).json({ message: 'Full name must contain letters and spaces only' });
    }
    if (!PHONE_REGEX.test(String(ownerContactNumber).trim())) {
      return res.status(400).json({ message: `Contact number ${PH_MOBILE_MESSAGE}` });
    }

    const existingUser = await User.findOne({
      $or: [
        { businessEmail: String(businessEmail).trim().toLowerCase() },
        { ownerEmailAddress: String(ownerEmailAddress).trim().toLowerCase() }
      ]
    });

    if (existingUser) {
      const completed = await findCompletedRegistration();
      if (completed) return res.status(201).json(completed.result);
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    const user = new User({
      businessName: String(businessName).trim(),
      businessType: String(businessType).trim(),
      businessAddress: String(businessAddress).trim(),
      contactNumber: String(contactNumber).trim(),
      businessEmail: String(businessEmail).trim().toLowerCase(),
      fullName: String(fullName).trim(),
      ownerContactNumber: String(ownerContactNumber).trim(),
      ownerEmailAddress: String(ownerEmailAddress).trim().toLowerCase(),
      password,
      role: 'admin',
      accountType: 'owner',
      permissions: buildAllPermissions()
    });

    let result = {
      message: 'Account created. Sign in to verify your email.',
      user: {
        id: user._id,
        businessName: user.businessName,
        fullName: user.fullName,
        email: user.ownerEmailAddress,
        role: normalizeRole(user.role),
        customRoleName: user.customRoleName || '',
        accountType: user.accountType || '',
        permissions: buildAllPermissions(),
        ownerId: user.ownerId ? user.ownerId.toString() : null
      }
    };

    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const claimed = await RegistrationInvite.findOneAndUpdate({
        _id: invite._id, usedAt: null, expiresAt: { $gt: new Date() }
      }, { $set: { usedAt: new Date(), requestHash, result } }, { new: true, session });
      if (!claimed) {
        const completed = await RegistrationInvite.findOne({ _id: invite._id, requestHash, usedAt: { $ne: null } }).session(session);
        if (completed) { result = completed.result; return; }
        const error = new Error('Registration invite already used or expired. No account was created by this request.');
        error.status = 409;
        throw error;
      }
      await User.create([{ ...user.toObject(), password }], { session });
      await logAudit({ ownerId: user._id, actorId: String(user._id), entity: 'User', action: 'Register', details: { userId: String(user._id), email: user.ownerEmailAddress }, session });
    });

    res.clearCookie('token', clearedCookieOptions);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  } finally { if (session) await session.endSession(); }
};

const validateRegistrationInvite = async (req, res, next) => {
  try {
    const token = String(req.query?.token || '').trim();
    const invite = await findValidRegistrationInvite(token);
    if (!invite) {
      return res.status(403).json({ valid: false, message: 'Invalid or expired registration invite' });
    }

    return res.json({
      valid: true,
      expiresAt: invite.expiresAt
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password, role } = req.body;

    const user = await withPassword(findUserByLoginEmail(email));

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.isActive || user.archived) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (role) {
      const normalizedRole = normalizeRole(role);
      const userRole = normalizeRole(user.role);
      if (normalizedRole !== userRole) {
        return res.status(401).json({ message: 'Invalid email or password' });
      }
    }

    // A temporary password from Add User never opens a session: it only leads to choosing a new password.
    if (user.mustChangePassword) {
      if (temporaryPasswordExpired(user)) {
        return res.status(401).json({ message: TEMPORARY_PASSWORD_EXPIRED_MESSAGE, temporaryPasswordExpired: true });
      }
      return res.status(403).json({
        message: 'Choose a new password to finish signing in.',
        requiresPasswordChange: true,
        email: resolveLoginEmail(user),
        expiresAt: user.temporaryPasswordExpiresAt
      });
    }

    // Replace any previous session only after validating primary credentials.
    await invalidateExistingLoginSession(req, res);

    if (!user.emailVerified) {
      const loginEmail = resolveLoginEmail(user);
      if (!loginEmail) {
        return res.status(403).json({ message: 'Email verification required' });
      }
      const verificationResult = await generateAndSendEmailOtp(loginEmail);
      return res.status(403).json({
        message: 'Email not verified. OTP sent to your email.',
        requiresEmailVerification: true,
        email: loginEmail,
        expiresAt: verificationResult.expiresAt,
        expiresInSeconds: OTP_EXPIRATION_SECONDS
      });
    }

    const loginEmail = resolveLoginEmail(user);
    if (!loginEmail) {
      logSuspicious(req, 'auth_login', 'mfa_email_missing', {
        ownerId: (user.ownerId || user._id).toString(),
        userId: user._id.toString()
      });
      return res.status(403).json({ message: 'MFA is required but no login email is configured' });
    }

    const trustedDevice = await trustedDevices.findTrustedDevice(req, user);
    if (trustedDevice) {
      return await issueLoginToken(user, res, { req, authenticationMethods: ['password', 'trusted_device'] });
    }

    const result = await generateAndSendLoginOtp(loginEmail);
    issueMfaChallenge(user, loginEmail, res);
    if (!result.delivered) {
      return res.status(202).json({
        message: 'MFA required. OTP generated but email delivery failed; check SMTP settings.',
        requiresMfa: true,
        email: loginEmail,
        expiresAt: result.expiresAt,
        expiresInSeconds: OTP_EXPIRATION_SECONDS
      });
    }

    return res.status(202).json({
      message: 'MFA required. OTP sent to your email.',
      requiresMfa: true,
      email: loginEmail,
      expiresAt: result.expiresAt,
      expiresInSeconds: OTP_EXPIRATION_SECONDS
    });
  } catch (error) {
    next(error);
  }
};

const requestEmailOtp = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await findUserByLoginEmail(email);

    // The same answer whether the address has an account, is already verified, or neither,
    // so this endpoint cannot be used to find out which emails are registered.
    const neutralReply = { message: 'If this email needs verification, a code has been sent to it.' };
    if (!user) {
      logSuspicious(req, 'auth_request_email_otp', 'user_not_found', { email });
      return res.json(neutralReply);
    }

    if (user.emailVerified) {
      return res.json(neutralReply);
    }

    const result = await generateAndSendEmailOtp(email);
    const expiryFields = {
      expiresAt: result.expiresAt,
      expiresInSeconds: OTP_EXPIRATION_SECONDS
    };
    if (result.reused) {
      return res.json({
        message: 'An OTP is already active. Please check your email.',
        ...expiryFields
      });
    }
    if (!result.delivered) {
      return res.status(202).json({
        message: 'OTP generated. Email delivery failed; check SMTP settings.',
        ...expiryFields
      });
    }
    return res.json({ message: 'OTP sent', ...expiryFields });
  } catch (error) {
    next(error);
  }
};

const requestLoginOtp = async (req, res, next) => {
  try {
    const { email } = req.body;
    const challenge = readMfaChallenge(req, email);
    if (!challenge) return rejectMissingMfaChallenge(res);

    const user = await findUserByLoginEmail(email);

    if (!user) {
      logSuspicious(req, 'auth_request_login_otp', 'user_not_found', { email });
      return res.status(404).json({ message: 'User not found' });
    }

    if (String(user._id) !== challenge.userId || !user.isActive || user.archived || (challenge.sessionVersion || 0) !== (user.sessionVersion || 0)) {
      return rejectMissingMfaChallenge(res);
    }

    if (!user.emailVerified) {
      return res.status(403).json({ message: 'Email verification required' });
    }

    const result = await generateAndSendLoginOtp(email);
    const expiryFields = {
      expiresAt: result.expiresAt,
      expiresInSeconds: OTP_EXPIRATION_SECONDS
    };
    if (!result.delivered) {
      return res.status(202).json({
        message: 'OTP generated. Email delivery failed; check SMTP settings.',
        ...expiryFields
      });
    }
    return res.json({
      message: 'OTP sent',
      ...expiryFields
    });
  } catch (error) {
    next(error);
  }
};

const verifyLoginOtp = async (req, res, next) => {
  try {
    const { email, otp, role } = req.body;
    const challenge = readMfaChallenge(req, email);
    if (!challenge) return rejectMissingMfaChallenge(res);

    if (req.body.trustDevice === true) {
      const { user, device, token } = await trustedDevices.verifyAndTrust(req, challenge);
      trustedDevices.setTrustCookie(res, token, device.expiresAt, req);
      clearMfaChallenge(res);
      return await issueLoginToken(user, res, { req, persisted: true, trustedUntil: device.expiresAt });
    }

    const loginOtpQuery = LoginOtp.findOne({ email: email.toLowerCase(), purpose: 'login', used: false });
    const record = typeof loginOtpQuery?.sort === 'function'
      ? await loginOtpQuery.sort({ createdAt: -1 })
      : await loginOtpQuery;
    if (!record) {
      logSuspicious(req, 'auth_verify_login_otp', 'invalid_or_expired', { email });
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }
    if (isExpired(record.expiresAt)) {
      logSuspicious(req, 'auth_verify_login_otp', 'otp_expired', { email });
      return res.status(400).json({ message: EXPIRED_OTP_MESSAGE, expired: true });
    }

    const reserved = await reserveOtpAttempt(LoginOtp, record);
    if (!reserved) return res.status(429).json({ message: 'This code is expired or has too many attempts. Request a new code.' });
    const match = await bcrypt.compare(String(otp), reserved.otpHash);
    if (!match) {
      logSuspicious(req, 'auth_verify_login_otp', 'invalid_code', { email });
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    const user = await findUserByLoginEmail(email);

    if (!user) {
      logSuspicious(req, 'auth_verify_login_otp', 'user_not_found', { email });
      return res.status(404).json({ message: 'User not found' });
    }

    if (String(user._id) !== challenge.userId || (challenge.sessionVersion || 0) !== (user.sessionVersion || 0)) {
      logSuspicious(req, 'auth_verify_login_otp', 'challenge_user_mismatch', { email });
      return rejectMissingMfaChallenge(res);
    }

    if (!user.isActive || user.archived) {
      logSuspicious(req, 'auth_verify_login_otp', 'account_deactivated', {
        ownerId: (user.ownerId || user._id).toString(),
        userId: user._id.toString()
      });
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({ message: 'Email verification required' });
    }

    if (role) {
      const normalizedRole = normalizeRole(role);
      const userRole = normalizeRole(user.role);
      if (normalizedRole !== userRole) {
        logSuspicious(req, 'auth_verify_login_otp', 'role_mismatch', {
          ownerId: (user.ownerId || user._id).toString(),
          userId: user._id.toString(),
          requestedRole: normalizedRole,
          actualRole: userRole
        });
        return res.status(403).json({ message: 'Access denied for this role' });
      }
    }

    if (!await consumeOtp(LoginOtp, record)) return res.status(400).json({ message: 'This code has already been used. Request a new code.' });
    clearMfaChallenge(res);

    return await issueLoginToken(user, res, { req });
  } catch (error) {
    if (req.body.trustDevice === true) {
      return res.status(error.trustedDeviceError ? error.status : 503).json({
        message: error.trustedDeviceError ? error.message : 'Verification could not be confirmed. Retry with the same code and device choice; if it expired, sign in again.',
        ...(error.status === 401 ? { requiresPrimaryLogin: true } : {})
      });
    }
    next(error);
  }
};

const verifyEmailOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    const emailOtpQuery = EmailVerification.findOne({ email: email.toLowerCase(), used: false });
    const record = typeof emailOtpQuery?.sort === 'function'
      ? await emailOtpQuery.sort({ createdAt: -1 })
      : await emailOtpQuery;
    if (!record) {
      logSuspicious(req, 'auth_verify_email_otp', 'invalid_or_expired', { email });
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }
    if (isExpired(record.expiresAt)) {
      logSuspicious(req, 'auth_verify_email_otp', 'otp_expired', { email });
      return res.status(400).json({ message: EXPIRED_OTP_MESSAGE, expired: true });
    }

    const reserved = await reserveOtpAttempt(EmailVerification, record);
    if (!reserved) return res.status(429).json({ message: 'This code is expired or has too many attempts. Request a new code.' });
    const match = await bcrypt.compare(String(otp), reserved.otpHash);
    if (!match) {
      logSuspicious(req, 'auth_verify_email_otp', 'invalid_code', { email });
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    const user = await findUserByLoginEmail(email);

    if (!user) {
      logSuspicious(req, 'auth_verify_email_otp', 'user_not_found', { email });
      return res.status(404).json({ message: 'User not found' });
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const consumed = await EmailVerification.findOneAndUpdate({
          _id: record._id, used: false, expiresAt: { $gt: new Date() }
        }, { $set: { used: true } }, { new: true, session });
        if (!consumed) { const error = new Error('Code already used or expired. Request a new code.'); error.status = 400; throw error; }
        const changed = await User.updateOne({ _id: user._id, isActive: true, archived: { $ne: true } }, {
          $set: { emailVerified: true, emailVerifiedAt: new Date() }
        }, { session });
        if (!changed.matchedCount) { const error = new Error('Account changed. Request a new code.'); error.status = 409; throw error; }
      });
    } finally { await session.endSession(); }

    res.json({ message: 'Email verified' });
  } catch (error) {
    next(error);
  }
};

const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user) return res.status(409).json({ message: 'Account changed. Sign in again before retrying. Nothing changed.' });
    const profile = user.toObject();
    profile.role = normalizeRole(profile.role);
    profile.permissions = normalizeRole(profile.role) === 'admin'
      ? buildAllPermissions()
      : withRequiredAccountPermission(profile.permissions);

    res.json({ user: profile });
  } catch (error) {
    next(error);
  }
};

const profileUpdateFields = [
  'businessName',
  'businessType',
  'businessAddress',
  'contactNumber',
  'businessEmail',
  'fullName',
  'ownerContactNumber',
  'ownerEmailAddress'
];

const updateProfile = async (req, res, next) => {
  try {
    const updates = {};
    profileUpdateFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const currentUser = await withPassword(User.findById(req.user.id));
    if (!currentUser) return res.status(401).json({ message: 'Account unavailable. Please sign in again.' });
    const emailChanged = updates.ownerEmailAddress !== undefined && updates.ownerEmailAddress !== currentUser.ownerEmailAddress;
    if (emailChanged) {
      if (!req.body.currentPassword || !await currentUser.comparePassword(req.body.currentPassword)) {
        return res.status(403).json({ message: 'Enter your current password to change your sign-in email. Nothing changed.' });
      }
      updates.emailVerified = false; updates.emailVerifiedAt = null;
    }
    const user = await User.findOneAndUpdate(
      { _id: req.user.id, sessionVersion: currentUser.sessionVersion === 0 ? { $in: [0, null] } : currentUser.sessionVersion, isActive: true, archived: { $ne: true } },
      { $set: updates, ...(emailChanged ? { $inc: { sessionVersion: 1 } } : {}) },
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) return res.status(409).json({ message: 'Account changed. Sign in again before retrying. Nothing changed.' });
    const profile = user.toObject();
    profile.role = normalizeRole(profile.role);
    profile.permissions = normalizeRole(profile.role) === 'admin'
      ? buildAllPermissions()
      : withRequiredAccountPermission(profile.permissions);

    if (emailChanged) res.clearCookie('token', clearedCookieOptions);
    res.json({ message: emailChanged ? 'Email changed. Sign in to verify the new address.' : 'Profile updated successfully', user: profile, requiresLogin: emailChanged });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await withPassword(User.findById(req.user.id));

    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }
    if (await bcrypt.compare(String(newPassword), user.password)) {
      return res.status(400).json({ message: PASSWORD_SAME_AS_CURRENT_MESSAGE });
    }
    await assertPasswordNotRecentlyUsed(user, newPassword);

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const changed = await User.updateOne({ _id: user._id, password: user.password, isActive: true, archived: { $ne: true } }, {
      $set: { password: passwordHash },
      $push: { passwordHistory: passwordHistoryPush(user) },
      $inc: { sessionVersion: 1 }
    });
    if (!changed.modifiedCount) return res.status(409).json({ message: 'Your account changed. Sign in again before retrying.' });
    res.clearCookie('token', clearedCookieOptions);
    clearMfaChallenge(res);
    await safeAuditLog({ req, entity: 'Auth', action: 'Password Change', details: { userId: String(user._id) } });
    res.json({ message: 'Password changed. Please sign in again on all devices.', requiresLogin: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const token = getToken(req);
    if (token) {
      await blacklistToken(token);
    }
    // Update lastActive on logout
    if (req.user?.id || req.user?._id) {
      try {
        await User.findByIdAndUpdate(req.user.id || req.user._id, { lastActive: new Date() });
      } catch (e) { /* non-critical */ }
    }
    res.clearCookie('token', clearedCookieOptions);
    clearMfaChallenge(res);
    await safeAuditLog({
      req,
      entity: 'Auth',
      action: 'Logout',
      details: {
        userId: req.user?.id || req.user?._id || null,
        role: req.user?.role || null
      }
    });
    clearPasswordResetChallenge(res);
    res.json({ message: 'Logged out successfully' });
  } catch (error) { next(error); }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const normalizedEmail = email.toLowerCase();
    clearPasswordResetChallenge(res);

    const user = await findUserByLoginEmail(email);

    if (!user || !user.isActive || user.archived) {
      return res.json({ message: 'If this account can be recovered, a verification code has been sent.',
        expiresAt: getOtpExpiryDate(PASSWORD_RESET_EXPIRATION_SECONDS).toISOString(),
        expiresInSeconds: PASSWORD_RESET_EXPIRATION_SECONDS,
        resendAvailableAt: new Date(Date.now() + PASSWORD_RESET_RESEND_SECONDS * 1000).toISOString() });
    }

    const latestQuery = PasswordReset.findOne({ email: normalizedEmail, used: false });
    const latestRecord = typeof latestQuery?.sort === 'function'
      ? await latestQuery.sort({ createdAt: -1 })
      : await latestQuery;
    if (latestRecord?.createdAt) {
      const resendAvailableAt = new Date(latestRecord.createdAt).getTime() + PASSWORD_RESET_RESEND_SECONDS * 1000;
      if (resendAvailableAt > Date.now()) {
        return res.status(429).json({
          message: 'Please wait before requesting another verification code.',
          resendAvailableAt: new Date(resendAvailableAt).toISOString()
        });
      }
    }

    const otpCode = generateOtp();
    const otpHash = await bcrypt.hash(otpCode, 10);
    const expiresAt = getOtpExpiryDate(PASSWORD_RESET_EXPIRATION_SECONDS);

    await PasswordReset.deleteMany({ email: normalizedEmail });
    const resetRecord = await PasswordReset.create({
      email: normalizedEmail,
      userId: user._id,
      sessionVersion: user.sessionVersion || 0,
      otpHash,
      expiresAt,
      used: false
    });

    try {
      // Sent to the account's login email, never to whatever address was typed.
      const deliveryId = await sendOtpEmail(resolveLoginEmail(user) || normalizedEmail, otpCode, { expiresInSeconds: PASSWORD_RESET_EXPIRATION_SECONDS });
      if (!deliveryId) throw new Error('The email provider did not confirm delivery');
      res.json({
        message: 'If this account can be recovered, a verification code has been sent.',
        expiresAt: expiresAt.toISOString(),
        expiresInSeconds: PASSWORD_RESET_EXPIRATION_SECONDS,
        resendAvailableAt: new Date(Date.now() + PASSWORD_RESET_RESEND_SECONDS * 1000).toISOString()
      });
    } catch (mailError) {
      await PasswordReset.deleteMany({ _id: resetRecord._id });
      logger.error('Password reset email delivery failed', { message: mailError.message });
      res.status(502).json({
        message: 'We were unable to send a verification code to your email address. Please try again in a moment.'
      });
    }
  } catch (error) {
    next(error);
  }
};

const verifyOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    const resetOtpQuery = PasswordReset.findOne({ email: email.toLowerCase(), used: false });
    const record = typeof resetOtpQuery?.sort === 'function'
      ? await resetOtpQuery.sort({ createdAt: -1 })
      : await resetOtpQuery;
    if (!record || record.expiresAt < new Date()) {
      logSuspicious(req, 'auth_verify_otp', 'invalid_or_expired', { email });
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const reserved = await reserveOtpAttempt(PasswordReset, record);
    if (!reserved) return res.status(429).json({ message: 'This code is expired or has too many attempts. Request a new code.' });
    const match = await bcrypt.compare(String(otp), reserved.otpHash);
    if (!match) {
      logSuspicious(req, 'auth_verify_otp', 'invalid_code', { email });
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    const verified = await PasswordReset.findOneAndUpdate({
      _id: record._id, used: false, verifiedAt: null, expiresAt: { $gt: new Date() }
    }, { $set: { verifiedAt: new Date() } }, { new: true });
    if (!verified) return res.status(400).json({ message: 'This code has already been verified. Request a new code if needed.' });
    issuePasswordResetChallenge(verified, email, res);
    res.json({ message: 'Verification code confirmed.' });
  } catch (error) {
    next(error);
  }
};

// First sign-in with a temporary password: check it again, then replace it with the person's own password.
// Knowing the emailed password also proves the email, so the normal sign-in code follows with the new password.
const completeTemporaryPassword = async (req, res, next) => {
  try {
    const { email, temporaryPassword, newPassword } = req.body;
    const user = await withPassword(findUserByLoginEmail(email));
    if (!user || !user.isActive || user.archived || !await user.comparePassword(temporaryPassword)) {
      // A repeated submit after success: the new password is already in place.
      if (user && !user.mustChangePassword && await user.comparePassword(newPassword)) {
        return res.json({ message: 'Password set. Sign in with your new password.', passwordChanged: true });
      }
      return res.status(401).json({ message: 'Email or temporary password is incorrect. Nothing changed.' });
    }
    if (!user.mustChangePassword) {
      return res.status(409).json({ message: 'This account already has its own password. Sign in with it.' });
    }
    if (temporaryPasswordExpired(user)) {
      return res.status(401).json({ message: TEMPORARY_PASSWORD_EXPIRED_MESSAGE, temporaryPasswordExpired: true });
    }
    if (String(newPassword) === String(temporaryPassword)) {
      return res.status(400).json({ message: PASSWORD_SAME_AS_CURRENT_MESSAGE });
    }
    await assertPasswordNotRecentlyUsed(user, newPassword);

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const changed = await User.updateOne({ _id: user._id, password: user.password, mustChangePassword: true, isActive: true, archived: { $ne: true } }, {
      $set: {
        password: passwordHash,
        mustChangePassword: false,
        temporaryPasswordExpiresAt: null,
        ...(user.emailVerified ? {} : { emailVerified: true, emailVerifiedAt: new Date() })
      },
      $push: { passwordHistory: passwordHistoryPush(user) },
      $inc: { sessionVersion: 1 }
    });
    if (!changed.modifiedCount) return res.status(409).json({ message: 'Your account changed. Sign in again. No password was changed.' });
    await safeAuditLog({
      ownerId: user.ownerId || user._id,
      actorId: String(user._id),
      actor: user.ownerEmailAddress || user.businessEmail || user.fullName || '',
      entity: 'Auth',
      action: 'Password Change',
      details: { userId: String(user._id), replacedTemporaryPassword: true }
    });
    res.json({ message: 'Password set. Sign in with your new password.', passwordChanged: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  let session;
  try {
    const { email, newPassword } = req.body;
    const challenge = readPasswordResetChallenge(req, email);
    if (!challenge) {
      logSuspicious(req, 'auth_reset_password', 'missing_or_invalid_challenge', { email });
      return res.status(403).json({ message: 'Verify your password reset code before choosing a new password.' });
    }

    const resetOtpQuery = PasswordReset.findOne({
      _id: challenge.resetId,
      email: email.toLowerCase(),
      verifiedAt: { $ne: null }
    });
    const record = typeof resetOtpQuery?.sort === 'function'
      ? await resetOtpQuery.sort({ createdAt: -1 })
      : await resetOtpQuery;
    if (!record) {
      logSuspicious(req, 'auth_reset_password', 'invalid_or_expired', { email });
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    if (!record.userId || record.expiresAt < new Date()) {
      logSuspicious(req, 'auth_reset_password', 'otp_expired', { email });
      return res.status(400).json({ message: 'OTP expired' });
    }

    const completionHash = crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${challenge.resetId}:${newPassword}`).digest('hex');
    if (record.used) {
      if (record.completionHash !== completionHash) return res.status(400).json({ message: 'Reset code already used. Request a new code.' });
      clearPasswordResetChallenge(res);
      return res.json({ message: 'Password reset successful' });
    }
    const user = await withPassword(findUserByLoginEmail(email));

    if (!user) {
      logSuspicious(req, 'auth_reset_password', 'user_not_found', { email });
      return res.status(404).json({ message: 'User not found' });
    }

    await assertPasswordNotRecentlyUsed(user, newPassword);
    const passwordHash = await bcrypt.hash(newPassword, 10);
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const consumed = await PasswordReset.findOneAndUpdate({
        _id: challenge.resetId, email: email.toLowerCase(), used: false,
        verifiedAt: { $ne: null }, expiresAt: { $gt: new Date() }
      }, { $set: { used: true, completionHash } }, { new: true, session });
      if (!consumed) {
        const completed = await PasswordReset.findOne({ _id: challenge.resetId, used: true, completionHash }).session(session);
        if (completed) return;
        const error = new Error('Reset code already used or expired. Request a new code.');
        error.status = 400;
        throw error;
      }
      const changed = await User.updateOne({ _id: record.userId,
        sessionVersion: record.sessionVersion === 0 ? { $in: [0, null] } : record.sessionVersion,
        isActive: true, archived: { $ne: true } }, {
        // The reset code was delivered to this same address, so finishing a reset also proves the email is the
        // user's. A new staff account then goes straight to the normal sign-in code, not a separate email check.
        $set: { password: passwordHash, mustChangePassword: false, temporaryPasswordExpiresAt: null, ...(user.emailVerified ? {} : { emailVerified: true, emailVerifiedAt: new Date() }) },
        $push: { passwordHistory: passwordHistoryPush(user) },
        $inc: { sessionVersion: 1 }
      }, { session });
      if (!changed.matchedCount) { const error = new Error('Account changed. Request a new code. No password was changed.'); error.status = 409; throw error; }
      await logAudit({
        req,
        session,
        ownerId: user.ownerId || user._id,
        actorId: String(user._id),
        entity: 'Auth',
        action: 'Password Reset',
        details: { userId: String(user._id), email: email.toLowerCase() }
      });
    });
    res.clearCookie('token', clearedCookieOptions);
    clearMfaChallenge(res);
    clearPasswordResetChallenge(res);
    res.json({ message: 'Password reset successful' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.hasErrorLabel?.('UnknownTransactionCommitResult')) {
      return res.status(503).json({ message: 'The reset result could not be confirmed. Retry with the same password and reset authorization.' });
    }
    res.status(error.status || 503).json({ message: error.status === 400 ? 'Reset code already used or expired. Request a new code.' : 'Password reset did not complete. No password was changed by this request. Request a new code and try again.' });
  } finally {
    if (session) await session.endSession();
  }
};

module.exports = {
  register,
  validateRegistrationInvite,
  login,
  requestEmailOtp,
  requestLoginOtp,
  verifyLoginOtp,
  verifyEmailOtp,
  getProfile,
  updateProfile,
  changePassword,
  logout,
  forgotPassword,
  verifyOtp,
  resetPassword,
  completeTemporaryPassword,
  // Export helpers for use in routes
  isStrongPassword,
  buildAllPermissions,
  normalizeRole
};
