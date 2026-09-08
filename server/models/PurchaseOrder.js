const mongoose = require('mongoose');

const purchaseOrderSchema = new mongoose.Schema(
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
      required: true,
      unique: true
    },
    supplier: {
      type: String,
      required: true,
      trim: true
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null
    },
    items: {
      type: Number,
      required: true
    },
    itemDetails: [{
      productId: { type: String },
      productName: { type: String, required: true },
      sku: { type: String, default: '' },
      quantity: { type: Number, required: true, min: 1 },
      unitCost: { type: Number, default: 0 }
    }],
    total: {
      type: Number,
      required: true
    },
    expectedDelivery: {
      type: Date
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    actualReceivedDate: {
      type: Date
    },
    archived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Pending', 'Partial', 'Received', 'Cancelled'],
      default: 'Pending'
    }
  },
  { timestamps: true }
);

purchaseOrderSchema.index({ userId: 1, createdAt: -1 });
purchaseOrderSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
