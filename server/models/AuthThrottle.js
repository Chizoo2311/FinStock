const mongoose = require('mongoose');

module.exports = mongoose.model('AuthThrottle', new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}));
