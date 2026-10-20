// Transaction picker for item replacements: a sale with nothing left to replace is listed but cannot be
// selected. Uses only a uniquely named disposable database on the local replica set (RUN_FUNCTIONAL_DB_TESTS=1).
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
const mongoose = require('mongoose');
const crypto = require('crypto');
const Sale = require('../models/Sale');
const Replacement = require('../models/Replacement');
const { findTransactions } = require('../controllers/replacementController');

(enabled ? describe : describe.skip)('replacement transaction picker availability', () => {
  const dbName = `finstock_functional_test_${crypto.randomBytes(8).toString('hex')}`;
  const owner = new mongoose.Types.ObjectId();
  const line = { product: new mongoose.Types.ObjectId(), name: 'Tile', sku: 'T-1', price: 100, quantity: 2, total: 200 };
  const sale = (notes) => ({ _id: new mongoose.Types.ObjectId(), userId: owner, items: [line], subtotal: 200, total: 224, taxRate: 0.12, taxAmount: 24,
    amountTendered: 224, paymentMethod: 'Cash', status: 'Completed', createdAt: new Date(Date.now() - 86400000), notes });
  const request = (saleId, status, quantity) => ({ userId: owner, sale: saleId, status, createdAt: new Date(),
    items: [{ ...line, quantity, total: 100 * quantity, originalLineIndex: 0, reason: 'Damaged Item', resolution: 'same' }] });
  const sales = { full: sale('full'), open: sale('open'), partial: sale('partial'), none: sale('none') };

  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000, autoIndex: false });
    await Sale.collection.insertMany(Object.values(sales));
    await Replacement.collection.insertMany([
      request(sales.full._id, 'Completed', 2),
      request(sales.open._id, 'Completed', 1), request(sales.open._id, 'Pending', 1),
      request(sales.partial._id, 'Completed', 1),
      request(sales.none._id, 'Rejected', 2)
    ]);
  }, 30000);
  afterAll(async () => {
    if (mongoose.connection.name === dbName && dbName.startsWith('finstock_functional_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }, 30000);

  test('fully replaced and fully requested sales cannot be selected; others keep their usual eligibility', async () => {
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await findTransactions({ query: {}, user: { id: String(owner), effectiveUserId: String(owner), role: 'admin' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const rows = Object.fromEntries(res.json.mock.calls[0][0].sales.map((row) => [row.notes, row]));
    expect(rows.full.replacementAvailability).toEqual({ remaining: 0, state: 'fully-replaced' });
    expect(rows.full.policy.eligible).toBe(false);
    expect(rows.open.replacementAvailability).toEqual({ remaining: 0, state: 'request-open' });
    expect(rows.open.policy.eligible).toBe(false);
    expect(rows.partial.replacementAvailability).toEqual({ remaining: 1, state: 'available' });
    expect(rows.none.replacementAvailability).toEqual({ remaining: 2, state: 'available' });
    expect(rows.partial.policy.eligible).toBe(rows.none.policy.eligible);
  }, 30000);
});
