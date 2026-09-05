const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permissionKey: { type: String, required: true, trim: true },
  actionPermissionKey: { type: String, default: '', trim: true },
  category: { type: String, enum: ['inventory', 'sales', 'system'], required: true },
  eventType: { type: String, required: true, trim: true, maxlength: 80, index: true },
  relatedModule: { type: String, required: true, trim: true, maxlength: 80 },
  severity: { type: String, enum: ['info', 'success', 'warning', 'critical'], default: 'info' },
  title: { type: String, required: true, maxlength: 160 },
  description: { type: String, default: '', maxlength: 280 },
  route: { type: String, default: '' },
  actionRoute: { type: String, default: '' },
  actionLabel: { type: String, default: '', maxlength: 64 },
  entityType: { type: String, default: '', trim: true },
  entityId: { type: String, default: '', trim: true },
  reference: { type: String, default: '', trim: true, maxlength: 80 },
  context: { type: String, default: '', trim: true, maxlength: 160 },
  actorId: { type: String, default: '', trim: true, maxlength: 160 },
  actorName: { type: String, default: '', trim: true, maxlength: 160 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  dedupeKey: { type: String, default: '', trim: true, index: true },
  dedupeRecipientKey: { type: String, default: undefined, trim: true, unique: true, sparse: true },
  readAt: { type: Date, default: null },
  archivedAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, index: true }
});

notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, archivedAt: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, dedupeKey: 1, resolvedAt: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
