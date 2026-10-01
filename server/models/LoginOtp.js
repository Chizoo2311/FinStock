const mongoose = require('mongoose');

const loginOtpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true
    },
    purpose: {
      type: String,
      required: true,
      default: 'login',
      enum: ['login', 'settings_edit'],
      index: true
    },
    otpHash: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }
    },
    attempts: {
      type: Number,
      default: 0
    },
    used: {
      type: Boolean,
      default: false
    },
    completionHash: { type: String, select: false }
  },
  { timestamps: true }
);

module.exports = mongoose.model('LoginOtp', loginOtpSchema);
