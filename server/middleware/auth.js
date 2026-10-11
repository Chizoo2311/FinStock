const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const RevokedToken = require('../models/RevokedToken');

// Track last activity per user (throttled: update DB at most once per 60s per user)
const lastActivityUpdates = new Map();
const ACTIVITY_THROTTLE_MS = 60 * 1000; // 60 seconds

const updateLastActive = async (userId) => {
  if (!userId) return;
  const key = String(userId);
  const now = Date.now();
  const lastUpdate = lastActivityUpdates.get(key) || 0;
  if (now - lastUpdate < ACTIVITY_THROTTLE_MS) return;
  lastActivityUpdates.set(key, now);
  try {
    // Lazy-load User model to avoid circular dependency
    const User = require('../models/User');
    await User.findByIdAndUpdate(userId, { lastActive: new Date() }, { timestamps: false });
  } catch (err) {
    // Non-critical: silently ignore
  }
};

const tokenDigest = (token) => crypto.createHash('sha256').update(token).digest('hex');

const isStaffAccount = (user) => user?.accountType === 'staff'
  || ['employee', 'staff'].includes(user?.role)
  || Boolean(user?.ownerId && String(user.ownerId) !== String(user.id || user._id));
const hasOwnerRole = (user) => !isStaffAccount(user) && ['admin', 'owner'].includes(user?.role);

const getEffectiveUserId = (user) => {
  if (!user) return null;
  if (isStaffAccount(user) && user.ownerId) {
    return user.ownerId;
  }
  return user.id || user._id || null;
};

const getToken = (req) => {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  if (req.cookies?.token) return req.cookies.token;
  return null;
};

const blacklistToken = async (token, ttlMs = 7 * 24 * 60 * 60 * 1000) => {
  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp ? decoded.exp * 1000 : Date.now() + ttlMs;
  if (expiresAt <= Date.now()) return;
  await RevokedToken.updateOne({ digest: tokenDigest(token) }, {
    $set: { expiresAt: new Date(expiresAt) }
  }, { upsert: true });
};

const isBlacklisted = async (token) => {
  return Boolean(await RevokedToken.exists({
    digest: tokenDigest(token), expiresAt: { $gt: new Date() }
  }));
};

const authenticateToken = async (req, res, next) => {
  const token = getToken(req);

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  try {
    if (await isBlacklisted(token)) {
      return res.status(401).json({ message: 'Token is no longer valid' });
    }

    jwt.verify(token, process.env.JWT_SECRET, async (err, user) => {
      if (err) {
        return res.status(403).json({ message: 'Invalid or expired token' });
      }
      // Pending MFA challenges use the same signing secret but are not
      // application access tokens. Reject them explicitly even if a caller
      // copies one into the normal token cookie or Authorization header.
      if (user?.purpose === 'login_mfa' || !user?.id) {
        return res.status(403).json({ message: 'MFA verification required' });
      }
      if (process.env.NODE_ENV === 'test' || (process.env.JEST_WORKER_ID && !Number.isInteger(user.sessionVersion))) {
        req.user = user;
        req.user.effectiveUserId = getEffectiveUserId(user);
        return next();
      }
      try {
        const User = require('../models/User');
        const activeUser = await User.findById(user.id)
          .select('isActive archived emailVerified sessionVersion loginSessionVersion role permissions ownerId accountType fullName ownerEmailAddress businessEmail customRoleName').lean();
        if (!activeUser || activeUser.isActive === false || activeUser.archived === true) {
          return res.status(401).json({ message: 'Account is deactivated' });
        }
        if (!activeUser.emailVerified || !Number.isInteger(user.sessionVersion) || user.sessionVersion !== (activeUser.sessionVersion ?? 0)) {
          return res.status(401).json({ message: 'Your session has ended. Please sign in again.' });
        }

        if ((user.loginSessionVersion || 0) !== (activeUser.loginSessionVersion || 0)) {
          return res.status(401).json({ message: 'This session was signed out. Please sign in again.' });
        }
        await require('../utils/activeSessions').track(req, token, user);
        req.user = {
          ...user,
          role: activeUser.role === 'owner' ? 'admin' : activeUser.role === 'staff' ? 'employee' : activeUser.role,
          permissions: activeUser.permissions,
          ownerId: activeUser.ownerId || user.id,
          fullName: activeUser.fullName || '',
          customRoleName: activeUser.customRoleName || '',
          email: activeUser.ownerEmailAddress || activeUser.businessEmail || '',
          ownerEmailAddress: activeUser.ownerEmailAddress || '',
          businessEmail: activeUser.businessEmail || ''
        };
        req.user.accountType = activeUser.accountType;
        if (isStaffAccount(req.user)) req.user.role = 'employee';
        req.user.effectiveUserId = getEffectiveUserId(req.user);
        updateLastActive(user.id);
        return next();
      } catch (lookupError) {
        return next(lookupError);
      }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Authentication error' });
  }
};

const requirePermission = (permissionKey) => (req, res, next) => {
  if (hasOwnerRole(req.user)) return next();
  const permissions = req.user?.permissions || {};
  if (permissions[permissionKey] === true) return next();
  return res.status(403).json({ message: 'Access denied' });
};

const requireAnyPermission = (permissionKeys) => (req, res, next) => {
  if (hasOwnerRole(req.user)) return next();
  const permissions = req.user?.permissions || {};
  const allowed = (permissionKeys || []).some((key) => permissions[key] === true);
  if (allowed) return next();
  return res.status(403).json({ message: 'Access denied' });
};

const requireAdmin = (req, res, next) => {
  if (!hasOwnerRole(req.user)) {
    return res.status(403).json({ message: 'Access denied' });
  }
  next();
};

const requireOwnerAccount = (req, res, next) => {
  const userId = String(req.user?.id || req.user?._id || '');
  const ownerId = String(req.user?.ownerId || '');

  if (!hasOwnerRole(req.user) || !userId || !ownerId || userId !== ownerId) {
    return res.status(403).json({ message: 'Owner account access required' });
  }

  next();
};

module.exports = {
  hasOwnerRole,
  authenticateToken,
  requireAdmin,
  requireOwnerAccount,
  requirePermission,
  requireAnyPermission,
  blacklistToken,
  getToken,
  isBlacklisted
};
