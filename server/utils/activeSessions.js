const crypto = require('crypto');
const ActiveSession = require('../models/ActiveSession');
const { deviceLabel } = require('./trustedDevices');
const digest = token => crypto.createHash('sha256').update(token).digest('hex');
const track = async (req, token, claims) => {
  if (!claims.exp || !claims.id) throw new Error('Session identity unavailable');
  const key = { digest: digest(token) };
  const now = new Date();
  const existing = await ActiveSession.findOne(key).select('lastActiveAt');
  if (existing && now - existing.lastActiveAt < 60000) return;
  await ActiveSession.updateOne(key, { $set: { lastActiveAt: now }, $setOnInsert: {
    userId: claims.id, sessionVersion: claims.sessionVersion || 0, loginSessionVersion: claims.loginSessionVersion || 0,
    label: deviceLabel(req.headers?.['user-agent']), userAgent: String(req.headers?.['user-agent'] || '').slice(0, 512),
    ipAddress: String(req.ip || req.socket?.remoteAddress || 'Unknown').slice(0, 100), expiresAt: new Date(claims.exp * 1000)
  } }, { upsert: true });
};
module.exports = { track, digest };
