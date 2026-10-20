// The cash adjustment retry guard covers only adjustments with a request id. Uses only a uniquely named
// disposable database on the local replica set (RUN_FUNCTIONAL_DB_TESTS=1).
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
const mongoose = require('mongoose');
const crypto = require('crypto');
const CashAdjustment = require('../models/CashAdjustment');
const { migrateCashAdjustmentIndex, NEW_INDEX, OLD_INDEX } = require('../scripts/migrate-cash-adjustment-index');

(enabled ? describe : describe.skip)('cash adjustment request id index with real MongoDB', () => {
  const dbName = `finstock_functional_test_${crypto.randomBytes(8).toString('hex')}`;
  const owner = new mongoose.Types.ObjectId();
  const silent = () => {};
  const adjustment = (extra = {}) => ({ userId: owner, type: 'add', amount: 100, reason: 'Change fund', ...extra });
  const names = async () => (await mongoose.connection.db.collection('cashadjustments').indexes()).map((index) => index.name);

  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000, autoIndex: false });
  }, 30000);
  afterAll(async () => {
    if (mongoose.connection.name === dbName && dbName.startsWith('finstock_functional_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }, 30000);

  test('migration: an old database with adjustments without a request id moves to the new index', async () => {
    const collection = mongoose.connection.db.collection('cashadjustments');
    // The old layout, as on a database whose sparse index was built before any adjustment lacked an id.
    await collection.insertOne(adjustment({ clientRequestId: 'request-0001' }));
    await collection.createIndex({ userId: 1, clientRequestId: 1 }, { unique: true, sparse: true });
    await collection.insertOne(adjustment());
    await expect(collection.insertOne(adjustment())).rejects.toMatchObject({ code: 11000 });

    const check = await migrateCashAdjustmentIndex(mongoose.connection.db, { apply: false, log: silent });
    expect(check).toEqual(expect.objectContaining({ ok: true, changed: false }));
    expect(await names()).toContain(OLD_INDEX);

    const applied = await migrateCashAdjustmentIndex(mongoose.connection.db, { apply: true, log: silent });
    expect(applied).toEqual(expect.objectContaining({ ok: true, changed: true }));
    expect(await names()).toEqual(expect.arrayContaining([NEW_INDEX]));
    expect(await names()).not.toContain(OLD_INDEX);
    expect(await migrateCashAdjustmentIndex(mongoose.connection.db, { apply: true, log: silent })).toEqual(expect.objectContaining({ changed: false }));
  }, 30000);

  test('with the new index a request id is recorded once, and adjustments without one are accepted', async () => {
    await expect(CashAdjustment.create(adjustment())).resolves.toBeTruthy();
    await expect(CashAdjustment.create(adjustment())).resolves.toBeTruthy();
    await expect(CashAdjustment.create(adjustment({ clientRequestId: 'request-0001' }))).rejects.toMatchObject({ code: 11000 });
    await expect(CashAdjustment.create(adjustment({ clientRequestId: 'request-0002' }))).resolves.toBeTruthy();
  }, 30000);

  test('migration refuses while one request id is recorded twice', async () => {
    const collection = mongoose.connection.db.collection('cashadjustments');
    await collection.dropIndex(NEW_INDEX);
    await collection.insertOne(adjustment({ clientRequestId: 'request-0002' }));
    const blocked = await migrateCashAdjustmentIndex(mongoose.connection.db, { apply: true, log: silent });
    expect(blocked).toEqual(expect.objectContaining({ ok: false, changed: false }));
    expect(blocked.duplicates[0]._id.clientRequestId).toBe('request-0002');
    expect(await names()).not.toContain(NEW_INDEX);
  }, 30000);
});
