const Notification = require('../models/Notification');
const User = require('../models/User');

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

module.exports = { hasPermission, createForAuthorizedUsers, notifyInventoryStateChange };
