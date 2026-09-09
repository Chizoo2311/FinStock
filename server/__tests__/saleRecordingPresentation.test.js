jest.mock('../models/User', () => ({
  findById: jest.fn(),
  find: jest.fn()
}));

jest.mock('../models/AuditLog', () => ({
  find: jest.fn()
}));

const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const Sale = require('../models/Sale');
const {
  normalizeCustomerLabel,
  isAnonymousCustomer,
  enrichSalesWithRecordedCashiers
} = require('../utils/salePresentation');
const { completeSale, _test } = require('../controllers/salesController');
const { _test: cashTest } = require('../controllers/cashController');

const queryResult = (result) => ({
  select: jest.fn().mockReturnThis(),
  sort: jest.fn().mockReturnThis(),
  lean: jest.fn().mockResolvedValue(result)
});

describe('sale recording presentation', () => {
  beforeEach(() => jest.clearAllMocks());

  test('presents a missing POS customer as N/A without losing anonymous-sale classification', () => {
    expect(normalizeCustomerLabel('')).toBe('N/A');
    expect(normalizeCustomerLabel('   ')).toBe('N/A');
    expect(normalizeCustomerLabel('Juan Dela Cruz')).toBe('Juan Dela Cruz');
    expect(isAnonymousCustomer('')).toBe(true);
    expect(isAnonymousCustomer('N/A')).toBe(true);
    expect(isAnonymousCustomer('Juan Dela Cruz')).toBe(false);
  });

  test('stores N/A when POS submits no customer name', () => {
    const productId = '507f1f77bcf86cd799439010';
    const sale = _test.buildSale(new Map([[
      productId,
      { _id: productId, name: 'Floor Tile', sku: 'TILE-1', price: 100 }
    ]]), [{ productId, quantity: 1 }], {}, '507f1f77bcf86cd799439011', 'Maria Santos');

    expect(sale.customerName).toBe('N/A');
    expect(sale.processedBy).toBe('Maria Santos');
  });

  test('continues counting N/A transactions as walk-in cash sales', () => {
    const analytics = cashTest.buildSalesAnalytics([{
      _id: '507f1f77bcf86cd799439010',
      customerName: 'N/A',
      paymentMethod: 'Cash',
      status: 'Completed',
      total: 112,
      createdAt: new Date('2026-09-09T08:00:00.000Z'),
      items: [{ quantity: 1 }]
    }], 'UTC');

    expect(analytics.walkInTransactions).toBe(1);
    expect(analytics.walkInSales).toBe(112);
    expect(analytics.customerTransactions).toBe(0);
  });

  test('records the current authenticated account name instead of a stale token name', async () => {
    User.findById.mockReturnValue(queryResult({
      fullName: 'Maria Santos',
      ownerEmailAddress: 'maria@example.com'
    }));

    await expect(_test.getActorDisplayName({
      user: {
        id: '507f1f77bcf86cd799439011',
        fullName: 'Old Account Name',
        email: 'maria@example.com'
      }
    })).resolves.toBe('Maria Santos');
  });

  test('recovers a legacy sale cashier from its create audit and resolves the account name', async () => {
    const saleId = '507f1f77bcf86cd799439012';
    AuditLog.find.mockReturnValue(queryResult([{
      actorId: 'cashier@example.com',
      actor: 'cashier@example.com',
      details: JSON.stringify({ sale: { _id: saleId } })
    }]));
    User.find.mockReturnValue(queryResult([{
      _id: '507f1f77bcf86cd799439013',
      fullName: 'Ana Garcia',
      ownerEmailAddress: 'cashier@example.com'
    }]));

    await expect(enrichSalesWithRecordedCashiers([{
      _id: saleId,
      processedBy: ''
    }], '507f1f77bcf86cd799439014')).resolves.toEqual([{
      _id: saleId,
      processedBy: 'Ana Garcia'
    }]);
  });

  test('returns the original sale when a POS completion retry reuses its request key', async () => {
    const existingSale = { _id: '507f1f77bcf86cd799439012', clientRequestId: 'sale-request-12345678' };
    const findSale = jest.spyOn(Sale, 'findOne').mockResolvedValue(existingSale);
    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };

    try {
      await completeSale({
        body: { clientRequestId: existingSale.clientRequestId },
        user: { effectiveUserId: '507f1f77bcf86cd799439011' }
      }, response, jest.fn());
    } finally {
      findSale.mockRestore();
    }

    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      duplicate: true,
      sale: existingSale
    }));
  });

  test('returns a safe recovery message instead of a vague server error', async () => {
    const findSale = jest.spyOn(Sale, 'findOne').mockRejectedValue(new Error('temporary database failure'));
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };

    try {
      await completeSale({
        body: { clientRequestId: 'sale-request-87654321' },
        user: { effectiveUserId: '507f1f77bcf86cd799439011' }
      }, response, jest.fn());
    } finally {
      findSale.mockRestore();
      consoleError.mockRestore();
    }

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      message: 'The sale result could not be confirmed. Keep this order and try again; the same request will not create a duplicate sale.'
    });
  });
});
