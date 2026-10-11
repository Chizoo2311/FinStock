const mongoose = require('mongoose');
const zlib = require('zlib');
const { Readable, Transform, PassThrough, pipeline: pipelineStreams } = require('stream');
const { pipeline } = require('stream/promises');
const BackupRecord = require('../models/BackupRecord');
const storage = require('./backupStorage');
const archive = require('./backupArchive');

const STALE_AFTER_MS = 10 * 60 * 1000;
const DEFAULT_RETENTION_DAYS = 30;
const OBJECT_PREFIX = 'finstock-backups/';
const COPY_MARK = '_rst_';

// Short-lived sign-in data. A restored one-time code, lockout or session would be useless or misleading.
const SKIPPED_MODELS = ['LoginOtp', 'EmailVerification', 'PasswordReset', 'AuthThrottle', 'ActiveSession', 'BackupRecord'];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const retentionDays = () => {
  const days = Number(process.env.BACKUP_RETENTION_DAYS);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? days : DEFAULT_RETENTION_DAYS;
};

// Names of the settings that are still missing; values are never returned.
const missingConfig = () => {
  const missing = storage.missingStorageConfig();
  if (!archive.parseEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY)) missing.push('BACKUP_ENCRYPTION_KEY');
  return missing;
};

const requireConfig = () => {
  const missing = missingConfig();
  if (missing.length) throw fail(`Backups are not set up yet. Missing server settings: ${missing.join(', ')}. Nothing was changed.`, 503);
  return archive.parseEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY);
};

const skippedCollections = () => new Set(SKIPPED_MODELS.map((name) => {
  try { return require(`../models/${name}`).collection.name; } catch { return null; }
}).filter(Boolean));

const stamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

const safeError = (error) => String(error?.message || 'Unknown error').replace(/[\r\n]+/g, ' ').slice(0, 300);

const present = (record) => ({
  id: String(record._id),
  status: record.status,
  trigger: record.trigger,
  requestedBy: record.requestedBy || '',
  file: record.objectKey ? record.objectKey.replace(OBJECT_PREFIX, '') : '',
  sizeBytes: record.sizeBytes || 0,
  documents: record.documents || 0,
  collections: (record.collections || []).map((item) => ({ name: item.name, count: item.count })),
  startedAt: record.startedAt,
  completedAt: record.completedAt,
  durationMs: record.durationMs || 0,
  error: record.error || '',
  expiredAt: record.expiredAt,
  restoring: Boolean(record.restoringSince && Date.now() - new Date(record.restoringSince).getTime() < STALE_AFTER_MS),
  copies: (record.restores || []).filter((copy) => !copy.removedAt).map((copy) => ({
    database: copy.database, restoredAt: copy.restoredAt, restoredBy: copy.restoredBy,
    documents: copy.documents, warnings: copy.warnings || []
  }))
});

// A run that never reported back (the function was stopped) is closed so it does not block the next one.
const closeStaleRuns = () => BackupRecord.updateMany(
  { status: 'Running', startedAt: { $lt: new Date(Date.now() - STALE_AFTER_MS) } },
  { $set: { status: 'Failed', error: 'The backup did not finish. No backup file was kept.', completedAt: new Date() } }
);

// The unique indexes are what stop two backups running at once and a repeated request creating a second backup.
// They are built here, once the database is connected: the automatic build at start-up runs before the
// connection exists (command buffering is off in this app) and fails.
let indexesReady = null;
const ensureIndexes = () => {
  indexesReady ||= BackupRecord.createIndexes().catch((error) => { indexesReady = null; throw error; });
  return indexesReady;
};

const runBackup = async ({ trigger, requestedBy = '', requestKey } = {}) => {
  const key = requireConfig();
  await ensureIndexes();
  if (requestKey) {
    const earlier = await BackupRecord.findOne({ requestKey });
    if (earlier) return { record: present(earlier), duplicate: true };
  }
  await closeStaleRuns();
  const startedAt = new Date();
  let record;
  try {
    record = await BackupRecord.create({ status: 'Running', trigger, requestedBy, requestKey: requestKey || undefined, startedAt });
  } catch (error) {
    if (error.code === 11000) throw fail('A backup is already running. Wait for it to finish, then refresh. Nothing was changed.', 409);
    throw error;
  }

  const db = mongoose.connection.db;
  const objectKey = `${OBJECT_PREFIX}${db.databaseName}-${stamp(startedAt)}-${String(record._id).slice(-6)}.fsbk`;
  const counts = {};
  let sizeBytes = 0;
  let uploaded = false;
  // One point-in-time view of every collection, so a sale and its stock movement are never split across the backup.
  const session = mongoose.connection.client.startSession({ snapshot: true });
  try {
    const skipped = skippedCollections();
    const listed = await db.listCollections({}, { nameOnly: false }).toArray();
    const collections = [];
    for (const item of listed) {
      if (item.type === 'view' || item.name.startsWith('system.') || skipped.has(item.name)) continue;
      collections.push({ name: item.name, indexes: await db.collection(item.name).indexes() });
    }
    collections.sort((a, b) => a.name.localeCompare(b.name));

    const frames = async function* frames() {
      yield archive.manifestFrame({ version: 1, database: db.databaseName, createdAt: startedAt.toISOString(), collections });
      for (const { name } of collections) {
        counts[name] = 0;
        const cursor = db.collection(name).find({}, { raw: true, session, batchSize: 500 });
        for await (const document of cursor) {
          counts[name] += 1;
          yield archive.documentFrame(name, document);
        }
      }
      yield archive.trailerFrame({ counts });
    };
    const meter = new Transform({ transform(chunk, encoding, callback) { sizeBytes += chunk.length; callback(null, chunk); } });
    const body = new PassThrough();
    const uploading = storage.upload(objectKey, body);
    uploading.catch(() => {});
    await Promise.all([
      pipeline(Readable.from(frames(), { objectMode: false }), zlib.createGzip(), archive.createEncryptStream(key), meter, body),
      uploading
    ]);
    uploaded = true;

    const completedAt = new Date();
    record.set({
      status: 'Completed', objectKey, sizeBytes, completedAt, durationMs: completedAt - startedAt,
      documents: Object.values(counts).reduce((sum, count) => sum + count, 0),
      collections: Object.entries(counts).map(([name, count]) => ({ name, count }))
    });
    await record.save();
    return { record: present(record), duplicate: false };
  } catch (error) {
    // A file whose history row could not be saved is removed too, so storage and history always agree.
    await storage.remove(objectKey).catch(() => {});
    await BackupRecord.updateOne({ _id: record._id }, { $set: {
      status: 'Failed', completedAt: new Date(), durationMs: Date.now() - startedAt.getTime(),
      error: uploaded ? 'The backup was uploaded but could not be recorded, so the file was removed.' : safeError(error)
    } }).catch(() => {});
    throw Object.assign(fail('The backup could not be completed. No backup file was kept. Try again.', 502), { cause: error });
  } finally {
    await session.endSession().catch(() => {});
  }
};

// Removes backup files past the retention period and marks their history rows as expired.
const cleanupExpired = async () => {
  requireConfig();
  const candidates = await BackupRecord.find({ status: 'Completed' }).select('status completedAt objectKey').lean();
  const expired = archive.selectExpired(candidates, new Date(), retentionDays());
  let removed = 0;
  const failed = [];
  for (const record of expired) {
    try {
      await storage.remove(record.objectKey);
      await BackupRecord.updateOne({ _id: record._id, status: 'Completed' }, { $set: { status: 'Expired', expiredAt: new Date() } });
      removed += 1;
    } catch (error) {
      failed.push(String(record._id));
    }
  }
  return { removed, failed: failed.length };
};

const indexOptions = (index) => {
  const { v, key, ns, background, ...options } = index;
  return options;
};

const restoreToCopy = async ({ id, restoredBy = '', requestKey }) => {
  const key = requireConfig();
  if (!mongoose.Types.ObjectId.isValid(id)) throw fail('Backup not found. Nothing was changed.', 404);
  const existing = await BackupRecord.findById(id);
  if (!existing) throw fail('Backup not found. Refresh the list. Nothing was changed.', 404);
  const earlier = requestKey && (existing.restores || []).find((copy) => copy.requestKey === requestKey);
  if (earlier) return { record: present(existing), database: earlier.database, documents: earlier.documents, warnings: earlier.warnings || [], duplicate: true };
  if (existing.status !== 'Completed') throw fail('Only a completed backup can be restored. Nothing was changed.', 409);

  const now = new Date();
  const locked = await BackupRecord.findOneAndUpdate(
    { _id: id, status: 'Completed', $or: [{ restoringSince: null }, { restoringSince: { $lt: new Date(now.getTime() - STALE_AFTER_MS) } }] },
    { $set: { restoringSince: now } }, { new: true }
  );
  if (!locked) throw fail('This backup is already being restored. Wait for it to finish, then refresh. Nothing was changed.', 409);

  const client = mongoose.connection.client;
  const liveName = mongoose.connection.db.databaseName;
  const copyName = `${liveName.slice(0, 20)}${COPY_MARK}${stamp(now).slice(2, 15).replace('T', '')}`;
  const copy = client.db(copyName);
  let created = false;
  try {
    const reader = archive.createFrameReader();
    const { BSON } = mongoose.mongo;
    const inserted = {};
    const batches = new Map();
    let manifest = null;
    let trailer = null;
    const flush = async (name) => {
      const documents = batches.get(name);
      if (!documents?.length) return;
      batches.set(name, []);
      created = true;
      await copy.collection(name).insertMany(documents, { ordered: true });
      inserted[name] = (inserted[name] || 0) + documents.length;
    };
    const source = await storage.download(locked.objectKey);
    // The callback form destroys every stage when one fails, so a wrong key or a broken download ends the loop below.
    const frames = pipelineStreams(source, archive.createDecryptStream(key), zlib.createGunzip(), () => {});
    for await (const chunk of frames) {
      for (const frame of reader.push(chunk)) {
        if (frame.type === archive.FRAME_MANIFEST) manifest = frame.value;
        else if (frame.type === archive.FRAME_TRAILER) trailer = frame.value;
        else {
          if (!manifest) throw new Error('Backup file is damaged');
          if (!batches.has(frame.collection)) batches.set(frame.collection, []);
          // Number types are kept exactly as stored (Int32, Double, Long are not merged into one JS number).
          batches.get(frame.collection).push(BSON.deserialize(frame.bson, { promoteValues: false }));
          if (batches.get(frame.collection).length >= 500) await flush(frame.collection);
        }
      }
    }
    reader.finish();
    for (const name of batches.keys()) await flush(name);
    if (!manifest || !trailer) throw new Error('Backup file is incomplete');
    for (const [name, count] of Object.entries(trailer.counts || {})) {
      if ((inserted[name] || 0) !== count) throw new Error(`Restored ${inserted[name] || 0} of ${count} records in ${name}`);
    }

    const warnings = [];
    for (const { name, indexes } of manifest.collections || []) {
      created = true;
      // Empty collections are created too, so the copy has the same shape as the original.
      if (!inserted[name]) await copy.createCollection(name).catch(() => {});
      for (const index of indexes || []) {
        if (index.name === '_id_') continue;
        try { await copy.collection(name).createIndex(index.key, indexOptions(index)); }
        catch (error) { warnings.push(`Index ${index.name} on ${name} was not recreated.`); }
      }
    }
    warnings.push('Database views (such as the combined transactions view) are not part of a backup; FinStock recreates them when it starts on a database.');

    const documents = Object.values(inserted).reduce((sum, count) => sum + count, 0);
    const updated = await BackupRecord.findByIdAndUpdate(id, {
      $set: { restoringSince: null },
      $push: { restores: { database: copyName, requestKey: requestKey || '', restoredAt: new Date(), restoredBy, documents, warnings } }
    }, { new: true });
    return { record: present(updated), database: copyName, documents, warnings, duplicate: false };
  } catch (error) {
    if (created) await copy.dropDatabase().catch(() => {});
    await BackupRecord.updateOne({ _id: id }, { $set: { restoringSince: null } }).catch(() => {});
    if (error.status) throw error;
    const denied = error.code === 13 || /not authorized|not allowed/i.test(error.message || '');
    throw Object.assign(fail(denied
      ? 'The database user is not allowed to create a separate database for the copy. Give it read and write access to any database, then try again. Nothing was changed.'
      : /decrypt|not a FinStock|damaged|incomplete/i.test(error.message || '')
        ? `${error.message} No copy was kept and live data was not changed.`
        : 'The backup could not be restored to a copy. No copy was kept and live data was not changed. Try again.', denied ? 403 : 502), { cause: error });
  }
};

// Drops a restored copy. Only databases that FinStock created as a copy, and that are recorded, can be dropped.
const removeCopy = async ({ database, removedBy = '' }) => {
  const liveName = mongoose.connection.db.databaseName;
  const name = String(database || '');
  if (!name || name === liveName || !name.includes(COPY_MARK)) throw fail('That is not a restored copy. Nothing was changed.', 400);
  const record = await BackupRecord.findOne({ restores: { $elemMatch: { database: name, removedAt: null } } });
  if (!record) throw fail('That copy is no longer listed. Refresh the list. Nothing was changed.', 404);
  await mongoose.connection.client.db(name).dropDatabase();
  const updated = await BackupRecord.findOneAndUpdate(
    { _id: record._id, 'restores.database': name },
    { $set: { 'restores.$.removedAt': new Date(), 'restores.$.removedBy': removedBy } }, { new: true }
  );
  return { record: present(updated), database: name };
};

const listBackups = async () => {
  const records = await BackupRecord.find({}).sort({ startedAt: -1 }).limit(120).lean();
  return records.map(present);
};

module.exports = {
  missingConfig,
  retentionDays,
  runBackup,
  cleanupExpired,
  restoreToCopy,
  removeCopy,
  listBackups,
  closeStaleRuns
};
