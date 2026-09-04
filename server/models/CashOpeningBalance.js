const mongoose = require('mongoose');

const cashOpeningBalanceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
    max: 99999999
  },
  effectiveDate: {
    type: String,
    required: true,
    trim: true
  },
  previousAmount: {
    type: Number,
    default: null
  },
  action: {
    type: String,
    enum: ['create', 'update'],
    default: 'create'
  },
  reason: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500
  },
  enteredBy: {
    type: String,
    default: '',
    trim: true
  },
  enteredAt: {
    type: Date,
    default: Date.now
  }
});

cashOpeningBalanceSchema.index({ userId: 1, effectiveDate: 1, enteredAt: -1 });

module.exports = mongoose.model('CashOpeningBalance', cashOpeningBalanceSchema);
