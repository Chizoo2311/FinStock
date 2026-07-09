const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  company: {
    businessName: { type: String, default: '' },
    businessType: { type: String, default: '' },
    businessAddress: { type: String, default: '' },
    contactNumber: { type: String, default: '' },
    businessEmail: { type: String, default: '' },
    legalName: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    website: { type: String, default: '' },
    tin: { type: String, default: '' }
  },
  branding: {
    logoUrl: { type: String, default: '' },
    faviconUrl: { type: String, default: '' },
    primaryColor: { type: String, default: '#1e3a5f' },
    accentColor: { type: String, default: '#f59e0b' },
    themeMode: { type: String, enum: ['light', 'dark', 'auto'], default: 'light' }
  },
  taxCurrency: {
    currency: { type: String, default: 'PHP' },
    currencyPosition: { type: String, enum: ['before', 'after'], default: 'before' },
    vatRate: { type: Number, default: 12 },
    taxCalculation: { type: String, enum: ['inclusive', 'exclusive'], default: 'inclusive' },
    enableTax: { type: Boolean, default: true }
  },
  receipt: {
    format: { type: String, default: 'thermal-80' },
    printer: { type: String, default: 'default' },
    headerText: { type: String, default: '' },
    footerText: { type: String, default: '' },
    showLogo: { type: Boolean, default: true },
    autoPrint: { type: Boolean, default: false },
    showBarcode: { type: Boolean, default: true }
  },
  updatedAt: { type: Date, default: Date.now }
});

settingsSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Settings', settingsSchema);
