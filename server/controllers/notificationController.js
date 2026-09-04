const Notification = require('../models/Notification');
const User = require('../models/User');
const { backfillExistingNotifications, hasPermission } = require('../utils/notifications');

const getCurrentUser = (req) => User.findById(req.user?.id).select('_id role permissions isActive archived ownerEmailAddress businessEmail').lean();

const formatNotification = (notification, user) => {
  if (!hasPermission(user, notification.permissionKey)) return null;
  const mayAct = notification.actionPermissionKey && hasPermission(user, notification.actionPermissionKey);
  return {
    id: String(notification._id), category: notification.category, severity: notification.severity,
    title: notification.title, description: notification.description, route: notification.route,
    actionLabel: mayAct ? notification.actionLabel : '', actionRoute: mayAct ? (notification.actionRoute || notification.route) : '',
    entityType: notification.entityType, entityId: notification.entityId, read: Boolean(notification.readAt),
    createdAt: notification.createdAt
  };
};

const listNotifications = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!user || !user.isActive || user.archived) return res.status(401).json({ message: 'Account is unavailable' });
    await backfillExistingNotifications({ ownerId: req.user?.effectiveUserId, user });
    const filter = { recipientId: user._id, archivedAt: req.query.archived === 'true' ? { $ne: null } : null };
    if (req.query.unread === 'true') filter.readAt = null;
    if (['inventory', 'sales', 'system'].includes(req.query.category)) filter.category = req.query.category;
    if (req.query.search) {
      const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ title: new RegExp(escaped, 'i') }, { description: new RegExp(escaped, 'i') }];
    }
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const visible = notifications.map((item) => formatNotification(item, user)).filter(Boolean);
    const unreadCount = visible.filter((item) => !item.read).length;
    res.json({ notifications: visible, unreadCount });
  } catch (error) { next(error); }
};

const markRead = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    await Notification.updateMany({ _id: { $in: ids }, recipientId: user?._id }, { $set: { readAt: new Date() } });
    res.json({ success: true });
  } catch (error) { next(error); }
};

const markAllRead = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    await Notification.updateMany({ recipientId: user?._id, readAt: null }, { $set: { readAt: new Date() } });
    res.json({ success: true });
  } catch (error) { next(error); }
};

const archiveNotification = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req);
    if (!user || !user.isActive || user.archived) return res.status(401).json({ message: 'Account is unavailable' });
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: user._id, archivedAt: null },
      { $set: { archivedAt: new Date() } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    res.json({ success: true });
  } catch (error) { next(error); }
};

module.exports = { listNotifications, markRead, markAllRead, archiveNotification };
