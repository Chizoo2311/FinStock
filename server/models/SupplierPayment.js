const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  poNumber: { type: String, required: true },
  amount: { type: Number, required: true, min: 0.01, max: 99999999 },
  cashAdjustment: { type: mongoose.Schema.Types.ObjectId, ref: 'CashAdjustment', required: true },
  clientRequestId: { type: String, required: true, maxlength: 100 },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  recordedBy: { type: String, required: true }
}, { timestamps: true });
schema.index({ userId: 1, clientRequestId: 1 }, { unique: true });
schema.index({ userId: 1, purchaseOrder: 1, createdAt: -1 });
module.exports = mongoose.model('SupplierPayment', schema);
