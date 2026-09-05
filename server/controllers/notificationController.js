const Notification = require('../models/Notification');
const User = require('../models/User');
const { getBusinessDayBounds } = require('../utils/businessTime');
const { backfillExistingNotifications, hasPermission } = require('../utils/notifications');

const DEFAULT_COUNTS = { all: 0, inventory: 0, sales: 0, system: 0, archived: 0 };
const SETTINGS_PERMISSION_KEYS = [
  'settings',
  'settingsCompanyInformation',
  'settingsBranding',
  'settingsAccountsSecurity',
  'settingsSystemActivity',
  'settingsArchive'
];

const getCurrentUser = (req) => User.findById(req.user?.id)
  .select('_id role permissions isActive archived ownerEmailAddress businessEmail')
  .lean();

const normalizeLegacyReplacementCopy = (value) => String(value || '')
  .replace(/\bsale return request\b/gi, 'item replacement request')
  .replace(/\breturn request\b/gi, 'replacement request')
  .replace(/\bsale return\b/gi, 'item replacement')
  .replace(/\breturn requested\b/gi, 'item replacement requested')
  .replace(/\breturn approved\b/gi, 'item replacement approved')
  .replace(/\breturn rejected\b/gi, 'item replacement rejected')
  .replace(/\breturn completed\b/gi, 'item replacement completed')
  .replace(/\bapprove return\b/gi, 'approve replacement')
  .replace(/\breject return\b/gi, 'reject replacement');

const normalizeLegacyEntityType = (value) => (
  /^(sale\s*)?return(\s*request)?$/i.test(String(value || '').trim()) ? 'Replacement' : value
);

const permissionFilterFor = (user) => {
  const role = String(user?.role || '').toLowerCase();
  if (role === 'owner' || role === 'admin') return {};
  const allowed = Object.entries(user?.permissions || {})
    .filter(([, enabled]) => Boolean(enabled))
    .map(([key]) => key);
  if (SETTINGS_PERMISSION_KEYS.some((key) => allowed.includes(key))) allowed.push('settings');
  return { permissionKey: { $in: [...new Set(allowed)] } };
};

const activeAccount = (user) => Boolean(user && user.isActive !== false && user.archived !== true);
const legacyContentFilter = { description: { $ne: 'A relevant system update was recorded.' } };
const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const rangeFilter = (range) => {
  if (!range || range === 'all') return null;
  const today = getBusinessDayBounds(new Date());
  if (range === 'today') return { $gte: today.start, $lt: today.end };
  if (range === 'yesterday') {
    return {
      $gte: new Date(today.start.getTime() - (24 * 60 * 60 * 1000)),
      $lt: today.start
    };
  }
  if (!['last-7', '7', 'last-30', '30'].includes(range)) return null;
  const numberOfDays = range === 'last-30' || range === '30' ? 30 : 7;
  return {
    $gte: new Date(today.start.getTime() - ((numberOfDays - 1) * 24 * 60 * 60 * 1000)),
    $lt: today.end
  };
};

const formatNotification = (notification, user) => {
  if (!hasPermission(user, notification.permissionKey)) return null;
  const mayAct = notification.actionPermissionKey && hasPermission(user, notification.actionPermissionKey);
  const category = notification.category || 'system';
  return {
    id: String(notification._id),
    category,
    eventType: notification.eventType || 'legacy_notification',
    relatedModule: notification.relatedModule || (category === 'inventory' ? 'Inventory' : category === 'sales' ? 'Sales' : 'System'),
    severity: notification.severity || 'info',
    title: normalizeLegacyReplacementCopy(notification.title),
    description: normalizeLegacyReplacementCopy(notification.description),
    route: notification.route || '',
    actionLabel: mayAct ? normalizeLegacyReplacementCopy(notification.actionLabel) : '',
    actionRoute: mayAct ? (notification.actionRoute || notification.route || '') : '',
    entityType: normalizeLegacyEntityType(notification.entityType),
    entityId: notification.entityId || '',
    reference: notification.reference || '',
    context: notification.context || '',
    actorId: notification.actorId || '',
    actorName: notification.actorName || 'System',
    metadata: notification.metadata && typeof notification.metadata === 'object' ? notification.metadata : {},
    read: Boolean(notification.readAt),
    archived: Boolean(notification.archivedAt),
    createdAt: notification.createdAt
  };
};

const listNotifications = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });

    await backfillExistingNotifications({ ownerId: req.user?.effectiveUserId, user }).catch(() => null);

    const permissionFilter = permissionFilterFor(user);
    const archived = req.query.archived === 'true';
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = {
      recipientId: user._id,
      archivedAt: archived ? { $ne: null } : null,
      ...permissionFilter,
      ...legacyContentFilter
    };

    if (req.query.unread === 'true') filter.readAt = null;
    if (req.query.unread === 'false') filter.readAt = { $ne: null };
    if (['inventory', 'sales', 'system'].includes(req.query.category)) filter.category = req.query.category;
    if (req.query.actor) filter.actorName = String(req.query.actor).trim();

    const createdAt = rangeFilter(req.query.range);
    if (createdAt) filter.createdAt = createdAt;

    if (req.query.search) {
      const pattern = new RegExp(escapeRegex(String(req.query.search).trim().slice(0, 120)), 'i');
      filter.$or = [
        { title: pattern },
        { description: pattern },
        { reference: pattern },
        { context: pattern },
        { actorName: pattern },
        { relatedModule: pattern },
        { entityId: pattern }
      ];
    }

    const countFilter = { recipientId: user._id, ...permissionFilter, ...legacyContentFilter };
    const [records, total, countRecords] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Notification.countDocuments(filter),
      Notification.find(countFilter).select('category readAt archivedAt actorName permissionKey').lean()
    ]);

    const notifications = records.map((item) => formatNotification(item, user)).filter(Boolean);
    const countable = countRecords.filter((item) => hasPermission(user, item.permissionKey));
    const active = countable.filter((item) => !item.archivedAt);
    const counts = {
      ...DEFAULT_COUNTS,
      all: active.length,
      inventory: active.filter((item) => item.category === 'inventory').length,
      sales: active.filter((item) => item.category === 'sales').length,
      system: active.filter((item) => item.category === 'system').length,
      archived: countable.filter((item) => Boolean(item.archivedAt)).length
    };
    const actors = [...new Set(countable.map((item) => item.actorName).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));

    return res.json({
      notifications,
      unreadCount: active.filter((item) => !item.readAt).length,
      counts,
      total,
      page,
      limit,
      actors
    });
  } catch (error) {
    return next(error);
  }
};

const markRead = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    await Notification.updateMany(
      { _id: { $in: ids }, recipientId: user._id },
      { $set: { readAt: new Date() } }
    );
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};

const markAllRead = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });
    await Notification.updateMany(
      { recipientId: user._id, archivedAt: null, readAt: null, ...permissionFilterFor(user), ...legacyContentFilter },
      { $set: { readAt: new Date() } }
    );
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};

const archiveNotification = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: user._id, archivedAt: null, ...permissionFilterFor(user) },
      { $set: { archivedAt: new Date() } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};

const unarchiveNotification = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: user._id, archivedAt: { $ne: null }, ...permissionFilterFor(user) },
      { $set: { archivedAt: null } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};

const deleteNotification = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!activeAccount(user)) return res.status(401).json({ message: 'Account is unavailable' });
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientId: user._id,
      ...permissionFilterFor(user)
    });
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listNotifications,
  markRead,
  markAllRead,
  archiveNotification,
  unarchiveNotification,
  deleteNotification
};
