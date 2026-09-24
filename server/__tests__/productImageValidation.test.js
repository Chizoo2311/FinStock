jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null) }));
jest.mock('../controllers/productController', () => ({
  ...jest.requireActual('../controllers/productController'),
  createProduct: jest.fn((req, res) => res.status(201).json({ product: req.body })),
  updateProduct: jest.fn((req, res) => res.json({ product: req.body }))
}));
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const controller = require('../controllers/productController');
const app = express();
app.use(express.json({ limit: '15mb' }));
app.use('/products', require('../routes/products'));
const previousSecret = process.env.JWT_SECRET;
beforeAll(() => { process.env.JWT_SECRET = 'product-image-test-secret'; });
afterAll(() => {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});
beforeEach(() => jest.clearAllMocks());
const token = () => jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'employee', permissions: { productCatalog: true } }, process.env.JWT_SECRET);
const image = (size) => `data:image/png;base64,${Buffer.alloc(size).toString('base64')}`;
const payload = { name: 'QA Tile', sku: 'QA-TILE', cost: 10, price: 20, stock: 0 };

test.each(['post', 'put'])('%s accepts the advertised 5MB product image', async (method) => {
  const url = method === 'post' ? '/products' : '/products/507f1f77bcf86cd799439013';
  const res = await request(app)[method](url).set('Authorization', `Bearer ${token()}`)
    .send({ ...payload, productImages: [image(5 * 1024 * 1024)] });
  expect(res.status).toBe(method === 'post' ? 201 : 200);
});

test('rejects oversized images without invoking a product write', async () => {
  const res = await request(app).post('/products').set('Authorization', `Bearer ${token()}`)
    .send({ ...payload, productImages: [image(5 * 1024 * 1024 + 1)] });
  expect(res.status).toBe(400);
  expect(res.body.errors.fieldErrors.productImages).toContain('Product image must be 5MB or less.');
  expect(controller.createProduct).not.toHaveBeenCalled();
});

test('accepts supplier links and variants using only API fields', async () => {
  const res = await request(app).post('/products').set('Authorization', `Bearer ${token()}`)
    .send({ ...payload, variants: [{ name: 'White', sku: 'QA-WHITE', price: 20 }],
      suppliers: [{ supplierId: '507f1f77bcf86cd799439013', name: 'QA Supply', contact: 'QA Person', phone: '+639171234567', cost: 10 }] });
  expect(res.status).toBe(201);
});

test('allows creating a product with no suppliers', async () => {
  const res = await request(app).post('/products').set('Authorization', `Bearer ${token()}`)
    .send({ ...payload, suppliers: [] });
  expect(res.status).toBe(201);
  expect(res.body.product.suppliers).toEqual([]);
});
