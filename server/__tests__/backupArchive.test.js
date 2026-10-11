const crypto = require('crypto');
const zlib = require('zlib');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const mongoose = require('mongoose');
const archive = require('../utils/backupArchive');

const { BSON } = mongoose.mongo;
const key = crypto.randomBytes(32);

const collect = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const encrypt = async (plain, withKey = key) => {
  const out = archive.createEncryptStream(withKey);
  const [data] = await Promise.all([collect(out), pipeline(Readable.from([plain]), out)]);
  return data;
};

// Feeds the file in small uneven pieces, the way a download arrives.
const decrypt = async (file, withKey = key, step = 7) => {
  const pieces = [];
  for (let at = 0; at < file.length; at += step) pieces.push(file.subarray(at, at + step));
  const out = archive.createDecryptStream(withKey);
  const [data] = await Promise.all([collect(out), pipeline(Readable.from(pieces), out)]);
  return data;
};

describe('backup encryption', () => {
  test('accepts a 32-byte key as hex or base64 and refuses anything else', () => {
    expect(archive.parseEncryptionKey(key.toString('hex'))).toEqual(key);
    expect(archive.parseEncryptionKey(key.toString('base64'))).toEqual(key);
    expect(archive.parseEncryptionKey('short')).toBeNull();
    expect(archive.parseEncryptionKey('')).toBeNull();
    expect(archive.parseEncryptionKey(undefined)).toBeNull();
  });

  test('round-trips data and never stores it readable', async () => {
    const plain = Buffer.from('customer: Juan Dela Cruz, total 12345.67 '.repeat(200));
    const file = await encrypt(plain);
    expect(file.includes(Buffer.from('Juan Dela Cruz'))).toBe(false);
    expect(await decrypt(file)).toEqual(plain);
    expect(await decrypt(file, key, 4096)).toEqual(plain);
  });

  test('refuses a different key, a changed file, a cut file and a foreign file', async () => {
    const file = await encrypt(Buffer.from('stock and cash records'));
    await expect(decrypt(file, crypto.randomBytes(32))).rejects.toThrow(/could not be decrypted/);
    const changed = Buffer.from(file);
    changed[changed.length - 20] ^= 1;
    await expect(decrypt(changed)).rejects.toThrow(/could not be decrypted/);
    await expect(decrypt(file.subarray(0, file.length - 5))).rejects.toThrow(/could not be decrypted/);
    await expect(decrypt(file.subarray(0, 10))).rejects.toThrow(/incomplete/);
    await expect(decrypt(Buffer.from('this is some other file, not a backup at all'))).rejects.toThrow(/not a FinStock backup/);
  });
});

describe('backup file frames', () => {
  const documents = [
    ['products', { _id: new BSON.ObjectId(), name: 'Tile 60x60', stock: new BSON.Int32(12), cost: new BSON.Double(40), createdAt: new Date('2026-01-02T03:04:05Z') }],
    ['products', { _id: new BSON.ObjectId(), name: 'Ñandú door', stock: new BSON.Int32(0), cost: new BSON.Double(1250.5) }],
    ['sales', { _id: new BSON.ObjectId(), items: [{ quantity: new BSON.Int32(2), price: new BSON.Double(65) }], total: new BSON.Double(130) }]
  ];
  const build = () => Buffer.concat([
    archive.manifestFrame({ version: 1, database: 'finstock', collections: [{ name: 'products', indexes: [] }, { name: 'sales', indexes: [] }] }),
    ...documents.map(([name, doc]) => archive.documentFrame(name, BSON.serialize(doc))),
    archive.trailerFrame({ counts: { products: 2, sales: 1 } })
  ]);

  test('survives compression, encryption and arbitrary chunking with exact number types', async () => {
    const file = await encrypt(zlib.gzipSync(build()));
    const plain = zlib.gunzipSync(await decrypt(file, key, 13));
    const reader = archive.createFrameReader();
    const frames = [];
    for (let at = 0; at < plain.length; at += 11) frames.push(...reader.push(plain.subarray(at, at + 11)));
    reader.finish();

    expect(frames[0]).toMatchObject({ type: archive.FRAME_MANIFEST, value: { database: 'finstock' } });
    expect(frames[frames.length - 1]).toMatchObject({ type: archive.FRAME_TRAILER, value: { counts: { products: 2, sales: 1 } } });
    const restored = frames.filter((frame) => frame.type === archive.FRAME_DOCUMENT);
    expect(restored.map((frame) => frame.collection)).toEqual(['products', 'products', 'sales']);
    restored.forEach((frame, index) => {
      // Re-serializing the restored document gives the same bytes that were backed up.
      const again = BSON.serialize(BSON.deserialize(frame.bson, { promoteValues: false }));
      expect(again.equals(BSON.serialize(documents[index][1]))).toBe(true);
    });
  });

  test('reports a damaged or cut frame stream', () => {
    const reader = archive.createFrameReader();
    expect(() => reader.push(Buffer.from([9, 1, 2, 3]))).toThrow(/damaged/);
    const cut = archive.createFrameReader();
    const bytes = build();
    cut.push(bytes.subarray(0, bytes.length - 3));
    expect(() => cut.finish()).toThrow(/incomplete/);
  });
});

describe('backup retention', () => {
  const now = new Date('2026-10-11T00:00:00Z');
  const daysAgo = (days) => new Date(now.getTime() - days * 86400000);
  const record = (id, status, days) => ({ _id: id, status, completedAt: daysAgo(days) });

  test('expires completed backups older than the retention period only', () => {
    const records = [record('a', 'Completed', 1), record('b', 'Completed', 29), record('c', 'Completed', 31), record('d', 'Failed', 90), record('e', 'Expired', 60)];
    expect(archive.selectExpired(records, now, 30).map((item) => item._id)).toEqual(['c']);
  });

  test('always keeps the newest completed backup, however old it is', () => {
    const records = [record('old', 'Completed', 45), record('older', 'Completed', 80)];
    expect(archive.selectExpired(records, now, 30).map((item) => item._id)).toEqual(['older']);
    expect(archive.selectExpired([record('only', 'Completed', 400)], now, 30)).toEqual([]);
  });
});
