const mongoose = require('mongoose');

const receivingSchema = new mongoose.Schema(
  {
    clientRequestId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: undefined
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true
    },
    poNumber: {
      type: String,
      required: true
    },
    purchaseOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      required: true,
      index: true
    },
    supplier: {
      type: String,
      default: ''
    },
    supplierDocumentReference: {
      type: String,
      default: '',
      maxlength: 100
    },
    receivedDate: {
      type: Date,
      required: true
    },
    receivedBy: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
      match: [/^[A-Za-z\s]+$/, 'Received by must contain letters and spaces only']
    },
    items: {
      type: Number,
      required: true
    },
    receivedItems: [{
      productId: { type: String, required: true },
      productName: { type: String, required: true },
      sku: { type: String, default: '' },
      orderedQty: { type: Number, default: 0 },
      previousReceivedQty: { type: Number, default: 0 },
      receivedQty: { type: Number, required: true, min: 1 },
      remainingQty: { type: Number, default: 0 }
    }],
    notes: {
      type: String,
      default: '',
      maxlength: 200
    }
  },
  { timestamps: true }
);

receivingSchema.index({ userId: 1, receivedDate: -1 });
receivingSchema.index({ userId: 1, purchaseOrderId: 1, receivedDate: -1 });
receivingSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

module.exports = mongoose.model('Receiving', receivingSchema);
