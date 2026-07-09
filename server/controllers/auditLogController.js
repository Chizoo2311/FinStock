const AuditLog = require('../models/AuditLog');

const resolveOwnerId = (req) => (
  req.user?.effectiveUserId || req.user?.id || req.user?._id || null
);

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildContainsRegex = (value) => new RegExp(escapeRegex(String(value || '').trim()), 'i');

const getAllLogs = async (req, res, next) => {
  try {
    const ownerId = resolveOwnerId(req);
    if (!ownerId) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;
    const entity = String(req.query.entity || '').trim();
    const action = String(req.query.action || '').trim();
    const keyword = String(req.query.q || '').trim();
    const days = Number(req.query.days);

    const filter = { ownerId: String(ownerId) };

    if (entity) {
      filter.entity = buildContainsRegex(entity);
    }

    if (action) {
      filter.action = buildContainsRegex(action);
    }

    if (keyword) {
      const keywordRegex = buildContainsRegex(keyword);
      filter.$or = [
        { entity: keywordRegex },
        { action: keywordRegex },
        { actor: keywordRegex },
        { actorId: keywordRegex },
        { details: keywordRegex }
      ];
    }

    if (Number.isFinite(days) && days > 0) {
      const now = Date.now();
      const cutoff = new Date(now - (days * 24 * 60 * 60 * 1000));
      filter.createdAt = { $gte: cutoff };
    }

    const [entries, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter)
    ]);

    res.json({
      entries: entries.map((entry) => ({
        id: entry._id,
        timestamp: entry.createdAt,
        actor: entry.actor,
        actorId: entry.actorId,
        entity: entry.entity,
        action: entry.action,
        details: entry.details
      })),
      total,
      page,
      limit
    });
  } catch (error) {
    next(error);
  }
};

const getFilterOptions = async (req, res, next) => {
  try {
    const ownerId = resolveOwnerId(req);
    if (!ownerId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const ownerFilter = { ownerId: String(ownerId) };
    const [entities, actions] = await Promise.all([
      AuditLog.distinct('entity', ownerFilter),
      AuditLog.distinct('action', ownerFilter)
    ]);

    res.json({
      entities: (entities || []).filter(Boolean).sort(),
      actions: (actions || []).filter(Boolean).sort()
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllLogs,
  getFilterOptions
};
