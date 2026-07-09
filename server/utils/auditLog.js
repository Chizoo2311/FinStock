const AuditLog = require('../models/AuditLog');

const serializeDoc = (doc) => {
  if (!doc) return doc;
  if (typeof doc.toObject === 'function') return doc.toObject();
  return doc;
};

const getActorLabel = (req) => {
  if (!req || !req.user) return 'unknown';
  return req.user.email || req.user.ownerEmailAddress || req.user.businessEmail || req.user.fullName || req.user.id || 'unknown';
};

const normalizeDetails = (details) => {
  if (typeof details === 'string') return details;
  if (details === undefined || details === null) return '';
  try {
    return JSON.stringify(details);
  } catch (err) {
    return String(details);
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
  details
}) => {
  const resolvedOwnerId = resolveOwnerId(req, ownerId);
  if (!resolvedOwnerId) return null;
  const resolvedActorId = actorId || req?.user?.email || req?.user?.ownerEmailAddress || req?.user?.businessEmail || req?.user?.id || req?.user?._id || '';
  const resolvedActor = actor || getActorLabel(req) || resolvedActorId || 'unknown';
  const entry = await AuditLog.create({
    ownerId: String(resolvedOwnerId),
    actorId: resolvedActorId ? String(resolvedActorId) : '',
    actor: resolvedActor ? String(resolvedActor) : '',
    entity,
    action,
    details: normalizeDetails(details)
  });
  return entry;
};

const safeAuditLog = async (payload) => {
  try {
    return await logAudit(payload);
  } catch (error) {
    console.warn('Audit log failed:', error.message);
    return null;
  }
};

module.exports = {
  safeAuditLog,
  serializeDoc,
  getActorLabel
};
