const { safeAuditLog } = require('./auditLog');
const { redactSensitive } = require('./redactSensitive');

const logSuspicious = (req, type, detail, meta = {}) => {
  const payload = {
    type,
    detail,
    ip: req.ip,
    userAgent: req.headers['user-agent'] || '',
    path: req.originalUrl || '',
    method: req.method || '',
    userId: req.user?.id || req.user?._id || req.user?.effectiveUserId || null,
    role: req.user?.role || null,
    ...meta
  };

  safeAuditLog({
    req,
    ownerId: meta.ownerId,
    entity: 'Security',
    action: type,
    details: {
      detail,
      ip: payload.ip,
      path: payload.path,
      method: payload.method,
      userAgent: payload.userAgent,
      userId: payload.userId,
      role: payload.role,
      meta
    }
  }).catch(() => {
  });

  console.warn('Suspicious activity', redactSensitive(payload));
};

module.exports = {
  logSuspicious
};
