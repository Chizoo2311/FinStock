const mongoose = require('mongoose');

// One row per backup attempt. The file itself is in cloud storage; this is the history.
const backupRecordSchema = new mongoose.Schema({
  status: { type: String, enum: ['Running', 'Completed', 'Failed', 'Expired'], required: true },
  trigger: { type: String, enum: ['Scheduled', 'Manual'], required: true },
  requestedBy: { type: String, default: '', trim: true, maxlength: 129 },
  // Set on manual backups so a repeated request returns the first result.
  requestKey: { type: String, trim: true, maxlength: 100 },
  objectKey: { type: String, default: '' },
  sizeBytes: { type: Number, default: 0 },
  documents: { type: Number, default: 0 },
  collections: [{ _id: false, name: String, count: Number }],
  startedAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
  durationMs: { type: Number, default: 0 },
  error: { type: String, default: '', maxlength: 300 },
  expiredAt: { type: Date, default: null },
  // Set while a restore of this backup is running, so two restores cannot overlap.
  restoringSince: { type: Date, default: null },
  restores: [{
    _id: false,
    database: String,
    requestKey: String,
    restoredAt: Date,
    restoredBy: String,
    documents: Number,
    warnings: [String],
    removedAt: { type: Date, default: null },
    removedBy: { type: String, default: '' }
  }]
}, { timestamps: true });

backupRecordSchema.index({ requestKey: 1 }, { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } });
backupRecordSchema.index({ startedAt: -1 });
// Only one backup can be running at a time.
backupRecordSchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'Running' } });

module.exports = mongoose.model('BackupRecord', backupRecordSchema);
