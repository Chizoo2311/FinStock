const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
  company: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64
  },
  contactPerson: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64,
    match: [/^[A-Za-z\s]+$/, 'Contact person must contain letters and spaces only']
  },
  phone: {
    type: String,
    required: true,
    trim: true,
    maxlength: 13,
    match: [/^\+639\d{9}$/, 'Phone number must be a valid Philippine mobile number']
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address']
  },
  address: {
    type: String,
    default: '',
    maxlength: 200
  },
  categories: {
    type: [String],
    default: []
  },
  notes: {
    type: String,
    default: '',
    maxlength: 500
  },
  leadTimeDays: {
    type: Number,
    default: null,
    min: [1, 'Lead time must be at least 1 day'],
    max: [365, 'Lead time must be 365 days or less'],
    validate: { validator: v => v === null || v === undefined || Number.isInteger(v), message: 'Lead time must be a whole number of days' }
  },
  supplierId: {
    type: String,
    unique: true,
    sparse: true
  },
  status: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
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
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

supplierSchema.pre('save', function(next) {
  if (!this.supplierId) {
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    this.supplierId = `SUP-${Date.now()}-${rand}`;
  }
  this.updatedAt = new Date();
  next();
});

supplierSchema.index({ userId: 1, status: 1 });
supplierSchema.index({ userId: 1, archived: 1 });
supplierSchema.index({ userId: 1, company: 1 });
supplierSchema.index({ userId: 1, email: 1 });

module.exports = mongoose.model('Supplier', supplierSchema);
