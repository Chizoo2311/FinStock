const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { reserveOtpAttempt } = require('./otpSecurity');
const { logAudit } = require('./auditLog');

const COOKIE = 'finstock_trusted_device';
const TRUST_MS = 30 * 24 * 60 * 60 * 1000;
const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth' });
// One browser can be trusted by several accounts (a shared till computer). The cookie holds one token per
// account, newest first, separated by dots; each token only ever matches the account it was issued to.
const MAX_TOKENS = 10;
const readTokens = (req) => {
  const value = req?.cookies?.[COOKIE];
  if (typeof value !== 'string') return [];
  return [...new Set(value.split('.'))].filter((token) => /^[a-f0-9]{64}$/.test(token)).slice(0, MAX_TOKENS);
};
const readToken = (req) => readTokens(req)[0] || null;
const activeFilter = (user) => ({ userId: user._id, sessionVersion: user.sessionVersion || 0, expiresAt: { $gt: new Date() } });
const findTrustedDevice = async (req, user) => {
  const tokens = readTokens(req);
  if (!tokens.length) return null;
  return require('../models/TrustedDevice').findOne({ ...activeFilter(user), tokenHash: { $in: tokens.map(digest) } });
};
const deviceLabel = (agent = '') => {
  const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'Browser';
  const platform = /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Windows/.test(agent) ? 'Windows' : /Macintosh/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : 'device';
  return `${browser} on ${platform}`;
};
const failure = (status, message) => Object.assign(new Error(message), { status, trustedDeviceError: true });
const versionFilter = (version) => version ? version : { $in: [0, null] };

// OTP consumption, trust, last-login and audit are one transaction. No fallback
// writes: deployments without transaction support must fail closed.
const verifyAndTrust = async (req, challenge) => {
  const User = require('../models/User');
  const LoginOtp = require('../models/LoginOtp');
  const TrustedDevice = require('../models/TrustedDevice');
  const { email, otp, requestKey, role } = req.body;
  if (typeof requestKey !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(requestKey)) {
    throw failure(400, 'A valid request key is required. Nothing changed. Restart login.');
  }
  const completionHash = digest(requestKey);
  const record = await LoginOtp.findOne({ email: email.toLowerCase(), purpose: 'login',
    $or: [{ used: false }, { used: true, completionHash }] }).sort({ createdAt: -1 });
  if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
    throw failure(400, 'This code has expired or was already used. Request a new code.');
  }
  const reserved = record.used ? record : await reserveOtpAttempt(LoginOtp, record);
  if (!reserved) throw failure(429, 'This code is expired or has too many attempts. Request a new code.');
  if (!await bcrypt.compare(String(otp), reserved.otpHash)) throw failure(400, 'Invalid OTP. Device trust was not changed.');
  const token = crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`trusted-device:${challenge.userId}:${record._id}:${requestKey}`).digest('hex');
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const user = await User.findOneAndUpdate({ _id: challenge.userId,
        sessionVersion: versionFilter(challenge.sessionVersion || 0), isActive: true,
        archived: { $ne: true }, emailVerified: true,
        $or: [{ ownerEmailAddress: email.toLowerCase() }, { businessEmail: email.toLowerCase() }]
      }, { $set: { lastLogin: new Date() } }, { new: true, session });
      if (!user) throw failure(401, 'Account changed. Nothing changed. Sign in again.');
      const normalize = (value) => ({ owner: 'admin', staff: 'employee' }[value] || value);
      if (role && normalize(role) !== normalize(user.role)) throw failure(403, 'Access denied for this role. Nothing changed.');
      const consumed = await LoginOtp.findOneAndUpdate({ _id: record._id, used: false,
        expiresAt: { $gt: new Date() }
      }, { $set: { used: true, completionHash } }, { new: true, session });
      let device;
      if (!consumed) {
        const completed = await LoginOtp.findOne({ _id: record._id, used: true, completionHash }).session(session);
        device = completed && await TrustedDevice.findOne({ _id: record._id, ...activeFilter(user), tokenHash: digest(token) }).session(session);
        if (!device) throw failure(409, 'Verification changed or device trust was removed. Nothing changed. Sign in again.');
      } else {
        [device] = await TrustedDevice.create([{
          _id: record._id, userId: user._id, tokenHash: digest(token), sessionVersion: user.sessionVersion || 0,
          label: deviceLabel(req.headers?.['user-agent']), expiresAt: new Date(Date.now() + TRUST_MS)
        }], { session });
        await logAudit({ ownerId: user.ownerId || user._id, actorId: String(user._id), actor: user.fullName || user.ownerEmailAddress || user.businessEmail,
          entity: 'Auth', action: 'TrustDevice', details: { deviceId: String(device._id), label: device.label, expiresAt: device.expiresAt }, session });
      }
      result = { user, device, token };
    });
    return result;
  } finally { await session.endSession(); }
};

// Adds the new token in front of the ones already in this browser, so trusting a second account keeps the first.
const setTrustCookie = (res, token, expiresAt, req) => res.cookie(COOKIE,
  [token, ...readTokens(req).filter((existing) => existing !== token)].slice(0, MAX_TOKENS).join('.'), {
    ...cookieOptions(), expires: new Date(expiresAt), maxAge: Math.max(0, new Date(expiresAt).getTime() - Date.now())
  });
// Drops one account's token from the browser and keeps the others.
const removeTrustToken = (req, res, tokenHash) => {
  const tokens = readTokens(req);
  const remaining = tokens.filter((token) => digest(token) !== tokenHash);
  if (remaining.length === tokens.length) return;
  if (!remaining.length) return res.clearCookie(COOKIE, cookieOptions());
  return res.cookie(COOKIE, remaining.join('.'), { ...cookieOptions(), maxAge: TRUST_MS });
};

module.exports = { COOKIE, TRUST_MS, digest, readToken, readTokens, removeTrustToken, activeFilter, cookieOptions, findTrustedDevice, verifyAndTrust, setTrustCookie, deviceLabel };
