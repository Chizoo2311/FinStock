const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
  lastFailureAt: { type: Date, default: Date.now }
}, { timestamps: true });
schema.index({ ownerId: 1, attempts: 1, nextAttemptAt: 1 });
module.exports = mongoose.model('NotificationRetry', schema);
