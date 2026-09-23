const mongoose = require('mongoose');

// MongoDB's built-in unique _id makes the lease shared across Vercel instances.
module.exports = mongoose.model('InsightGate', new mongoose.Schema({
  _id: String,
  token: String,
  expiresAt: Date
}));
