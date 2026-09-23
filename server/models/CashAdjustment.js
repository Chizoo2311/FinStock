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
cashAdjustmentSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('CashAdjustment', cashAdjustmentSchema);
