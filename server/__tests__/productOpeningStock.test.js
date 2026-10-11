jest.mock('../models/Product');
jest.mock('../models/ProductCategory');
jest.mock('../models/Supplier');
jest.mock('../models/StockMovement');
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null), logAudit: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
jest.mock('../utils/notifications', () => ({ notifyInventoryStateChange: jest.fn().mockResolvedValue(null) }));

const mongoose = require('mongoose');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { logAudit } = require('../utils/auditLog');
const { createProduct } = require('../controllers/productController');

const ownerId = '507f1f77bcf86cd799439011';
const session = { withTransaction: jest.fn(async (work) => work()), endSession: jest.fn() };
const response = () => {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  return res;
};
const request = (body) => ({ body, user: { effectiveUserId: ownerId, email: 'owner@example.com', fullName: 'Store Owner' } });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  Product.findOne.mockResolvedValue(null);
  Product.mockImplementation((doc) => {
    const product = { ...doc, _id: '507f1f77bcf86cd799439021', $session: jest.fn(), toObject: () => ({ ...doc }) };
    product.save = jest.fn().mockResolvedValue(product);
    return product;
  });
});

test('records opening stock as a Stock In movement in the same transaction as the product', async () => {
  const res = response();
  await createProduct(request({ name: 'Floor Drain', sku: 'fd-1', cost: 40, price: 65, stock: 12, suppliers: ['Alpha Trading'] }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(201);
  expect(session.withTransaction).toHaveBeenCalledTimes(1);
  const [[movement], options] = StockMovement.create.mock.calls[0];
  expect(movement).toMatchObject({ type: 'Stock In', quantity: 12, reason: 'Opening stock', currentStock: 12, userId: ownerId, performedByName: 'Store Owner' });
  expect(options.session).toBe(session);
  expect(logAudit.mock.calls[0][0].session).toBe(session);
  expect(session.endSession).toHaveBeenCalled();
});

test('adds no movement when the product starts with no stock', async () => {
  const res = response();
  await createProduct(request({ name: 'Floor Drain', sku: 'fd-2', cost: 40, price: 65, stock: 0, suppliers: ['Alpha Trading'] }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(201);
  expect(StockMovement.create).not.toHaveBeenCalled();
});

test('reports that nothing was added when transactions are unavailable', async () => {
  session.withTransaction.mockRejectedValueOnce(new Error('Transaction numbers are only allowed on a replica set member or mongos'));
  const res = response();
  await createProduct(request({ name: 'Floor Drain', sku: 'fd-3', cost: 40, price: 65, stock: 5, suppliers: ['Alpha Trading'] }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(503);
  expect(res.json.mock.calls[0][0].message).toMatch(/The product was not added/);
});

test('refuses a selling price below cost before anything is saved', async () => {
  const res = response();
  await createProduct(request({ name: 'Floor Drain', sku: 'fd-4', cost: 100, price: 80, stock: 5, suppliers: ['Alpha Trading'] }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].message).toMatch(/cannot be lower than cost/);
  expect(session.withTransaction).not.toHaveBeenCalled();
});

test('refuses a product without a supplier', async () => {
  const res = response();
  await createProduct(request({ name: 'Floor Drain', sku: 'fd-5', cost: 40, price: 65, stock: 5 }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].message).toMatch(/at least one supplier/);
  expect(session.withTransaction).not.toHaveBeenCalled();
});
