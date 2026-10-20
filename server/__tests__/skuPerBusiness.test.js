// SKUs are unique inside one business, not across businesses, and a reused sale request id with a
// different cart returns the recorded sale with a warning. The database part uses only a uniquely
// named disposable database on the local replica set (RUN_FUNCTIONAL_DB_TESTS=1).
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
const mongoose = require('mongoose');
const crypto = require('crypto');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const { completeSale, _test: { sameCart } } = require('../controllers/salesController');
const { migrateSkuIndex, NEW_INDEX } = require('../scripts/migrate-sku-per-business');

const productA = '507f1f77bcf86cd799439021';
const productB = '507f1f77bcf86cd799439022';

describe('sale retry with the same request id', () => {
  const recorded = { _id: '507f1f77bcf86cd799439012', clientRequestId: 'sale-request-12345678',
    items: [{ product: productA, quantity: 2 }, { product: productB, quantity: 1 }] };
  const respond = async (items) => {
    const findSale = jest.spyOn(Sale, 'findOne').mockResolvedValue(recorded);
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    try {
      await completeSale({ body: { clientRequestId: recorded.clientRequestId, items }, user: { effectiveUserId: '507f1f77bcf86cd799439011' } }, response, jest.fn());
    } finally {
      findSale.mockRestore();
    }
    return response.json.mock.calls[0][0];
  };

  test('the same cart, in any line order or split into lines, is a plain retry', async () => {
    expect(sameCart(recorded, [{ productId: productB, quantity: 1 }, { productId: productA, quantity: 1 }, { productId: productA, quantity: 1 }])).toBe(true);
    const body = await respond([{ productId: productA, quantity: 2 }, { productId: productB, quantity: 1 }]);
    expect(body).toEqual(expect.objectContaining({ duplicate: true, message: 'This sale was already completed', sale: recorded }));
    expect(body.cartMismatch).toBeUndefined();
  });

  test('a different cart gets the recorded sale back with a warning that the changes were not charged', async () => {
    expect(sameCart(recorded, [{ productId: productA, quantity: 3 }, { productId: productB, quantity: 1 }])).toBe(false);
    expect(sameCart(recorded, [{ productId: productA, quantity: 2 }])).toBe(false);
    const body = await respond([{ productId: productA, quantity: 5 }]);
    expect(body).toEqual(expect.objectContaining({ duplicate: true, cartMismatch: true, sale: recorded }));
    expect(body.message).toMatch(/different items.*not charged/);
  });
});

(enabled ? describe : describe.skip)('SKU uniqueness per business with real MongoDB', () => {
  const dbName = `finstock_functional_test_${crypto.randomBytes(8).toString('hex')}`;
  const ownerA = new mongoose.Types.ObjectId();
  const ownerB = new mongoose.Types.ObjectId();
  const product = (userId, sku, extra = {}) => ({ userId, productId: new mongoose.Types.ObjectId().toString(), name: `Tile ${sku}`, sku, category: 'Tiles', cost: 10, price: 20, stock: 0, ...extra });
  const silent = () => {};

  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000, autoIndex: false });
  }, 30000);
  afterAll(async () => {
    if (mongoose.connection.name === dbName && dbName.startsWith('finstock_functional_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }, 30000);

  test('migration: reports duplicates inside a business and changes nothing until they are fixed', async () => {
    const products = mongoose.connection.db.collection('products');
    // The old layout: SKU unique across the whole system (Mongoose may already have added the new index on connect).
    await Product.init();
    await products.dropIndex(NEW_INDEX).catch(() => null);
    await products.dropIndex('sku_1_userId_1').catch(() => null);
    await products.createIndex({ sku: 1 }, { unique: true, name: 'sku_1' });
    await products.createIndex({ sku: 1, userId: 1 }, { name: 'sku_1_userId_1' });
    await products.insertMany([product(ownerA, 'DUP-1'), product(ownerA, 'OTHER')]);
    await products.dropIndex('sku_1');
    await products.insertOne(product(ownerA, 'dup-1', { archived: true }));

    const blocked = await migrateSkuIndex(mongoose.connection.db, { apply: true, log: silent });
    expect(blocked).toEqual(expect.objectContaining({ ok: false, changed: false }));
    expect(blocked.duplicates).toHaveLength(1);
    expect(blocked.duplicates[0]._id.sku).toBe('DUP-1');
    expect((await products.indexes()).map((index) => index.name)).not.toContain(NEW_INDEX);

    await products.deleteOne({ sku: 'dup-1' });
    await products.createIndex({ sku: 1 }, { unique: true, name: 'sku_1' });
    const check = await migrateSkuIndex(mongoose.connection.db, { apply: false, log: silent });
    expect(check).toEqual(expect.objectContaining({ ok: true, changed: false }));
    expect((await products.indexes()).map((index) => index.name)).toContain('sku_1');

    const applied = await migrateSkuIndex(mongoose.connection.db, { apply: true, log: silent });
    expect(applied).toEqual(expect.objectContaining({ ok: true, changed: true }));
    const names = (await products.indexes()).map((index) => index.name);
    expect(names).toContain(NEW_INDEX);
    expect(names).not.toContain('sku_1');
    expect(names).not.toContain('sku_1_userId_1');
    expect(await products.countDocuments()).toBe(2);
    expect(await migrateSkuIndex(mongoose.connection.db, { apply: true, log: silent })).toEqual(expect.objectContaining({ ok: true, changed: false }));
  }, 30000);

  test('two businesses can use the same SKU; one business cannot use it twice', async () => {
    await Product.init();
    await expect(Product.create(product(ownerB, 'DUP-1'))).resolves.toBeTruthy();
    await expect(Product.create(product(ownerA, 'dup-1'))).rejects.toMatchObject({ code: 11000, keyPattern: { userId: 1, sku: 1 } });
  }, 30000);
});
