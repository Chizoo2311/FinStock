const mongoose = require('mongoose');

const productCategorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64,
    match: [/^[A-Za-z\s]+$/, 'Category name must contain letters and spaces only']
  },
  description: {
    type: String,
    default: '',
    maxlength: 500
  },
  image: {
    type: String,
    default: ''
  },
  type: {
    type: String,
    default: 'Default',
    maxlength: 32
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

productCategorySchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

productCategorySchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('ProductCategory', productCategorySchema);
