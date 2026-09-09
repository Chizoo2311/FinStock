const mongoose = require('mongoose');
const Sale = require('./Sale');
const itemSchema = Sale.schema.path('replacementItems').schema.clone();
itemSchema.add({
  reason: { type: String, required: true },
  remarks: { type: String, default: '' },
  resolution: { type: String, enum: ['same', 'exchange', 'shortage'], required: true },
  exchangeProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  exchangeName: String, exchangeSku: String, exchangePrice: Number, exchangeQuantity: Number,
  priceDifference: { type: Number, default: 0 },
  physicalReturn: { type: Boolean, default: false },
  returnHandling: String, returnRemarks: String
});
const schema = new mongoose.Schema({
  clientRequestId: { type: String, trim: true, maxlength: 128, default: undefined },
  sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled'], default: 'Pending' },
  items: { type: [itemSchema], required: true },
  issueReportedDate: { type: Date, required: true },
  verificationMethod: { type: String, required: true },
  purchaseVerified: { type: Boolean, required: true },
  policy: { type: mongoose.Schema.Types.Mixed, required: true },
  customerNotes: { type: String, default: '' },
  priceDifference: { type: Number, default: 0 },
  settlementStatus: { type: String, enum: ['Not Required', 'Required', 'Settled'], default: 'Not Required' },
  settlement: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeSettlement', default: null },
  settlementMethod: { type: String, enum: ['Cash'], default: 'Cash' },
  settlementProcessedAt: Date,
  cashAdjustment: { type: mongoose.Schema.Types.ObjectId, ref: 'CashAdjustment' },
  fulfillmentMethod: { type: String, enum: ['Release Now', 'Customer Pickup', 'Delivery'], default: 'Release Now' },
  scheduledDeliveryDate: Date, deliveryNotes: String, approvedAt: Date, completedAt: Date,
  deliveryAddress: { type: String, default: '' },
  deliveryContactPerson: { type: String, default: '' },
  deliveryContactNumber: { type: String, default: '' },
  approvalRemarks: String, rejectionReason: String,
  activity: [{ action: String, actor: String, at: { type: Date, default: Date.now }, remarks: String }],
  legacySale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' }
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ userId: 1, createdAt: -1 });
schema.index({ sale: 1, status: 1 });
schema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);
schema.index({ legacySale: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model('Replacement', schema);
