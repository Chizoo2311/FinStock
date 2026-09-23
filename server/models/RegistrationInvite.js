const mongoose = require('mongoose');

const registrationInviteSchema = new mongoose.Schema({
  tokenHash: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  purpose: {
    type: String,
    enum: ['owner_registration'],
    default: 'owner_registration'
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  result: { type: mongoose.Schema.Types.Mixed },
  requestHash: { type: String },
  usedAt: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('RegistrationInvite', registrationInviteSchema);
