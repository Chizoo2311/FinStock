const mongoose = require('mongoose');

module.exports = mongoose.model('RevokedToken', new mongoose.Schema({
  digest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}));
