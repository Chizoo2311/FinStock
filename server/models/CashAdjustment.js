const mongoose = require('mongoose');

const cashAdjustmentSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['add', 'remove'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
    max: 99999999
  },
  reason: {
    type: String,
    required: true,
    trim: true
  },
  notes: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500
  },
  adjustedBy: {
    type: String,
    default: '',
    trim: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

cashAdjustmentSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('CashAdjustment', cashAdjustmentSchema);
