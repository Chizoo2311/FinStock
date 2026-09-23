jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null), updateOne: jest.fn().mockResolvedValue({}) }));
const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const cashRoutes = require('../routes/cash');

describe('cash route validation and permissions', () => {
  const previousSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const createApp = () => {
    const app = express();
    app.use(express.json());
    app.use('/api/cash', cashRoutes);
    return app;
  };

  const tokenFor = (permissions) => jwt.sign({
    id: '507f1f77bcf86cd799439011',
    effectiveUserId: '507f1f77bcf86cd799439011',
    role: 'employee',
    permissions
  }, process.env.JWT_SECRET, { expiresIn: '1h' });

  test('denies cash reads without cash or report permission', async () => {
    const response = await request(createApp())
      .get('/api/cash/summary')
      .set('Authorization', `Bearer ${tokenFor({ pointOfSale: true })}`);

    expect(response.status).toBe(403);
  });

  test('report permission does not authorize cash writes', async () => {
    const response = await request(createApp()).post('/api/cash/opening')
      .set('Authorization', `Bearer ${tokenFor({ salesReports: true })}`).send({ openingAmount: 100 });
    expect(response.status).toBe(403);
  });

  test('requires remarks for Other and Correction adjustments', async () => {
    const response = await request(createApp())
      .post('/api/cash/adjustments')
      .set('Authorization', `Bearer ${tokenFor({ paymentsCash: true })}`)
      .send({ type: 'remove', amount: 500, reason: 'Other', notes: '' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation error');
    expect(response.body.errors.fieldErrors.notes[0]).toMatch(/Remarks are required/i);
  });

  test('requires an actual cash amount for reconciliation', async () => {
    const response = await request(createApp())
      .post('/api/cash/reconciliations')
      .set('Authorization', `Bearer ${tokenFor({ paymentsCash: true })}`)
      .send({ notes: '' });

    expect(response.status).toBe(400);
  });

  test('requires an opening amount when setting opening cash', async () => {
    const response = await request(createApp())
      .post('/api/cash/opening')
      .set('Authorization', `Bearer ${tokenFor({ paymentsCash: true })}`)
      .send({ remarks: 'Opening count' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation error');
  });
});
