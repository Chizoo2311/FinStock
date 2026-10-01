jest.mock('../middleware/auth', () => ({
  authenticateToken: (req, res, next) => req.headers['x-test-role'] ? (req.user = { id: '64a000000000000000000002', effectiveUserId: '64a000000000000000000001', role: req.headers['x-test-role'], permissions: { transactions: req.headers['x-test-allowed'] === 'yes' } }, next()) : res.sendStatus(401),
  requireAnyPermission: () => (req, res, next) => req.user.role === 'admin' || req.user.permissions.transactions ? next() : res.sendStatus(403)
}));
jest.mock('../models/Sale', () => ({ find: jest.fn() }));
jest.mock('../models/Replacement', () => ({ find: jest.fn() }));
jest.mock('../controllers/replacementController', () => ({ presentTransactionReplacement: jest.fn(async row => row) }));
jest.mock('../utils/salePresentation', () => ({ enrichSalesWithRecordedCashiers: jest.fn(async rows => rows) }));
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('express')();
app.use('/api/transactions', require('../routes/transactions'));
app.use((err, req, res, next) => res.status(503).json({ message: 'Unable to load transactions. Retry.' }));
const Sale = require('../models/Sale');
const Replacement = require('../models/Replacement');
let find, previousDb;
beforeAll(() => { previousDb = mongoose.connection.db; });
afterAll(() => { mongoose.connection.db = previousDb; });
beforeEach(() => {
  find = jest.fn(() => ({ toArray: async () => [] }));
  mongoose.connection.db = { collection: () => ({ aggregate: find }) };
  Sale.find.mockReturnValue({ lean: async () => [] });
  Replacement.find.mockReturnValue({ lean: async () => [] });
});
test('anonymous and unauthorized requests cannot query the view', async () => {
  expect((await request(app).get('/api/transactions')).status).toBe(401);
  expect((await request(app).get('/api/transactions').set('x-test-role', 'employee')).status).toBe(403);
  expect(find).not.toHaveBeenCalled();
});
test('empty history is an explicit successful response with tenant filtering', async () => {
  const res = await request(app).get('/api/transactions').set('x-test-role', 'admin');
  expect(res.status).toBe(200); expect(res.body).toEqual({ transactions: [], count: 0 });
  expect(String(find.mock.calls[0][0][0].$match.userId)).toBe('64a000000000000000000001');
  expect(res.headers['cache-control']).toBe('no-store');
});
test('read failure is not reported as empty success; retry recovers', async () => {
  find.mockImplementationOnce(() => ({ toArray: async () => { throw new Error('database unavailable'); } }));
  expect((await request(app).get('/api/transactions').set('x-test-role', 'admin')).status).toBe(503);
  expect((await request(app).get('/api/transactions').set('x-test-role', 'admin')).status).toBe(200);
});
test('source deleted between reads returns a recoverable conflict', async () => {
  find.mockReturnValue({ toArray: async () => [{ _id: 'sale:abc', sourceId: 'abc', kind: 'sale' }] });
  const res = await request(app).get('/api/transactions').set('x-test-role', 'admin');
  expect(res.status).toBe(409); expect(res.body.message).toContain('Refresh');
});
test('source detail is retained for sale receipts without creating a second row', async () => {
  const source = { _id: 'abc', total: 100, items: [{ quantity: 2, price: 50 }] };
  Sale.find.mockReturnValue({ lean: async () => [source] });
  find.mockReturnValue({ toArray: async () => [{ _id: 'sale:abc', sourceId: 'abc', kind: 'sale', total: 100 }] });
  const res = await request(app).get('/api/transactions').set('x-test-role', 'admin');
  expect(res.body.transactions).toHaveLength(1); expect(res.body.transactions[0].source.items).toEqual(source.items);
});

test('history does not depend on view setup privileges or an existing transactions collection', async () => {
  mongoose.connection.db.listCollections = jest.fn(() => { throw new Error('not authorized'); });
  mongoose.connection.db.command = jest.fn(() => { throw new Error('not authorized'); });
  const res = await request(app).get('/api/transactions').set('x-test-role', 'admin');
  expect(res.status).toBe(200);
  expect(mongoose.connection.db.listCollections).not.toHaveBeenCalled();
  expect(mongoose.connection.db.command).not.toHaveBeenCalled();
  const stages = find.mock.calls[0][0];
  for (const stage of stages.filter(stage => stage.$unionWith)) {
    expect(String(stage.$unionWith.pipeline[0].$match.userId)).toBe('64a000000000000000000001');
  }
});
