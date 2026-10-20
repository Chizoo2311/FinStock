const mongoose = require('mongoose');

const cashAdjustmentSchema = new mongoose.Schema({
  supplierPayment: { type: mongoose.Schema.Types.ObjectId, ref: 'SupplierPayment', default: null },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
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
  linkedTransaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sale',
    default: null
  },
  linkedTransactionCode: {
    type: String,
    default: '',
    trim: true,
    maxlength: 40
  },
  referenceNo: {
    type: String,
    default: '',
    trim: true,
    maxlength: 80
  },
  relatedModule: {
    type: String,
    default: '',
    trim: true,
    maxlength: 80
  },
  clientRequestId: {
    type: String,
    trim: true,
    maxlength: 100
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
// Only adjustments that carry a request id take part. A sparse compound index would still index every
// adjustment (userId is always set), so two adjustments without an id would collide, and on a database
// that already had such adjustments the index could not be built at all. Existing databases move with
// scripts/migrate-cash-adjustment-index.js.
cashAdjustmentSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } }, name: 'unique_cash_adjustment_request' }
);

module.exports = mongoose.model('CashAdjustment', cashAdjustmentSchema);
