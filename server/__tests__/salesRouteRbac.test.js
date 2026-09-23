jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null), updateOne: jest.fn().mockResolvedValue({}) }));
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

describe('sales transaction visibility scope', () => {
  const { _test } = require('../controllers/salesController');
  const ownerId = '507f1f77bcf86cd799439011';
  const cashierId = '507f1f77bcf86cd799439012';

  test('cashier transaction reads are scoped to their own processed sales', () => {
    const filter = _test.saleReadFilter({
      user: {
        id: cashierId,
        role: 'employee',
        effectiveUserId: ownerId,
        permissions: { transactions: true }
      }
    }, { _id: '507f1f77bcf86cd799439013' });

    expect(filter).toEqual({
      _id: '507f1f77bcf86cd799439013',
      userId: ownerId,
      processedByUserId: cashierId
    });
  });

  test('sales report permission can read tenant-wide sales', () => {
    const filter = _test.saleReadFilter({
      user: {
        id: cashierId,
        role: 'employee',
        effectiveUserId: ownerId,
        permissions: { transactions: true, salesReports: true }
      }
    });

    expect(filter).toEqual({ userId: ownerId });
  });

  test('new sale records include the processing user id', () => {
    const productId = '507f1f77bcf86cd799439014';
    const sale = _test.buildSale(
      new Map([[productId, {
        _id: productId,
        name: 'Tile',
        sku: 'TILE-1',
        price: 50
      }]]),
      [{ productId, quantity: 2 }],
      { items: [], paymentMethod: 'Cash' },
      ownerId,
      'Cashier One',
      cashierId
    );

    expect(String(sale.processedByUserId)).toBe(cashierId);
    expect(sale.processedBy).toBe('Cashier One');
  });
});
