const zlib = require('zlib');
const { pipeline: pipelineStreams } = require('stream');
const archive = require('./backupArchive');

const VIEWS_NOTE = 'Database views (such as the combined transactions view) are not part of a backup; FinStock recreates them when it starts on a database.';

const indexOptions = (index) => {
  const { v, key, ns, background, ...options } = index;
  return options;
};

// Writes an encrypted backup stream into `target` (a driver Db). It does not decide where the data goes and
// does not clean up: the caller chooses the database and drops it if this throws. `onWrite` is called before
// the first write, so the caller knows whether there is anything to drop.
// Used by Restore to a copy in the app and by scripts/restore-backup.js when the app itself is unavailable.
const writeBackupInto = async ({ source, key, target, BSON, onWrite = () => {} }) => {
  const reader = archive.createFrameReader();
  const inserted = {};
  const batches = new Map();
  let manifest = null;
  let trailer = null;
  const flush = async (name) => {
    const documents = batches.get(name);
    if (!documents?.length) return;
    batches.set(name, []);
    onWrite();
    await target.collection(name).insertMany(documents, { ordered: true });
    inserted[name] = (inserted[name] || 0) + documents.length;
  };
  // The callback form destroys every stage when one fails, so a wrong key or a broken download ends the loop below.
  const frames = pipelineStreams(source, archive.createDecryptStream(key), zlib.createGunzip(), () => {});
  const chunks = async function* chunks() {
    try { yield* frames; }
    catch (error) {
      // With a wrong key the decrypted bytes are noise, and the decompressor usually objects before the
      // end of the file is reached and the key check itself can report it.
      if (String(error.code || '').startsWith('Z_')) throw new Error('The backup could not be decrypted. The encryption key is different or the file was changed.');
      throw error;
    }
  };
  for await (const chunk of chunks()) {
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
    onWrite();
    // Empty collections are created too, so the result has the same shape as the original.
    if (!inserted[name]) await target.createCollection(name).catch(() => {});
    for (const index of indexes || []) {
      if (index.name === '_id_') continue;
      try { await target.collection(name).createIndex(index.key, indexOptions(index)); }
      catch (error) { warnings.push(`Index ${index.name} on ${name} was not recreated.`); }
    }
  }
  warnings.push(VIEWS_NOTE);

  return {
    documents: Object.values(inserted).reduce((sum, count) => sum + count, 0),
    collections: inserted, warnings,
    source: { database: manifest.database, createdAt: manifest.createdAt }
  };
};

module.exports = { writeBackupInto };
