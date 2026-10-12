const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  digest: { type: String, required: true, unique: true, select: false },
  sessionVersion: { type: Number, required: true },
  loginSessionVersion: { type: Number, default: 0 },
  label: String, userAgent: String, ipAddress: String,
  lastActiveAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });
module.exports = mongoose.model('ActiveSession', schema);
