const mongoose = require('mongoose');

const cashReconciliationSchema = new mongoose.Schema({
  clientRequestId: { type: String, trim: true, maxlength: 100, default: undefined },
  lateOfflineSalesTotal: { type: Number, default: 0 },
  lateOfflineSalesCount: { type: Number, default: 0 },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  businessDate: {
    type: String,
    required: true,
    trim: true
  },
  expectedCash: {
    type: Number,
    required: true
  },
  actualCash: {
    type: Number,
    required: true,
    min: 0,
    max: 99999999
  },
  difference: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['balanced', 'short', 'over'],
    required: true
  },
  notes: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500
  },
  reconciledBy: {
    type: String,
    required: true,
    trim: true
  },
  reconciledAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

cashReconciliationSchema.index({ userId: 1, businessDate: 1 }, { unique: true });
cashReconciliationSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });
cashReconciliationSchema.index({ userId: 1, reconciledAt: -1 });

module.exports = mongoose.model('CashReconciliation', cashReconciliationSchema);
