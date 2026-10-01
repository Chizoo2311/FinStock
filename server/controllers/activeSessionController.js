const mongoose = require('mongoose');
const User = require('../models/User');
const ActiveSession = require('../models/ActiveSession');
const RevokedToken = require('../models/RevokedToken');
const { getToken } = require('../middleware/auth');
const { digest } = require('../utils/activeSessions');
const { logAudit } = require('../utils/auditLog');
const list = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user || !user.isActive || user.archived) return res.status(401).json({ message: 'Sign in again to view sessions.' });
    const rows = await ActiveSession.find({ userId: req.user.id, sessionVersion: user.sessionVersion || 0,
      loginSessionVersion: user.loginSessionVersion || 0, expiresAt: { $gt: new Date() } }).select('+digest').sort({ lastActiveAt: -1 });
    const current = digest(getToken(req));
    const revoked = await RevokedToken.find({ digest: { $in: rows.map(row => row.digest) } }).select('digest').lean();
    const revokedSet = new Set(revoked.map(row => row.digest));
    res.set('Cache-Control', 'no-store');
    res.json({ sessions: rows.filter(row => !revokedSet.has(row.digest)).map(row => ({
      id: String(row._id), label: row.label, deviceDetails: row.userAgent, ipAddress: row.ipAddress,
      location: 'Unknown', lastActiveAt: row.lastActiveAt, expiresAt: row.expiresAt, current: row.digest === current
    })) });
  } catch (error) { next(error); }
};
const revoke = async (req, res) => {
  let session;
  try {
    session = await mongoose.startSession();
    let current = false;
    await session.withTransaction(async () => {
      if (req.params.id === 'all') {
        // Conditional revision makes repeated delivery safe; trust is independent.
        const version = req.user.loginSessionVersion || 0;
        const user = await User.findOneAndUpdate({ _id: req.user.id, loginSessionVersion: version || { $in: [0, null] } },
          { $inc: { loginSessionVersion: 1 } }, { session, new: true });
        if (user) {
          await ActiveSession.deleteMany({ userId: req.user.id, loginSessionVersion: { $lte: version } }, { session });
          await logAudit({ req, entity: 'Auth', action: 'SignOutAllSessions', details: { userId: req.user.id }, session });
        }
        current = true;
      } else {
        const row = await ActiveSession.findOneAndDelete({ _id: req.params.id, userId: req.user.id }, { session }).select('+digest');
        if (row) {
          await RevokedToken.updateOne({ digest: row.digest }, { $set: { expiresAt: row.expiresAt } }, { upsert: true, session });
          await logAudit({ req, entity: 'Auth', action: 'SignOutSession', details: { sessionId: String(row._id), label: row.label }, session });
          current = row.digest === digest(getToken(req));
        }
      }
    });
    if (current) res.clearCookie('token', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
    res.json({ id: req.params.id, signedOutCurrent: current, message: req.params.id === 'all' ? 'All sessions signed out.' : 'Session signed out.' });
  } catch { res.status(503).json({ message: 'Sign-out could not be confirmed. Refresh sessions and retry if needed.' }); }
  finally { if (session) await session.endSession(); }
};
module.exports = { list, revoke };
