const jwt = require('jsonwebtoken');
const { getRedisClient } = require('../utils/redisClient');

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

const tokenBlacklist = new Map();
const TOKEN_PREFIX = 'blacklist:';

const getEffectiveUserId = (user) => {
  if (!user) return null;
  if (['employee', 'staff'].includes(user.role) && user.ownerId) {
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
  const ttl = Math.max(0, expiresAt - Date.now());
  const client = getRedisClient();
  if (client) {
    try {
      await client.set(`${TOKEN_PREFIX}${token}`, '1', { PX: ttl });
      return;
    } catch (err) {
      console.warn('Redis blacklist failed:', err.message);
    }
  }
  tokenBlacklist.set(token, expiresAt);
};

const isBlacklisted = async (token) => {
  const client = getRedisClient();
  if (client) {
    try {
      const exists = await client.exists(`${TOKEN_PREFIX}${token}`);
      return exists === 1;
    } catch (err) {
      console.warn('Redis blacklist check failed:', err.message);
    }
  }
  const expiry = tokenBlacklist.get(token);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    tokenBlacklist.delete(token);
    return false;
  }
  return true;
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
      if (process.env.NODE_ENV === 'test') {
        req.user = user;
        req.user.effectiveUserId = getEffectiveUserId(user);
        return next();
      }
      try {
        const User = require('../models/User');
        const activeUser = await User.findById(user.id).select('isActive archived').lean();
        if (!activeUser || activeUser.isActive === false || activeUser.archived === true) {
          return res.status(401).json({ message: 'Account is deactivated' });
        }

        req.user = user;
        req.user.effectiveUserId = getEffectiveUserId(user);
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
  if (req.user?.role === 'admin' || req.user?.role === 'owner') return next();
  const permissions = req.user?.permissions || {};
  if (permissions[permissionKey]) return next();
  return res.status(403).json({ message: 'Access denied' });
};

const requireAnyPermission = (permissionKeys) => (req, res, next) => {
  if (req.user?.role === 'admin' || req.user?.role === 'owner') return next();
  const permissions = req.user?.permissions || {};
  const allowed = (permissionKeys || []).some((key) => Boolean(permissions[key]));
  if (allowed) return next();
  return res.status(403).json({ message: 'Access denied' });
};

const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }
  next();
};

const requireOwnerAccount = (req, res, next) => {
  const userId = String(req.user?.id || req.user?._id || '');
  const ownerId = String(req.user?.ownerId || '');

  if (!userId || !ownerId || userId !== ownerId) {
    return res.status(403).json({ message: 'Owner account access required' });
  }

  next();
};

module.exports = {
  authenticateToken,
  requireAdmin,
  requireOwnerAccount,
  requirePermission,
  requireAnyPermission,
  blacklistToken,
  getToken,
  isBlacklisted
};
