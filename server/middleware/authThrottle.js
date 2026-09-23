const crypto = require('crypto');
const AuthThrottle = require('../models/AuthThrottle');

// Persistent, account-scoped windows supplement the existing IP limits.
const authThrottle = (scope, limit, windowMs = 15 * 60 * 1000) => async (req, res, next) => {
  const email = String(req.body?.email || req.user?.email || '').trim().toLowerCase();
  if (!email) return next();
  const window = Math.floor(Date.now() / windowMs);
  const key = crypto.createHash('sha256').update(`${scope}:${email}:${window}`).digest('hex');
  try {
    let record;
    try {
      record = await AuthThrottle.findOneAndUpdate({ key }, {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date((window + 1) * windowMs) }
      }, { upsert: true, new: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      record = await AuthThrottle.findOneAndUpdate({ key }, { $inc: { count: 1 } }, { new: true });
    }
    if (record.count > limit) {
      res.set('Retry-After', String(Math.ceil(((window + 1) * windowMs - Date.now()) / 1000)));
      return res.status(429).json({ message: 'Too many attempts for this account. Please wait and try again.' });
    }
    return next();
  } catch (error) {
    return res.status(503).json({ message: 'Sign-in protection is temporarily unavailable. Please try again.' });
  }
};

module.exports = { authThrottle };
