const mongoose = require('mongoose');

const saleItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  sku: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  total: {
    type: Number,
    required: true,
    min: 0
  }
}, { _id: false });

const replacementItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  sku: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  }
}, { _id: false });


const saleSchema = new mongoose.Schema({
  items: {
    type: [saleItemSchema],
    required: true,
    default: []
  },
  customerName: {
    type: String,
    default: ''
  },
  customerEmail: {
    type: String,
    default: '',
    trim: true,
    lowercase: true
  },
  customerPhone: {
    type: String,
    default: '',
    trim: true,
    maxlength: 15,
    match: [/^\d*$/, 'Customer contact number must contain digits only']
  },
  customerAddress: {
    type: String,
    default: '',
    trim: true,
    maxlength: 160
  },
  paymentMethod: {
    type: String,
    default: 'Cash'
  },
  status: {
    type: String,
    enum: ['Completed', 'Returned', 'Partial Return', 'Pending', 'Approved'],
    default: 'Completed'
  },
  returnReason: {
    type: String,
    default: ''
  },
  replacementItems: {
    type: [replacementItemSchema],
    default: []
  },
  issuedReplacementItems: {
    type: [replacementItemSchema],
    default: []
  },
  returnedAt: {
    type: Date,
    default: null
  },
  returnRequestedBy: {
    type: String,
    default: ''
  },
  returnApprovedBy: {
    type: String,
    default: ''
  },
  returnProcessedBy: {
    type: String,
    default: ''
  },
  returnStockAppliedAt: {
    type: Date,
    default: null
  },
  originalSubtotal: {
    type: Number,
    default: null,
    min: 0
  },
  originalTotal: {
    type: Number,
    default: null,
    min: 0
  },
  replacementValueDeducted: {
    type: Boolean,
    default: false
  },
  replacementValueAdded: {
    type: Boolean,
    default: false
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0
  },
  discountType: {
    type: String,
    enum: ['percent', 'amount'],
    default: 'percent'
  },
  discountValue: {
    type: Number,
    default: 0,
    min: 0
  },
  discountAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  taxRate: {
    type: Number,
    default: 0.12,
    min: 0
  },
  taxAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  deliveryFee: {
    type: Number,
    default: 0,
    min: 0
  },
  amountTendered: {
    type: Number,
    default: 0,
    min: 0
  },
  changeAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  },
  notes: {
    type: String,
    default: ''
  },
  hash: {
    type: String,
    default: ''
  },
  blockchainTxHash: {
    type: String,
    default: ''
  },
  blockchainHash: {
    type: String,
    default: ''
  },
  blockchainAnchoredAt: {
    type: Date,
    default: null
  },
  blockchainVerifiedAt: {
    type: Date,
    default: null
  },
  isAnchored: {
    type: Boolean,
    default: false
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

saleSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Sale', saleSchema);
