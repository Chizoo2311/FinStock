const mongoose = require('mongoose');

const LOW_STOCK_THRESHOLD = 26;
const OVERSTOCK_THRESHOLD = 1000;

const variantSchema = new mongoose.Schema({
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
    default: 0
  }
}, { _id: true });

const supplierSchema = new mongoose.Schema({
  supplierId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier',
    default: null
  },
  name: {
    type: String,
    default: '',
    trim: true
  },
  contact: {
    type: String,
    default: '',
    trim: true
  },
  phone: {
    type: String,
    default: '',
    trim: true
  },
  cost: {
    type: Number,
    default: 0,
    min: 0
  }
}, { _id: false });

const productSchema = new mongoose.Schema({
  // Basic Information
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  category: {
    type: String,
    required: true,
    trim: true,
    default: 'Other'
  },
  subcategory: {
    type: String,
    default: ''
  },
  brand: {
    type: String,
    default: ''
  },

  // Product Details
  size: {
    type: String,
    default: ''
  },
  weight: {
    type: String,
    default: ''
  },
  material: {
    type: String,
    default: ''
  },
  color: {
    type: String,
    default: ''
  },

  // SKU and Barcode
  sku: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  barcode: {
    type: String,
    default: ''
  },

  // Backwards-compatible product identifier
  // Some older deployments may have created a unique index on `productId`.
  // Ensure every document has a unique `productId` string to avoid duplicate-null errors.
  productId: {
    type: String,
    unique: true,
    index: true,
    default: () => new mongoose.Types.ObjectId().toString()
  },

  // Pricing and Cost
  cost: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  },
  price: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  },
  discount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },

  // Stock Information
  stock: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  },
  reorderLevel: {
    type: Number,
    default: LOW_STOCK_THRESHOLD,
    min: 0
  },
  reorderQuantity: {
    type: Number,
    default: 0,
    min: 0
  },
  status: {
    type: String,
    enum: ['In Stock', 'Low Stock', 'Out of Stock', 'Overstocked'],
    default: 'In Stock'
  },
  condition: {
    type: String,
    enum: ['New', 'Damaged', 'Returned'],
    default: 'New'
  },

  // Batch/Lot Information
  batchNumber: {
    type: String,
    default: ''
  },
  expiryDate: {
    type: Date,
    default: null
  },

  // Supplier Information
  supplierName: {
    type: String,
    default: '',
    trim: true
  },
  supplierContact: {
    type: String,
    default: '',
    trim: true
  },
  supplierPhone: {
    type: String,
    default: '',
    trim: true
  },
  suppliers: {
    type: [supplierSchema],
    default: []
  },

  // Variants
  variants: [variantSchema],

  // Images
  productImages: [String],

  // Metadata
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  archiveDeletedAt: { type: Date, default: null },
  archived: {
    type: Boolean,
    default: false
  },
  archivedAt: {
    type: Date,
    default: null
  },
  archivedBy: {
    type: String,
    trim: true,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update status based on stock level before saving
productSchema.pre('save', function(next) {
  const reorderLevel = Math.max(
    typeof this.reorderLevel === 'number' ? this.reorderLevel : LOW_STOCK_THRESHOLD,
    LOW_STOCK_THRESHOLD
  );
  if (this.stock === 0) {
    this.status = 'Out of Stock';
  } else if (this.stock >= OVERSTOCK_THRESHOLD) {
    this.status = 'Overstocked';
  } else if (this.stock <= reorderLevel) {
    this.status = 'Low Stock';
  } else {
    this.status = 'In Stock';
  }
  this.updatedAt = new Date();
  next();
});

// Index for efficient queries
productSchema.index({ userId: 1, archived: 1 });
productSchema.index({ sku: 1, userId: 1 });
productSchema.index({ category: 1, userId: 1 });

module.exports = mongoose.model('Product', productSchema);
