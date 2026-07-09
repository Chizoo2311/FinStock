const crypto = require('crypto');
const mongoose = require('mongoose');

// Data snapshot for secure storage
const dataSnapshotSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Encrypted data storage
  data: {
    type: Object,
    required: true
  },
  
  encryptionMethod: {
    type: String,
    enum: ['none', 'aes-256-gcm'],
    default: 'none'
  },
  
  encryptionKey: String, // Encrypted encryption key
  
  createdAt: {
    type: Date,
    default: () => new Date(),
    index: true
  },
  
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
  }
});

module.exports = mongoose.model('DataSnapshot', dataSnapshotSchema);
