// GET /api/sales with a period: Sales Reports asks for one period instead of the whole history, and still
// receives old sales that carry an embedded replacement. Uses only a uniquely named disposable database on
// the local replica set (RUN_FUNCTIONAL_DB_TESTS=1).
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
const mongoose = require('mongoose');
const crypto = require('crypto');
const Sale = require('../models/Sale');
const { getAllSales } = require('../controllers/salesController');

(enabled ? describe : describe.skip)('sales list for a period with real MongoDB', () => {
  const dbName = `finstock_functional_test_${crypto.randomBytes(8).toString('hex')}`;
  const owner = new mongoose.Types.ObjectId();
  const DAY = 86400000;
  const line = { product: new mongoose.Types.ObjectId(), name: 'Tile', sku: 'T-1', price: 100, quantity: 1, total: 100 };
  const sale = (daysAgo, extra = {}) => ({ userId: owner, items: [line], subtotal: 100, total: 112, taxRate: 0.12, taxAmount: 12, amountTendered: 112,
    paymentMethod: 'Cash', status: 'Completed', createdAt: new Date(Date.now() - daysAgo * DAY), ...extra });
  const list = async (query) => {
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getAllSales({ query, user: { id: String(owner), _id: String(owner), effectiveUserId: String(owner), role: 'admin' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    return res.json.mock.calls[0][0].sales.map((entry) => entry.notes);
  };

  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000, autoIndex: false });
    await Sale.collection.insertMany([
      sale(2, { notes: 'recent' }),
      sale(40, { notes: 'before period' }),
      sale(400, { notes: 'old with replacement', status: 'Returned', replacementItems: [line], returnedAt: new Date(Date.now() - 3 * DAY) }),
      sale(500, { notes: 'old exchange', issuedReplacementItems: [line] })
    ]);
  }, 30000);
  afterAll(async () => {
    if (mongoose.connection.name === dbName && dbName.startsWith('finstock_functional_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }, 30000);

  test('without a period every sale is returned, as before', async () => {
    expect((await list({})).sort()).toEqual(['before period', 'old exchange', 'old with replacement', 'recent']);
  }, 30000);

  test('a period returns its sales only', async () => {
    expect(await list({ startDate: new Date(Date.now() - 10 * DAY).toISOString() })).toEqual(['recent']);
  }, 30000);

  test('with includeReplacementHistory, old sales with an embedded replacement come along', async () => {
    const notes = await list({ startDate: new Date(Date.now() - 10 * DAY).toISOString(), includeReplacementHistory: 'true' });
    expect(notes.sort()).toEqual(['old exchange', 'old with replacement', 'recent']);
  }, 30000);

  test('a period with an end date and a search still apply together', async () => {
    const notes = await list({ startDate: new Date(Date.now() - 60 * DAY).toISOString(), endDate: new Date(Date.now() - 20 * DAY).toISOString(), includeReplacementHistory: 'true', search: 'Tile' });
    expect(notes.sort()).toEqual(['before period', 'old exchange', 'old with replacement']);
  }, 30000);
});
