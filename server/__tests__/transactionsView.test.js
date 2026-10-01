const { ensureTransactionsView, pipeline } = require('../utils/transactionsView');
const { readFilter } = require('../controllers/transactionsController');
const mongoose = require('mongoose');
const owner = '64a000000000000000000001';
const actor = '64a000000000000000000002';
test('rejects an existing physical collection without dropping or replacing it', async () => {
  const db = { listCollections: () => ({ next: async () => ({ type: 'collection' }) }), command: jest.fn(), createCollection: jest.fn() };
  await expect(ensureTransactionsView(db)).rejects.toThrow('No data was changed');
  expect(db.command).not.toHaveBeenCalled(); expect(db.createCollection).not.toHaveBeenCalled();
});
test('repeated setup is idempotent', async () => {
  const db = { listCollections: () => ({ next: async () => ({ type: 'view', options: { viewOn: 'sales', pipeline } }) }), command: jest.fn() };
  await ensureTransactionsView(db); expect(db.command).not.toHaveBeenCalled();
});
test('staff access keeps own sales and hides unauthorized exchange details', () => {
  const filter = readFilter({ id: actor, effectiveUserId: owner, role: 'employee', permissions: { transactions: true } });
  expect(String(filter.userId)).toBe(owner);
  expect(filter.$or).toContainEqual({ kind: 'sale', processedByUserId: new mongoose.Types.ObjectId(actor) });
  expect(filter.$or).not.toContainEqual({ kind: 'exchange' });
});
test('owner can read all supported types in only their business', () => {
  const filter = readFilter({ id: owner, effectiveUserId: owner, role: 'admin' });
  expect(String(filter.userId)).toBe(owner);
  expect(filter.$or).toContainEqual({ kind: 'sale' }); expect(filter.$or).toContainEqual({ kind: 'exchange' });
});

const integration = process.env.TEST_TRANSACTIONS_MONGO_URI ? describe : describe.skip;
integration('live transactions view on isolated MongoDB database', () => {
  let connection, db;
  const id = () => new mongoose.Types.ObjectId();
  const tenant = id(), other = id(), saleId = id(), poId = id(), exchangeId = id(), settlementId = id();
  beforeAll(async () => {
    connection = await mongoose.createConnection(process.env.TEST_TRANSACTIONS_MONGO_URI, { dbName: `finstock_transactions_test_${Date.now()}`, serverSelectionTimeoutMS: 10000 }).asPromise();
    db = connection.db;
    const createdAt = new Date('2026-09-01T10:00:00Z');
    await db.collection('sales').insertMany([
      { _id: saleId, userId: tenant, createdAt, total: 123.45, status: 'Returned', items: [], customerName: 'Test' },
      { _id: id(), userId: other, createdAt, total: 1, items: [] }
    ]);
    await db.collection('purchaseorders').insertOne({ _id: poId, userId: tenant, createdAt, poNumber: 'PO-TEST', total: 200, amountPaid: 200, supplier: 'Supplier' });
    await db.collection('supplierpayments').insertOne({ _id: id(), userId: tenant, purchaseOrder: poId, createdAt, poNumber: 'PO-TEST', amount: 200 });
    await db.collection('replacements').insertMany([
      { _id: exchangeId, userId: tenant, sale: saleId, createdAt, completedAt: createdAt, status: 'Completed', settlement: settlementId, priceDifference: 99, items: [] },
      { _id: id(), userId: tenant, sale: saleId, createdAt, status: 'Pending', items: [] }
    ]);
    await db.collection('exchangesettlements').insertOne({ _id: settlementId, userId: tenant, direction: 'refund', amount: 25 });
    const { hiddenPoReferences } = require('../utils/historyVisibility');
    for (const poNumber of hiddenPoReferences) {
      const purchaseOrder = id();
      await db.collection('purchaseorders').insertOne({ _id: purchaseOrder, userId: tenant, createdAt, poNumber, total: 100, amountPaid: 100 });
      await db.collection('supplierpayments').insertOne({ _id: id(), userId: tenant, purchaseOrder, createdAt, poNumber, amount: 100 });
    }
    await ensureTransactionsView(db);
  }, 30000);
  afterAll(async () => {
    if (db && /^finstock_transactions_test_\d+$/.test(db.databaseName)) await db.dropDatabase();
    if (connection) await connection.close();
  });
  test('one compact row per eligible source, signed payments, and completed exchanges only', async () => {
    const rows = await db.collection('transactions').find({ userId: tenant }).toArray();
    expect(rows).toHaveLength(4); expect(new Set(rows.map(r => r._id)).size).toBe(4);
    expect(rows.find(r => r.kind === 'sale')).toMatchObject({ total: 123.45, status: 'Completed' });
    expect(rows.find(r => r.kind === 'supplier-payment')).toMatchObject({ total: -200, status: 'Paid' });
    expect(rows.find(r => r.kind === 'exchange').total).toBe(-25);
    expect(rows.every(r => !('clientRequestId' in r))).toBe(true);
  });
  test('source changes are visible immediately, with no backfill or extra writes', async () => {
    await db.collection('sales').updateOne({ _id: saleId }, { $set: { total: 321 } });
    expect((await db.collection('transactions').findOne({ sourceId: saleId })).total).toBe(321);
    await db.collection('replacements').updateOne({ _id: exchangeId }, { $set: { status: 'Cancelled' } });
    expect(await db.collection('transactions').countDocuments({ kind: 'exchange', userId: tenant })).toBe(0);
    await db.collection('purchaseorders').deleteOne({ _id: poId });
    expect(await db.collection('transactions').countDocuments({ kind: 'purchase-order', userId: tenant })).toBe(0);
    expect(await db.collection('transactions').countDocuments({ kind: 'supplier-payment', userId: tenant })).toBe(1);
  });
  test('rejects direct writes and repeat setup does not duplicate rows', async () => {
    await expect(db.collection('transactions').insertOne({ userId: tenant })).rejects.toThrow();
    const before = await db.collection('transactions').countDocuments();
    await ensureTransactionsView(db);
    expect(await db.collection('transactions').countDocuments()).toBe(before);
  });
});
