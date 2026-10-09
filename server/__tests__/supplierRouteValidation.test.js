jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null), updateOne: jest.fn().mockResolvedValue({}) }));
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');

jest.mock('../controllers/supplierController', () => ({
  getAllSuppliers: jest.fn((req, res) => res.json({ suppliers: [] })),
  getArchivedSuppliers: jest.fn((req, res) => res.json({ suppliers: [] })),
  getSupplier: jest.fn((req, res) => res.json({ supplier: {} })),
  createSupplier: jest.fn((req, res) => res.status(201).json({ supplier: req.body })),
  updateSupplier: jest.fn((req, res) => res.json({ supplier: req.body })),
  updateSupplierStatus: jest.fn((req, res) => res.json({ supplier: req.body })),
  archiveSupplier: jest.fn((req, res) => res.json({ supplier: {} })),
  restoreSupplier: jest.fn((req, res) => res.json({ supplier: {} })),
  deleteSupplier: jest.fn((req, res) => res.json({ message: 'Supplier deleted successfully' }))
}));

const supplierRoutes = require('../routes/suppliers');
const supplierController = require('../controllers/supplierController');

describe('supplier route validation', () => {
  const previousSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/suppliers', supplierRoutes);

  const token = () => jwt.sign({
    id: 'u1',
    role: 'employee',
    permissions: { supplyProcurement: true }
  }, process.env.JWT_SECRET, { expiresIn: '1h' });

  it('accepts an optional whole-day lead time from 1 to 365 and null to clear it', async () => {
    const base = { company: 'Metro Tiles Supply', contactPerson: 'Juan Dela Cruz', phone: '+639171234567', email: 'supplier@example.com' };
    for (const leadTimeDays of [1, 365, null, undefined]) {
      const res = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${token()}`).send({ ...base, leadTimeDays });
      expect(res.status).toBe(201);
    }
    const update = await request(app).put('/api/suppliers/507f1f77bcf86cd799439011').set('Authorization', `Bearer ${token()}`).send({ leadTimeDays: null });
    expect(update.status).toBe(200);
  });

  it('rejects lead times that are zero, negative, fractional, over a year or not numbers', async () => {
    const base = { company: 'Metro Tiles Supply', contactPerson: 'Juan Dela Cruz', phone: '+639171234567', email: 'supplier@example.com' };
    for (const leadTimeDays of [0, -3, 2.5, 366, '7']) {
      const res = await request(app).post('/api/suppliers').set('Authorization', `Bearer ${token()}`).send({ ...base, leadTimeDays });
      expect(res.status).toBe(400);
    }
  });

  it('accepts the Philippine mobile format sent by the supplier form', async () => {
    const res = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        company: 'Metro Tiles Supply',
        contactPerson: 'Juan Dela Cruz',
        phone: '+639171234567',
        email: 'supplier@example.com',
        address: '',
        categories: [],
        notes: '',
        status: 'Active'
      });

    expect(res.status).toBe(201);
    expect(supplierController.createSupplier).toHaveBeenCalled();
  });

  it('rejects supplier phone numbers outside the supported format', async () => {
    const res = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        company: 'Metro Tiles Supply',
        contactPerson: 'Juan Dela Cruz',
        phone: '09171234567',
        email: 'supplier@example.com'
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation error');
    expect(res.body.errors.fieldErrors.phone[0]).toBe('Phone number must be a valid Philippine mobile number in +639XXXXXXXXX format');
  });
});
