const mongoose = require('mongoose');

const cashBalanceSchema = new mongoose.Schema({
  openingBalance: {
    type: Number,
    default: 0,
    min: 0,
    max: 99999999
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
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

cashBalanceSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

cashBalanceSchema.index({ userId: 1 });

module.exports = mongoose.model('CashBalance', cashBalanceSchema);
