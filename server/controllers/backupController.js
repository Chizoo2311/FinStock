const crypto = require('crypto');
const User = require('../models/User');
const backups = require('../utils/backupService');
const { safeAuditLog } = require('../utils/auditLog');

const adminEmails = () => String(process.env.BACKUP_ADMIN_EMAILS || '')
  .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);

// A backup holds the whole database, so it is managed only by owner accounts named in BACKUP_ADMIN_EMAILS.
const requireBackupAdmin = (req, res, next) => {
  const allowed = adminEmails();
  const mine = [req.user?.email, req.user?.ownerEmailAddress, req.user?.businessEmail]
    .map((email) => String(email || '').trim().toLowerCase()).filter(Boolean);
  // The two cases are told apart so the owner can see what to fix; only the signed-in account's own email is shown.
  if (!allowed.length) {
    return res.status(403).json({ code: 'BACKUP_ADMIN_NOT_SET',
      message: 'No backup administrator is set on the server. Add BACKUP_ADMIN_EMAILS to the server settings, then restart the server.' });
  }
  if (!mine.some((email) => allowed.includes(email))) {
    return res.status(403).json({ code: 'BACKUP_ADMIN_MISMATCH',
      message: `This account (${mine[0] || 'no email on record'}) is not listed in BACKUP_ADMIN_EMAILS on the server.` });
  }
  return next();
};

const respondError = (res, error, fallback) => {
  if (!error.status) console.error('Backup request failed:', error.name, error.message);
  else if (error.cause) console.error('Backup step failed:', error.cause.name, error.cause.message);
  return res.status(error.status || 500).json({ message: error.status ? error.message : fallback });
};

const actorName = (req) => req.user?.fullName || req.user?.email || 'Owner';

const confirmPassword = async (req) => {
  const user = await User.findById(req.user.id || req.user._id).select('+password');
  return Boolean(user && req.body.currentPassword && await user.comparePassword(req.body.currentPassword));
};

const list = async (req, res) => {
  try {
    res.json({
      backups: await backups.listBackups(),
      missingSettings: backups.missingConfig(),
      scheduleEnabled: Boolean(process.env.CRON_SECRET),
      retentionDays: backups.retentionDays()
    });
  } catch (error) { respondError(res, error, 'Backups could not be loaded. Try again.'); }
};

const create = async (req, res) => {
  try {
    const result = await backups.runBackup({ trigger: 'Manual', requestedBy: actorName(req), requestKey: req.body.requestKey });
    if (!result.duplicate) {
      await safeAuditLog({ req, entity: 'Backup', action: 'Create',
        details: { file: result.record.file, sizeBytes: result.record.sizeBytes, documents: result.record.documents, trigger: 'Manual' } });
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (error) { respondError(res, error, 'The backup could not be started. Nothing was changed. Try again.'); }
};

const restoreCopy = async (req, res) => {
  try {
    if (!await confirmPassword(req)) return res.status(401).json({ message: 'The password is incorrect. Nothing was changed.', code: 'PASSWORD_INCORRECT' });
    const result = await backups.restoreToCopy({ id: req.params.id, restoredBy: actorName(req), requestKey: req.body.requestKey });
    if (!result.duplicate) {
      await safeAuditLog({ req, entity: 'Backup', action: 'Restore',
        details: { file: result.record.file, copyDatabase: result.database, documents: result.documents, liveDataChanged: false } });
    }
    return res.json(result);
  } catch (error) { return respondError(res, error, 'The backup could not be restored to a copy. Live data was not changed. Try again.'); }
};

const removeCopy = async (req, res) => {
  try {
    if (!await confirmPassword(req)) return res.status(401).json({ message: 'The password is incorrect. Nothing was changed.', code: 'PASSWORD_INCORRECT' });
    const result = await backups.removeCopy({ database: req.body.database, removedBy: actorName(req) });
    await safeAuditLog({ req, entity: 'Backup', action: 'Delete', details: { copyDatabase: result.database, liveDataChanged: false } });
    return res.json(result);
  } catch (error) { return respondError(res, error, 'The copy could not be removed. Refresh the list to see its current state.'); }
};

const secretMatches = (given, expected) => {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
};

// Called once a day by the scheduler of the hosting service (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>").
const scheduled = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ message: 'Scheduled backups are not set up.' });
  const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!given || !secretMatches(given, secret)) return res.status(401).json({ message: 'Unauthorized' });

  const outcome = { backup: null, cleanup: null };
  let status = 200;
  try {
    const { record } = await backups.runBackup({ trigger: 'Scheduled', requestedBy: 'Daily schedule' });
    outcome.backup = { status: record.status, file: record.file, sizeBytes: record.sizeBytes, documents: record.documents };
  } catch (error) {
    if (error.cause) console.error('Scheduled backup failed:', error.cause.name, error.cause.message);
    else if (!error.status) console.error('Scheduled backup failed:', error.name, error.message);
    status = error.status === 409 ? 200 : (error.status || 500);
    outcome.backup = { status: 'Failed', message: error.status ? error.message : 'The backup failed.' };
  }
  try { outcome.cleanup = await backups.cleanupExpired(); }
  catch (error) { outcome.cleanup = { removed: 0, message: error.status ? error.message : 'Old backups could not be cleaned up.' }; }

  // The audit log belongs to a business, so the scheduled run is written to each administrator owner log.
  try {
    const emails = adminEmails();
    const owners = emails.length ? await User.find({ accountType: { $ne: 'staff' },
      $or: [{ ownerEmailAddress: { $in: emails } }, { businessEmail: { $in: emails } }] }).select('_id').lean() : [];
    for (const owner of owners) {
      await safeAuditLog({ ownerId: owner._id, actor: 'Daily schedule', actorId: 'system', entity: 'Backup', action: 'Create', details: outcome });
    }
  } catch { /* The backup result does not depend on the audit entry. */ }
  return res.status(status).json(outcome);
};

module.exports = { requireBackupAdmin, list, create, restoreCopy, removeCopy, scheduled };
