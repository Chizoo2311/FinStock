const AuditLog = require('../models/AuditLog');
const { redactSensitive } = require('./redactSensitive');

const serializeDoc = (doc) => {
  if (!doc) return doc;
  if (typeof doc.toObject === 'function') return doc.toObject();
  return doc;
};

const getActorLabel = (req) => {
  if (!req || !req.user) return 'unknown';
  return req.user.fullName || req.user.email || req.user.ownerEmailAddress || req.user.businessEmail || req.user.id || 'unknown';
};

const normalizeDetails = (details) => {
  if (typeof details === 'string') return redactSensitive(details);
  if (details === undefined || details === null) return '';
  try {
    return JSON.stringify(redactSensitive(details));
  } catch (err) {
    return '[Unserializable audit details]';
  }
};

const resolveOwnerId = (req, ownerId) => (
  ownerId ||
  req?.user?.effectiveUserId ||
  req?.user?.id ||
  req?.user?._id ||
  null
);

const logAudit = async ({
  req,
  ownerId,
  actorId,
  actor,
  entity,
  action,
  details,
  session
}) => {
  const resolvedOwnerId = resolveOwnerId(req, ownerId);
  if (!resolvedOwnerId) return null;
  const resolvedActorId = actorId || req?.user?.email || req?.user?.ownerEmailAddress || req?.user?.businessEmail || req?.user?.id || req?.user?._id || '';
  const resolvedActor = actor || getActorLabel(req) || resolvedActorId || 'unknown';
  const entry = new AuditLog({
    ownerId: String(resolvedOwnerId),
    actorId: resolvedActorId ? String(resolvedActorId) : '',
    actor: resolvedActor ? String(resolvedActor) : '',
    entity,
    action,
    details: normalizeDetails(details)
  });
  if (session) await entry.save({ session });
  else await entry.save();
  return entry;
};

const safeAuditLog = async (payload) => {
  try {
    return await logAudit(payload);
  } catch (error) {
    console.warn('Audit log failed');
    return null;
  }
};

module.exports = {
  logAudit,
  safeAuditLog,
  serializeDoc,
  getActorLabel
};
