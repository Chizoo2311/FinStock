const mongoose = require('mongoose');
const User = require('../models/User');
const TrustedDevice = require('../models/TrustedDevice');
const { logAudit } = require('../utils/auditLog');
const { activeFilter, readToken, digest, COOKIE, cookieOptions } = require('../utils/trustedDevices');

const list = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || !user.isActive || user.archived) return res.status(401).json({ message: 'Sign in again to view trusted devices.' });
    const token = readToken(req);
    const devices = await TrustedDevice.find(activeFilter(user)).select('+tokenHash').sort({ createdAt: -1 });
    res.set('Cache-Control', 'no-store');
    res.json({ devices: devices.map((device) => ({
      id: String(device._id), label: device.label, createdAt: device.createdAt, expiresAt: device.expiresAt,
      current: Boolean(token && digest(token) === device.tokenHash)
    })) });
  } catch (error) { next(error); }
};

const remove = async (req, res) => {
  let session;
  try {
    session = await mongoose.startSession();
    let removed;
    await session.withTransaction(async () => {
      removed = await TrustedDevice.findOneAndDelete({ _id: req.params.id, userId: req.user.id }, { session }).select('+tokenHash');
      if (removed) await logAudit({ req, entity: 'Auth', action: 'RemoveTrustedDevice',
        details: { deviceId: String(removed._id), label: removed.label }, session });
    });
    const token = readToken(req);
    if (removed && token && digest(token) === removed.tokenHash) res.clearCookie(COOKIE, cookieOptions());
    res.json({ message: 'Device trust removed. Its next login will require verification.', id: req.params.id });
  } catch {
    res.status(503).json({ message: 'Device removal could not be confirmed. Refresh the list and retry if it is still shown.' });
  } finally { if (session) await session.endSession(); }
};

module.exports = { list, remove };
