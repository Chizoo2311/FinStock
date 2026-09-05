const mongoose = require('mongoose');

const exchangeSettlementSchema = new mongoose.Schema({
  replacement: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Replacement',
    required: true
  },
  sale: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sale',
    required: true
  },
  replacementCode: { type: String, default: '', trim: true, maxlength: 40 },
  transactionCode: { type: String, default: '', trim: true, maxlength: 40 },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  direction: {
    type: String,
    enum: ['payment', 'refund'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0.01,
    max: 99999999
  },
  paymentMethod: {
    type: String,
    enum: ['Cash'],
    default: 'Cash'
  },
  activity: {
    type: String,
    enum: ['Exchange Payment', 'Exchange Refund'],
    required: true
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 240
  },
  lines: [{
    originalLineIndex: { type: Number, required: true },
    originalProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    exchangeProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    amount: { type: Number, required: true }
  }],
  processedBy: { type: String, default: '', trim: true },
  processedAt: { type: Date, default: Date.now }
}, { timestamps: true });

// One replacement can produce exactly one net settlement. This makes completion
// safe to retry without ever duplicating the financial movement.
exchangeSettlementSchema.index({ replacement: 1 }, { unique: true });
exchangeSettlementSchema.index({ userId: 1, processedAt: -1 });
exchangeSettlementSchema.index({ sale: 1, processedAt: -1 });

module.exports = mongoose.model('ExchangeSettlement', exchangeSettlementSchema);
