const crypto = require('crypto');
const { Transform } = require('stream');

// Backup file layout, before compression and encryption: a sequence of frames.
//   type 0  manifest  [0][uint32 length][JSON]  database name, creation time, collections and their indexes
//   type 1  document  [1][uint16 name length][collection name][raw BSON document]
//   type 2  trailer   [2][uint32 length][JSON]  document count per collection, used to verify a restore
// The frames are gzipped, then encrypted with AES-256-GCM:
//   [magic "FSBK1\n"][12-byte IV][ciphertext][16-byte authentication tag]
const MAGIC = Buffer.from('FSBK1\n', 'latin1');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER_LENGTH = MAGIC.length + IV_LENGTH;
const FRAME_MANIFEST = 0;
const FRAME_DOCUMENT = 1;
const FRAME_TRAILER = 2;
const MAX_JSON_FRAME = 16 * 1024 * 1024;
const MAX_DOCUMENT = 17 * 1024 * 1024;

// The key is 32 random bytes, given as 64 hex characters or as base64.
const parseEncryptionKey = (value) => {
  const text = String(value || '').trim();
  if (/^[0-9a-f]{64}$/i.test(text)) return Buffer.from(text, 'hex');
  if (/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) {
    const key = Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (key.length === 32) return key;
  }
  return null;
};

const jsonFrame = (type, value) => {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  const head = Buffer.alloc(5);
  head.writeUInt8(type, 0);
  head.writeUInt32LE(body.length, 1);
  return Buffer.concat([head, body]);
};

const manifestFrame = (manifest) => jsonFrame(FRAME_MANIFEST, manifest);
const trailerFrame = (trailer) => jsonFrame(FRAME_TRAILER, trailer);

const documentFrame = (collection, bson) => {
  const name = Buffer.from(collection, 'utf8');
  const head = Buffer.alloc(3);
  head.writeUInt8(FRAME_DOCUMENT, 0);
  head.writeUInt16LE(name.length, 1);
  return Buffer.concat([head, name, bson]);
};

// Reads frames out of a byte stream that arrives in arbitrary chunks.
// push(chunk) returns the complete frames found so far; finish() fails if bytes are left over.
const createFrameReader = () => {
  let pending = Buffer.alloc(0);
  const next = () => {
    if (pending.length < 1) return null;
    const type = pending.readUInt8(0);
    if (type === FRAME_MANIFEST || type === FRAME_TRAILER) {
      if (pending.length < 5) return null;
      const length = pending.readUInt32LE(1);
      if (length > MAX_JSON_FRAME) throw new Error('Backup file is damaged');
      if (pending.length < 5 + length) return null;
      const value = JSON.parse(pending.subarray(5, 5 + length).toString('utf8'));
      pending = pending.subarray(5 + length);
      return { type, value };
    }
    if (type === FRAME_DOCUMENT) {
      if (pending.length < 3) return null;
      const nameLength = pending.readUInt16LE(1);
      if (pending.length < 3 + nameLength + 4) return null;
      const size = pending.readInt32LE(3 + nameLength);
      if (size < 5 || size > MAX_DOCUMENT) throw new Error('Backup file is damaged');
      const end = 3 + nameLength + size;
      if (pending.length < end) return null;
      const frame = {
        type,
        collection: pending.subarray(3, 3 + nameLength).toString('utf8'),
        // Copied so the frame does not keep the whole chunk alive.
        bson: Buffer.from(pending.subarray(3 + nameLength, end))
      };
      pending = pending.subarray(end);
      return frame;
    }
    throw new Error('Backup file is damaged');
  };
  return {
    push(chunk) {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      const frames = [];
      for (let frame = next(); frame; frame = next()) frames.push(frame);
      return frames;
    },
    finish() {
      if (pending.length) throw new Error('Backup file is incomplete');
    }
  };
};

const createEncryptStream = (key) => {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let started = false;
  return new Transform({
    transform(chunk, encoding, callback) {
      if (!started) { started = true; this.push(Buffer.concat([MAGIC, iv])); }
      callback(null, cipher.update(chunk));
    },
    flush(callback) {
      try {
        if (!started) this.push(Buffer.concat([MAGIC, iv]));
        this.push(cipher.final());
        this.push(cipher.getAuthTag());
        callback();
      } catch (error) { callback(error); }
    }
  });
};

// Plain bytes are released before the tag at the end of the file is checked, so a caller
// must treat everything it received as untrusted until the stream ends without an error.
const createDecryptStream = (key) => {
  let header = Buffer.alloc(0);
  let decipher = null;
  let tail = Buffer.alloc(0);
  return new Transform({
    transform(chunk, encoding, callback) {
      try {
        let data = chunk;
        if (!decipher) {
          header = Buffer.concat([header, data]);
          if (header.length < HEADER_LENGTH) return callback();
          if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('This file is not a FinStock backup');
          decipher = crypto.createDecipheriv('aes-256-gcm', key, header.subarray(MAGIC.length, HEADER_LENGTH));
          data = header.subarray(HEADER_LENGTH);
          header = null;
        }
        // The last 16 bytes are the tag, so that many bytes are always held back.
        const joined = tail.length ? Buffer.concat([tail, data]) : data;
        if (joined.length <= TAG_LENGTH) { tail = joined; return callback(); }
        tail = Buffer.from(joined.subarray(joined.length - TAG_LENGTH));
        return callback(null, decipher.update(joined.subarray(0, joined.length - TAG_LENGTH)));
      } catch (error) { return callback(error); }
    },
    flush(callback) {
      try {
        if (!decipher || tail.length !== TAG_LENGTH) throw new Error('Backup file is incomplete');
        decipher.setAuthTag(tail);
        this.push(decipher.final());
        callback();
      } catch (error) {
        callback(/incomplete|not a FinStock/.test(error.message) ? error
          : new Error('The backup could not be decrypted. The encryption key is different or the file was changed.'));
      }
    }
  });
};

// Completed backups past the retention period, never including the newest completed one:
// an old backup is better than none if the daily job has been failing.
const selectExpired = (records, now, retentionDays) => {
  const completed = records
    .filter((record) => record.status === 'Completed' && record.completedAt)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const cutoff = new Date(now).getTime() - retentionDays * 24 * 60 * 60 * 1000;
  return completed.slice(1).filter((record) => new Date(record.completedAt).getTime() < cutoff);
};

module.exports = {
  FRAME_MANIFEST,
  FRAME_DOCUMENT,
  FRAME_TRAILER,
  parseEncryptionKey,
  manifestFrame,
  documentFrame,
  trailerFrame,
  createFrameReader,
  createEncryptStream,
  createDecryptStream,
  selectExpired
};
