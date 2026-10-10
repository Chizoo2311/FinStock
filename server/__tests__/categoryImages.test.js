jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null) }));
jest.mock('../models/ProductCategory');
jest.mock('../models/Product');
jest.mock('../models/Supplier');
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null), logAudit: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));

const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const ProductCategory = require('../models/ProductCategory');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const session = { withTransaction: jest.fn(async (work) => work()), endSession: jest.fn() };
const routes = require('../routes/products');
const categoryId = '507f1f77bcf86cd799439013';
const ownerId = '507f1f77bcf86cd799439011';
const previousSecret = process.env.JWT_SECRET;
const app = express();
app.use(express.json({ limit: '15mb' }));
app.use('/products', routes);

const token = (permissions = { productCatalog: true }) => jwt.sign({
  id: '507f1f77bcf86cd799439012', ownerId, role: 'employee', permissions
}, process.env.JWT_SECRET, { expiresIn: '1h' });
const imageOfSize = (bytes) => `data:image/png;base64,${Buffer.alloc(bytes).toString('base64')}`;
let saved;

beforeAll(() => { process.env.JWT_SECRET = 'category-image-test-secret'; });
afterAll(() => {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  ProductCategory.findOne.mockResolvedValue(null);
  ProductCategory.mockImplementation((payload) => {
    saved = { ...payload, _id: categoryId };
    saved.toObject = () => ({ ...payload, _id: categoryId });
    saved.save = jest.fn().mockResolvedValue(saved);
    return saved;
  });
});

test.each(['', undefined])('creates a category without an uploaded image (%s)', async (image) => {
  const res = await request(app).post('/products/categories')
    .set('Authorization', `Bearer ${token()}`).send({ name: 'Paint', image });
  expect(res.status).toBe(201);
  expect(saved.image).toBe('');
  expect(saved.userId).toBe(ownerId);
});

test('accepts an image at the advertised 5MB limit through the route and controller', async () => {
  const image = imageOfSize(5 * 1024 * 1024);
  const res = await request(app).post('/products/categories')
    .set('Authorization', `Bearer ${token()}`).send({ name: 'Paint', image });
  expect(res.status).toBe(201);
  expect(saved.image).toBe(image);
});

test('rejects images exceeding 5MB before writing', async () => {
  const res = await request(app).post('/products/categories')
    .set('Authorization', `Bearer ${token()}`).send({ name: 'Paint', image: imageOfSize(5 * 1024 * 1024 + 1) });
  expect(res.status).toBe(400);
  expect(res.body.errors.fieldErrors.image).toContain('Category image must be 5MB or less.');
  expect(ProductCategory).not.toHaveBeenCalled();
});

test('clears an existing image while retaining the category name', async () => {
  const category = { _id: categoryId, name: 'Paint', image: imageOfSize(10) };
  category.save = jest.fn().mockResolvedValue(category);
  category.toObject = () => ({ name: category.name, image: category.image, _id: categoryId });
  ProductCategory.findOne.mockResolvedValueOnce(category).mockResolvedValueOnce(null);
  const res = await request(app).put(`/products/categories/${categoryId}`)
    .set('Authorization', `Bearer ${token()}`).send({ name: 'Paint', image: '' });
  expect(res.status).toBe(200);
  expect(category.image).toBe('');
  expect(category.save).toHaveBeenCalledTimes(1);
  expect(ProductCategory.findOne).toHaveBeenNthCalledWith(1, { _id: categoryId, userId: ownerId });
  expect(Product.updateMany).not.toHaveBeenCalled();
});

test('renaming a category carries the new name to its products and suppliers in the same transaction', async () => {
  const category = { _id: categoryId, name: 'Paint', image: '' };
  category.save = jest.fn().mockResolvedValue(category);
  category.toObject = () => ({ name: category.name, image: category.image, _id: categoryId });
  ProductCategory.findOne.mockResolvedValueOnce(category).mockResolvedValueOnce(null);
  Product.updateMany.mockResolvedValue({ modifiedCount: 3 });
  Supplier.updateMany.mockResolvedValue({ modifiedCount: 1 });
  const res = await request(app).put(`/products/categories/${categoryId}`)
    .set('Authorization', `Bearer ${token()}`).send({ name: 'Paints', image: '' });
  expect(res.status).toBe(200);
  expect(res.body.renamedProducts).toBe(3);
  expect(session.withTransaction).toHaveBeenCalledTimes(1);
  const [filter, update, options] = Product.updateMany.mock.calls[0];
  expect(filter.userId).toBe(ownerId);
  expect(filter.category.test('paint')).toBe(true);
  expect(update.$set.category).toBe('Paints');
  expect(options.session).toBe(session);
  expect(Supplier.updateMany.mock.calls[0][2]).toEqual({ session, arrayFilters: [{ entry: 'Paint' }] });
});

test('refuses to remove a category that products still use', async () => {
  ProductCategory.findOne.mockReturnValueOnce({ select: () => ({ lean: () => Promise.resolve({ _id: categoryId, name: 'Paint' }) }) });
  Product.countDocuments.mockResolvedValue(2);
  const res = await request(app).delete(`/products/categories/${categoryId}`).set('Authorization', `Bearer ${token()}`);
  expect(res.status).toBe(409);
  expect(res.body.message).toBe('2 products use Paint. Move them to another category first. Nothing was removed.');
  expect(ProductCategory.findOneAndDelete).not.toHaveBeenCalled();
});

test('rejects a product without a positive cost and selling price before the controller runs', async () => {
  const res = await request(app).post('/products').set('Authorization', `Bearer ${token()}`)
    .send({ name: 'Tile', sku: 'T-1', cost: 0, price: 0 });
  expect(res.status).toBe(400);
  expect(res.body.errors.fieldErrors.cost).toContain('Cost must be greater than 0.');
  expect(res.body.errors.fieldErrors.price).toContain('Selling price must be greater than 0.');
});

test('no longer exposes hard deletion of a product', async () => {
  const res = await request(app).delete(`/products/${categoryId}`).set('Authorization', `Bearer ${token()}`);
  expect(res.status).toBe(404);
});

test('keeps category creation permission protected', async () => {
  const res = await request(app).post('/products/categories')
    .set('Authorization', `Bearer ${token({})}`).send({ name: 'Paint', image: '' });
  expect(res.status).toBe(403);
  expect(ProductCategory).not.toHaveBeenCalled();
});
