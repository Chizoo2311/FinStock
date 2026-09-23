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
  },
  originalLineIndex: {
    type: Number,
    default: null
  },
  category: {
    type: String,
    default: ''
  },
  quantityPurchased: {
    type: Number,
    default: 0,
    min: 0
  },
  quantityPreviouslyReplaced: {
    type: Number,
    default: 0,
    min: 0
  },
  remainingReplaceableQuantity: {
    type: Number,
    default: 0,
    min: 0
  }
}, { _id: false });


const saleSchema = new mongoose.Schema({
  offlineOccurredAt: { type: Date, default: undefined },
  syncedAt: { type: Date, default: undefined },
  clientRequestId: {
    type: String,
    trim: true,
    maxlength: 128,
    default: undefined
  },
  replacementRevision: { type: Number, default: 0 },
  items: {
    type: [saleItemSchema],
    required: true,
    default: []
  },
  customerName: {
    type: String,
    default: 'N/A',
    trim: true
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
  processedBy: {
    type: String,
    default: '',
    trim: true
  },
  processedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true
  },
  paymentMethod: {
    type: String,
    enum: ['Cash', 'GCash', 'Card', 'Bank Transfer', 'Other'],
    default: 'Cash',
    trim: true
  },
  status: {
    type: String,
    enum: ['Completed', 'Returned', 'Partial Return', 'Pending', 'Approved', 'Rejected', 'Cancelled'],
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
  deliveryDate: {
    type: Date,
    default: null
  },
  proofOfPurchaseVerified: {
    type: Boolean,
    default: false
  },
  proofOfPurchaseVerificationMethod: {
    type: String,
    default: ''
  },
  proofOfPurchaseStatus: {
    type: String,
    default: ''
  },
  proofOfPurchaseVerifiedBy: {
    type: String,
    default: ''
  },
  proofOfPurchaseVerifiedAt: {
    type: Date,
    default: null
  },
  replacementCustomerRemarks: {
    type: String,
    default: ''
  },
  replacementWindowDays: {
    type: Number,
    default: 7
  },
  replacementStartDate: {
    type: Date,
    default: null
  },
  replacementDaysElapsed: {
    type: Number,
    default: null
  },
  withinReplacementPeriod: {
    type: Boolean,
    default: null
  },
  replacementEligibilityStatus: {
    type: String,
    default: ''
  },
  replacementRuleApplied: {
    type: String,
    default: ''
  },
  tileSameDayRuleApplicable: {
    type: Boolean,
    default: false
  },
  lateTileDamageReport: {
    type: Boolean,
    default: false
  },
  lateTileReportJustification: {
    type: String,
    default: ''
  },
  assessmentStatus: {
    type: String,
    default: 'Pending'
  },
  assessmentCondition: {
    type: String,
    default: ''
  },
  assessmentFindings: {
    type: String,
    default: ''
  },
  assessedBy: {
    type: String,
    default: ''
  },
  assessedAt: {
    type: Date,
    default: null
  },
  overrideRequired: {
    type: Boolean,
    default: false
  },
  overrideReason: {
    type: String,
    default: ''
  },
  overrideBy: {
    type: String,
    default: ''
  },
  overrideAt: {
    type: Date,
    default: null
  },
  returnedItemDisposition: {
    type: String,
    default: 'For Inspection'
  },
  rejectionReason: {
    type: String,
    default: ''
  },
  rejectedBy: {
    type: String,
    default: ''
  },
  rejectedAt: {
    type: Date,
    default: null
  },
  cancellationReason: {
    type: String,
    default: ''
  },
  replacementAuditTrail: {
    type: [{
      action: { type: String, default: '' },
      actor: { type: String, default: '' },
      remarks: { type: String, default: '' },
      createdAt: { type: Date, default: Date.now }
    }],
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
  taxableAmount: {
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
saleSchema.index({ userId: 1, processedByUserId: 1, createdAt: -1 });
saleSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

module.exports = mongoose.model('Sale', saleSchema);
