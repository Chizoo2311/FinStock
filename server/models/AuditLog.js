const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  ownerId: {
    type: String,
    index: true,
    required: true
  },
  actorId: {
    type: String,
    default: ''
  },
  actor: {
    type: String,
    default: ''
  },
  entity: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64
  },
  action: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64
  },
  details: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
