const Notification = require('../models/Notification');
const User = require('../models/User');
const Product = require('../models/Product');
const AuditLog = require('../models/AuditLog');

const hasPermission = (user, permissionKey) => {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'owner' || Boolean(user?.permissions?.[permissionKey]);
};

const getOwnerUsers = async (ownerId, permissionKey) => {
  const users = await User.find({
    isActive: { $ne: false },
    archived: { $ne: true },
    $or: [{ _id: ownerId }, { ownerId }]
  }).select('_id role permissions').lean();
  return users.filter((user) => hasPermission(user, permissionKey));
};

const createForAuthorizedUsers = async ({ ownerId, permissionKey, recipientIds, ...notification }) => {
  const recipients = (await getOwnerUsers(ownerId, permissionKey)).filter((user) => (
    !recipientIds || recipientIds.map(String).includes(String(user._id))
  ));
  const writes = recipients.map((recipient) => {
    const filter = notification.dedupeKey
      ? { recipientId: recipient._id, dedupeKey: notification.dedupeKey, resolvedAt: null }
      : { _id: new (require('mongoose').Types.ObjectId)() };
    return Notification.updateOne(filter, {
      $setOnInsert: { ownerId, recipientId: recipient._id, permissionKey, ...notification }
    }, { upsert: true });
  });
  await Promise.all(writes);
};

const resolveActiveAlert = async ({ ownerId, entityId, dedupeKey }) => {
  await Notification.updateMany(
    { ownerId, entityId: String(entityId), dedupeKey, resolvedAt: null },
    { $set: { resolvedAt: new Date() } }
  );
};

const notifyInventoryStateChange = async ({ ownerId, product, previousStatus }) => {
  const currentStatus = product.status;
  const activeStatuses = ['Low Stock', 'Out of Stock'];
  const wasAlerting = activeStatuses.includes(previousStatus);
  const isAlerting = activeStatuses.includes(currentStatus);
  const baseKey = `inventory-alert:${product._id}`;

  if (wasAlerting && (!isAlerting || previousStatus !== currentStatus)) {
    await resolveActiveAlert({ ownerId, entityId: product._id, dedupeKey: baseKey });
  }
  if (!isAlerting || (wasAlerting && previousStatus === currentStatus)) return;

  const isOut = currentStatus === 'Out of Stock';
  const stock = Number(product.stock || 0);
  await createForAuthorizedUsers({
    ownerId,
    permissionKey: 'inventoryStatus',
    actionPermissionKey: isOut ? 'stockManagement' : 'supplyProcurement',
    category: 'inventory',
    severity: isOut ? 'critical' : 'warning',
    title: `${product.name} is ${isOut ? 'out of stock' : 'running low'}`,
    description: isOut
      ? 'No units are currently on hand.'
      : `${stock} ${stock === 1 ? 'unit' : 'units'} left. Reorder point is ${Number(product.reorderLevel || 0)}.`,
    route: '/owner/inventory/inventory-status',
    actionRoute: isOut ? '/owner/inventory/stock-management' : '/owner/inventory/supply-procurement',
    actionLabel: isOut ? 'Restock' : 'Create purchase order',
    entityType: 'Product',
    entityId: String(product._id),
    dedupeKey: baseKey
  });
};

const BACKFILL_AUDIT_TYPES = {
  purchaseorder: { permissionKey: 'supplyProcurement', category: 'inventory', route: '/owner/inventory/supply-procurement' },
  receiving: { permissionKey: 'supplyProcurement', category: 'inventory', route: '/owner/inventory/supply-procurement' },
  stockmovement: { permissionKey: 'stockManagement', category: 'inventory', route: '/owner/inventory/stock-management' },
  sale: { permissionKey: 'transactions', category: 'sales', route: '/owner/sales/transactions' },
  settings: { permissionKey: 'settings', category: 'system', route: '/owner/settings' },
  user: { permissionKey: 'userManagement', category: 'system', route: '/owner/user-management' }
};

const readable = (value) => String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const createForUser = async ({ ownerId, user, permissionKey, ...notification }) => {
  if (!hasPermission(user, permissionKey)) return;
  const filter = notification.dedupeKey
    ? { recipientId: user._id, dedupeKey: notification.dedupeKey, resolvedAt: null }
    : { _id: new (require('mongoose').Types.ObjectId)() };
  await Notification.updateOne(filter, {
    $setOnInsert: { ownerId, recipientId: user._id, permissionKey, ...notification }
  }, { upsert: true });
};

const backfillExistingNotifications = async ({ ownerId, user }) => {
  const products = await Product.find({ userId: ownerId, archived: { $ne: true }, status: { $in: ['Low Stock', 'Out of Stock'] } })
    .sort({ updatedAt: -1 }).limit(30).lean();
  await Promise.all(products.map((product) => {
    const isOut = product.status === 'Out of Stock';
    const stock = Number(product.stock || 0);
    return createForUser({
      ownerId, user, permissionKey: 'inventoryStatus', actionPermissionKey: isOut ? 'stockManagement' : 'supplyProcurement', category: 'inventory', severity: isOut ? 'critical' : 'warning',
      title: `${product.name} is ${isOut ? 'out of stock' : 'running low'}`,
      description: isOut ? 'No units are currently on hand.' : `${stock} ${stock === 1 ? 'unit' : 'units'} left. Reorder point is ${Number(product.reorderLevel || 0)}.`,
      route: '/owner/inventory/inventory-status', actionRoute: isOut ? '/owner/inventory/stock-management' : '/owner/inventory/supply-procurement', actionLabel: isOut ? 'Restock' : 'Create purchase order',
      entityType: 'Product', entityId: String(product._id), dedupeKey: `inventory-alert:${product._id}`, createdAt: product.updatedAt || product.createdAt
    });
  }));

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const audits = await AuditLog.find({ ownerId: String(ownerId), createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(40).lean();
  await Promise.all(audits.map((audit) => {
    const config = BACKFILL_AUDIT_TYPES[String(audit.entity || '').toLowerCase()];
    if (!config) return null;
    if (String(audit.entity || '').toLowerCase() === 'sale') {
      const actor = String(audit.actorId || '').toLowerCase();
      const userEmails = [user.ownerEmailAddress, user.businessEmail].filter(Boolean).map((value) => String(value).toLowerCase());
      if (actor && !userEmails.includes(actor)) return null;
    }
    return createForUser({
      ownerId, user, permissionKey: config.permissionKey, category: config.category, severity: 'info',
      title: `${readable(audit.entity)} ${String(audit.action || 'updated').toLowerCase()}`,
      description: 'A relevant system update was recorded.', route: config.route, actionRoute: config.route, actionLabel: `View ${readable(audit.entity)}`,
      entityType: readable(audit.entity), entityId: String(audit._id), dedupeKey: `audit:${audit._id}`, createdAt: audit.createdAt
    });
  }));
};

module.exports = { hasPermission, createForAuthorizedUsers, notifyInventoryStateChange, backfillExistingNotifications };
