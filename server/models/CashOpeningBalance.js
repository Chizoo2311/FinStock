const mongoose = require('mongoose');

const cashOpeningBalanceSchema = new mongoose.Schema({
  paymentRevision: { type: Number, default: 0 },
  clientRequestId: { type: String, trim: true, maxlength: 100, default: undefined },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
    max: 99999999
  },
  effectiveDate: {
    type: String,
    required: true,
    trim: true
  },
  sourceType: {
    type: String,
    enum: ['opening_cash'],
    default: 'opening_cash',
    immutable: true
  },
  recordedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  locked: {
    type: Boolean,
    default: true,
    immutable: true
  },
  previousAmount: {
    type: Number,
    default: null
  },
  action: {
    type: String,
    enum: ['create', 'update'],
    default: 'create'
  },
  reason: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500
  },
  remarks: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500
  },
  enteredBy: {
    type: String,
    default: '',
    trim: true
  },
  enteredAt: {
    type: Date,
    default: Date.now
  }
});

cashOpeningBalanceSchema.index({ userId: 1, effectiveDate: 1, enteredAt: -1 });
cashOpeningBalanceSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });
// Legacy records may contain audited update rows. New locked daily openings are
// unique without deleting that history.
cashOpeningBalanceSchema.index(
  { userId: 1, effectiveDate: 1 },
  {
    unique: true,
    partialFilterExpression: { locked: true },
    name: 'unique_locked_opening_per_business_day'
  }
);

module.exports = mongoose.model('CashOpeningBalance', cashOpeningBalanceSchema);
