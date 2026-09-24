jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null) }));
jest.mock('../controllers/productController', () => ({ ...jest.requireActual('../controllers/productController'), getAllProducts: (req, res) => res.json({ products: [] }) }));
jest.mock('../controllers/cashController', () => ({ ...jest.requireActual('../controllers/cashController'), getCashSummary: (req, res) => res.json({ total: 0 }) }));
jest.mock('../controllers/replacementController', () => ({ ...jest.requireActual('../controllers/replacementController'), list: (req, res) => res.json({ replacements: [], total: 0 }) }));
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const ownerId = '507f1f77bcf86cd799439011';
const staffId = '507f1f77bcf86cd799439012';
const Sale = require('../models/Sale');
const previousSecret = process.env.JWT_SECRET;
const previousEnv = process.env.NODE_ENV;
let app;
beforeAll(() => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'functional-route-test-secret';
  app = express(); app.use(express.json());
  app.use('/products', require('../routes/products'));
  app.use('/cash', require('../routes/cash'));
  app.use('/sales', require('../routes/sales'));
  app.use('/procurement', require('../routes/procurement'));
});
afterAll(() => {
  if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret;
  if (previousEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousEnv;
});
const token = (permissions) => jwt.sign({ id: staffId, ownerId, role: 'employee', permissions }, process.env.JWT_SECRET);
test.each(['salesReports', 'inventoryStatus', 'stockManagement'])('%s reads products but cannot edit them', async (key) => {
  const auth = token({ [key]: true });
  expect((await request(app).get('/products').auth(auth, { type: 'bearer' })).status).toBe(200);
  expect((await request(app).put(`/products/${ownerId}`).auth(auth, { type: 'bearer' }).send({ name: 'Changed' })).status).toBe(403);
});
test('report-only access loads cash and replacement dependencies without mutation access', async () => {
  const auth = token({ salesReports: true });
  expect((await request(app).get('/cash/summary').auth(auth, { type: 'bearer' })).status).toBe(200);
  expect((await request(app).get('/sales/replacements').auth(auth, { type: 'bearer' })).status).toBe(200);
  expect((await request(app).post(`/sales/replacements/${ownerId}/approve`).auth(auth, { type: 'bearer' }).send({})).status).toBe(403);
});

test('inventory-only access reads scoped replacement history without full sales or write access', async () => {
  const lean = jest.fn().mockResolvedValue([]);
  const sort = jest.fn().mockReturnValue({ lean });
  const select = jest.fn().mockReturnValue({ sort });
  const find = jest.spyOn(Sale, 'find').mockReturnValue({ select });
  try {
    const auth = token({ inventoryStatus: true });
    const result = await request(app).get('/sales/inventory-replacement-history').auth(auth, { type: 'bearer' });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ sales: [] });
    expect(find).toHaveBeenCalledWith({ userId: ownerId, 'replacementItems.0': { $exists: true } });
    expect(select).toHaveBeenCalledWith('_id createdAt replacementItems issuedReplacementItems customerName returnReason');
    expect((await request(app).get('/sales').auth(auth, { type: 'bearer' })).status).toBe(403);
    expect((await request(app).post('/sales/complete').auth(auth, { type: 'bearer' }).send({})).status).toBe(403);
    expect((await request(app).get('/sales/inventory-replacement-history').auth(token({}), { type: 'bearer' })).status).toBe(403);
  } finally { find.mockRestore(); }
});
test('supplier cash payment requires both procurement and cash permissions', async () => {
  for (const permissions of [{ supplyProcurement: true }, { paymentsCash: true }]) {
    expect((await request(app).post(`/procurement/purchase-orders/${ownerId}/payments`).auth(token(permissions), { type: 'bearer' }).send({ amount: 10, clientRequestId: 'payment-001' })).status).toBe(403);
  }
});
test('PO financial updates are rejected by the route before controller execution', async () => {
  expect((await request(app).patch(`/procurement/purchase-orders/${ownerId}`).auth(token({ supplyProcurement: true }), { type: 'bearer' }).send({ total: 1 })).status).toBe(400);
});
test('legacy return endpoint responds with permanent retirement status', async () => {
  expect((await request(app).post(`/sales/${ownerId}/return-request`).auth(token({ returnsRefunds: true }), { type: 'bearer' }).send({})).status).toBe(410);
});
