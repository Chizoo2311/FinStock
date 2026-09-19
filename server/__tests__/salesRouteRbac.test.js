const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const salesRoutes = require('../routes/sales');

describe('sales route RBAC', () => {
  const previousSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  it('denies sale completion when user lacks pointOfSale/transactions permission', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/sales', salesRoutes);

    const token = jwt.sign({
      id: 'u1',
      role: 'employee',
      permissions: { salesReports: true }
    }, process.env.JWT_SECRET, { expiresIn: '1h' });

    const res = await request(app)
      .post('/api/sales/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ productId: 'p1', quantity: 1 }]
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Access denied');
  });

  it('denies a discounted sale when the cashier lacks Apply Sale Discount permission', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/sales', salesRoutes);

    const token = jwt.sign({
      id: 'u2',
      role: 'employee',
      permissions: { pointOfSale: true }
    }, process.env.JWT_SECRET, { expiresIn: '1h' });

    const res = await request(app)
      .post('/api/sales/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ productId: 'p1', quantity: 1 }],
        discountType: 'percent',
        discountValue: 10
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Apply Sale Discount permission is required.');
  });
});


describe('offline POS staff business scope', () => {
  const { authenticateToken, requirePermission } = require('../middleware/auth');
  test.each(['employee', 'staff'])('%s with POS permission uses the business owner scope', async (role) => {
    const secret = process.env.JWT_SECRET || 'scope-test-secret';
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = secret;
    try {
      const app = express();
      app.get('/scope', authenticateToken, requirePermission('pointOfSale'), (req, res) => {
        res.json({ owner: req.user.effectiveUserId, actor: req.user.id });
      });
      const token = jwt.sign({ id: 'cashier', ownerId: 'business-owner', role,
        permissions: { pointOfSale: true } }, secret);
      const res = await request(app).get('/scope').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ owner: 'business-owner', actor: 'cashier' });
    } finally {
      if (previous === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previous;
    }
  });
});
