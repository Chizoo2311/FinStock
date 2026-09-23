const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Product = require('../models/Product');
const NotificationRetry = require('../models/NotificationRetry');
const { randomUUID } = require('crypto');

const SETTINGS_PERMISSION_KEYS = [
  'settings',
  'settingsCompanyInformation',
  'settingsBranding',
  'settingsAccountsSecurity',
  'settingsSystemActivity',
  'settingsArchive'
];
const backfillTimestamps = new Map();
const BACKFILL_INTERVAL_MS = 60 * 1000;

const hasPermission = (user, permissionKey) => {
  const role = String(user?.role || '').toLowerCase();
  if (role === 'admin' || role === 'owner') return true;
  if (permissionKey === 'settings') {
    return SETTINGS_PERMISSION_KEYS.some((key) => Boolean(user?.permissions?.[key]));
  }
  return Boolean(user?.permissions?.[permissionKey]);
};

const actorFromRequest = (req) => ({
  actorId: String(req?.user?.id || req?.user?._id || req?.user?.email || ''),
  actorName: String(
    req?.user?.fullName
    || req?.user?.name
    || req?.user?.email
    || req?.user?.ownerEmailAddress
    || 'System user'
  ).trim()
});

const formatMoney = (value) => `₱${Number(value || 0).toLocaleString('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})}`;

const getOwnerUsers = async (ownerId, permissionKey) => {
  const users = await User.find({
    isActive: { $ne: false },
    archived: { $ne: true },
    $or: [{ _id: ownerId }, { ownerId }]
  }).select('_id role permissions').lean();
  return users.filter((user) => hasPermission(user, permissionKey));
};

const deliverForAuthorizedUsers = async ({ ownerId, permissionKey, recipientIds, ...notification }) => {
  const recipients = (await getOwnerUsers(ownerId, permissionKey)).filter((user) => (
    !recipientIds || recipientIds.map(String).includes(String(user._id))
  ));
  const writes = recipients.map((recipient) => {
    const dedupeRecipientKey = notification.dedupeKey
      ? `${recipient._id}:${notification.dedupeKey}`
      : undefined;
    const filter = notification.dedupeKey
      ? { $or: [
        { dedupeRecipientKey },
        { recipientId: recipient._id, dedupeKey: notification.dedupeKey, resolvedAt: null }
      ] }
      : { _id: new mongoose.Types.ObjectId() };
    const update = {
      $setOnInsert: { ownerId, recipientId: recipient._id, permissionKey, ...notification }
    };
    if (dedupeRecipientKey) update.$set = { dedupeRecipientKey };
    return Notification.updateOne(filter, update, { upsert: true }).catch((error) => {
      if (error?.code === 11000) return null;
      throw error;
    });
  });
  await Promise.all(writes);
};

const createForAuthorizedUsers = async (payload) => {
  const delivery = { ...payload, dedupeKey: payload.dedupeKey || `event:${randomUUID()}` };
  try {
    await deliverForAuthorizedUsers(delivery);
  } catch (error) {
    console.warn('Notification delivery failed; scheduling retry', { eventType: payload.eventType, ownerId: String(payload.ownerId) });
    try { await NotificationRetry.create({ ownerId: payload.ownerId, payload: delivery }); }
    catch (queueError) { console.error('Notification retry could not be persisted', { eventType: payload.eventType, ownerId: String(payload.ownerId) }); }
  }
};

const retryFailedNotifications = async (ownerId) => {
  for (let count = 0; count < 10; count += 1) {
    const job = await NotificationRetry.findOneAndUpdate(
      { ownerId, attempts: { $lt: 5 }, nextAttemptAt: { $lte: new Date() } },
      { $inc: { attempts: 1 }, $set: { nextAttemptAt: new Date(Date.now() + 60000) } },
      { new: true, sort: { nextAttemptAt: 1 } }
    );
    if (!job) break;
    try {
      await deliverForAuthorizedUsers(job.payload);
      await NotificationRetry.deleteOne({ _id: job._id });
    } catch (error) {
      await NotificationRetry.updateOne({ _id: job._id }, { $set: {
        lastFailureAt: new Date(), nextAttemptAt: new Date(Date.now() + Math.min(3600000, 60000 * 2 ** job.attempts))
      } });
      console.warn('Notification retry failed', { retryId: String(job._id), attempts: job.attempts });
    }
  }
};

const createForUser = async ({ ownerId, user, permissionKey, ...notification }) => {
  if (!hasPermission(user, permissionKey)) return;
  const dedupeRecipientKey = notification.dedupeKey
    ? `${user._id}:${notification.dedupeKey}`
    : undefined;
  const filter = notification.dedupeKey
    ? { $or: [
      { dedupeRecipientKey },
      { recipientId: user._id, dedupeKey: notification.dedupeKey, resolvedAt: null }
    ] }
    : { _id: new mongoose.Types.ObjectId() };
  const update = {
    $setOnInsert: { ownerId, recipientId: user._id, permissionKey, ...notification }
  };
  if (dedupeRecipientKey) update.$set = { dedupeRecipientKey };
  await Notification.updateOne(filter, update, { upsert: true }).catch((error) => {
    if (error?.code === 11000) return null;
    throw error;
  });
};

const resolveActiveAlert = async ({ ownerId, entityId, dedupeKey }) => {
  await Notification.updateMany(
    { ownerId, entityId: String(entityId), dedupeKey, resolvedAt: null },
    { $set: { resolvedAt: new Date() }, $unset: { dedupeRecipientKey: '' } }
  );
};

const inventoryNotificationPayload = ({ product, isOut }) => {
  const stock = Number(product.stock || 0);
  const status = isOut ? 'Out of Stock' : 'Low Stock';
  const productId = String(product._id);
  return {
    actionPermissionKey: 'supplyProcurement',
    category: 'inventory',
    eventType: isOut ? 'inventory_out_of_stock' : 'inventory_low_stock',
    relatedModule: 'Inventory',
    severity: isOut ? 'critical' : 'warning',
    title: isOut ? 'Out of Stock Alert' : 'Low Stock Alert',
    description: isOut
      ? `${product.name} is currently out of stock.`
      : `${product.name} has reached its minimum stock level. ${stock} ${stock === 1 ? 'unit' : 'units'} remaining.`,
    route: `/owner/inventory/inventory-status?tab=${encodeURIComponent(status)}&sku=${encodeURIComponent(product.sku || productId)}&highlight=${encodeURIComponent(productId)}`,
    actionRoute: `/owner/inventory/supply-procurement?createForProduct=${encodeURIComponent(productId)}`,
    actionLabel: 'Create purchase order',
    entityType: 'Product',
    entityId: productId,
    reference: product.sku || productId,
    context: product.name,
    actorId: 'system',
    actorName: 'System',
    metadata: {
      productName: product.name,
      sku: product.sku || '',
      stock,
      reorderLevel: Number(product.reorderLevel || 0),
      status
    },
    dedupeKey: `inventory-alert:${productId}`
  };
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

  await createForAuthorizedUsers({
    ownerId,
    permissionKey: 'inventoryStatus',
    ...inventoryNotificationPayload({ product, isOut: currentStatus === 'Out of Stock' })
  });
};

// Backfill only active inventory alerts because they represent current business
// state. Audit history is intentionally not mirrored into Notifications.
const backfillExistingNotifications = async ({ ownerId, user }) => {
  const cacheKey = `${ownerId}:${user?._id}`;
  const lastRun = backfillTimestamps.get(cacheKey) || 0;
  if (Date.now() - lastRun < BACKFILL_INTERVAL_MS) return;
  backfillTimestamps.set(cacheKey, Date.now());
  const products = await Product.find({
    userId: ownerId,
    archived: { $ne: true },
    status: { $in: ['Low Stock', 'Out of Stock'] }
  }).sort({ updatedAt: -1 }).limit(30).lean();

  await Promise.all(products.map((product) => createForUser({
    ownerId,
    user,
    permissionKey: 'inventoryStatus',
    ...inventoryNotificationPayload({ product, isOut: product.status === 'Out of Stock' }),
    createdAt: product.updatedAt || product.createdAt
  })));
};

module.exports = {
  retryFailedNotifications,
  actorFromRequest,
  backfillExistingNotifications,
  createForAuthorizedUsers,
  formatMoney,
  hasPermission,
  notifyInventoryStateChange
};
