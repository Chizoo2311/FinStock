const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema({
  clientRequestId: {
    type: String,
    trim: true,
    maxlength: 128,
    default: undefined
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  type: {
    type: String,
    enum: ['Stock In', 'Stock Out', 'Adjustment'],
    required: true
  },
  direction: {
    type: String,
    enum: ['increase', 'decrease', ''],
    default: ''
  },
  quantity: {
    type: Number,
    required: true
  },
  reason: {
    type: String,
    default: ''
  },
  batch: {
    type: String,
    default: ''
  },
  supplier: {
    type: String,
    default: ''
  },
  reference: {
    type: String,
    default: ''
  },
  notes: {
    type: String,
    default: ''
  },
  performedBy: {
    type: String,
    default: ''
  },
  performedByName: {
    type: String,
    trim: true,
    default: ''
  },
  date: {
    type: Date,
    default: Date.now
  },
  currentStock: {
    type: Number,
    default: 0
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
});

stockMovementSchema.index({ userId: 1, date: -1 });
stockMovementSchema.index(
  { userId: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

module.exports = mongoose.model('StockMovement', stockMovementSchema);
