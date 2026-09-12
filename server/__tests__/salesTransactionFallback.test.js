// A standalone mongod cannot run multi-document transactions. These tests pin
// the behaviour that unblocked POS sync on such a deployment: sales are still
// recorded, stock cannot be oversold, and a failed attempt gives its stock back.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'fallback-test-secret';

jest.mock('../models/Product', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  updateOne: jest.fn()
}));

jest.mock('../models/StockMovement', () => ({ insertMany: jest.fn() }));
// Without this the cashier-name lookup buffers against a database that is not
// connected in tests, and every sale write appears to hang.
jest.mock('../models/User', () => ({ findById: jest.fn() }));
jest.mock('../models/CashReconciliation', () => ({ updateOne: jest.fn() }));
jest.mock('../utils/auditLog', () => ({
  logAudit: jest.fn().mockResolvedValue(null),
  safeAuditLog: jest.fn().mockResolvedValue(null)
}));

const mongoose = require('mongoose');
const Product = require('../models/Product');
const User = require('../models/User');
const StockMovement = require('../models/StockMovement');
const Sale = require('../models/Sale');
const { logAudit } = require('../utils/auditLog');
const {
  _test: { isTransactionUnsupported, processSale, recordSale, resetTransactionSupport, isTransactionFallbackActive }
} = require('../controllers/salesController');

const PRODUCT_ID = '507f1f77bcf86cd799439010';
const OWNER_ID = '507f1f77bcf86cd799430001';

const transactionError = () => {
  const error = new Error('Transaction numbers are only allowed on a replica set member or mongos');
  error.code = 20;
  error.codeName = 'IllegalOperation';
  return error;
};

const productDoc = (stock) => ({
  _id: PRODUCT_ID,
  name: 'LED Ceiling Panel Light',
  sku: 'LED-1',
  price: 150,
  stock,
  status: 'In Stock',
  save: jest.fn().mockResolvedValue()
});

const request = (overrides = {}) => ({
  user: {
    id: '507f1f77bcf86cd799430002',
    role: 'employee',
    ownerId: OWNER_ID,
    effectiveUserId: OWNER_ID,
    email: 'cashier@example.com',
    fullName: 'Cashier'
  },
  body: {
    clientRequestId: 'sale-fallback-0001',
    items: [{ productId: PRODUCT_ID, quantity: 2 }],
    taxRate: 0.12,
    deliveryFee: 0,
    amountTendered: 500,
    ...overrides
  }
});

let saveSpy;
let sessionSpy;

beforeEach(() => {
  jest.clearAllMocks();
  resetTransactionSupport();
  delete process.env.SALE_REQUIRE_TRANSACTIONS;
  // Spied rather than module-mocked: the real mongoose has to stay intact so
  // the Sale model still casts documents.
  sessionSpy = jest.spyOn(mongoose, 'startSession');
  saveSpy = jest.spyOn(Sale.prototype, 'save').mockResolvedValue();
  Product.find.mockReturnValue({ session: jest.fn().mockResolvedValue([productDoc(10)]) });
  // findOne is used two ways here: awaited directly for the status refresh, and
  // chained through .select().lean() when reporting a stock conflict.
  Product.findOne.mockImplementation(() => {
    const query = {
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ stock: 0, name: 'LED Ceiling Panel Light' })
      }),
      then: (resolve) => resolve(productDoc(8))
    };
    return query;
  });
  Product.updateOne.mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
  User.findById.mockReturnValue({
    select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ fullName: 'Cashier' }) })
  });
  StockMovement.insertMany.mockResolvedValue([]);
});

afterEach(() => {
  saveSpy.mockRestore();
  sessionSpy.mockRestore();
});

describe('detecting a database without transaction support', () => {
  test('recognizes what MongoDB actually reports on a standalone server', () => {
    expect(isTransactionUnsupported(transactionError())).toBe(true);
    expect(isTransactionUnsupported(new Error('Transactions are not supported by this deployment'))).toBe(true);
    expect(isTransactionUnsupported({ code: 20 })).toBe(true);
  });

  test('does not mistake an ordinary failure for missing transaction support', () => {
    expect(isTransactionUnsupported(new Error('E11000 duplicate key error'))).toBe(false);
    expect(isTransactionUnsupported(new Error('Insufficient stock for Tile'))).toBe(false);
    expect(isTransactionUnsupported(null)).toBe(false);
  });
});

describe('recordSale on a deployment without transactions', () => {
  const withFailingTransactions = () => {
    sessionSpy.mockResolvedValue({
      withTransaction: jest.fn().mockRejectedValue(transactionError()),
      endSession: jest.fn()
    });
  };

  test('records the sale instead of refusing it', async () => {
    withFailingTransactions();
    const sale = await recordSale(request());

    expect(sale.total).toBe(336);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(StockMovement.insertMany).toHaveBeenCalledTimes(1);
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ entity: 'Sale', action: 'Create' }));
  });

  test('takes stock with a conditional update that cannot oversell', async () => {
    withFailingTransactions();
    await recordSale(request());

    const [filter, update] = Product.updateOne.mock.calls[0];
    expect(filter).toEqual(expect.objectContaining({
      _id: PRODUCT_ID,
      userId: OWNER_ID,
      archived: false,
      stock: { $gte: 2 }
    }));
    expect(update).toEqual({ $inc: { stock: -2 } });
  });

  test('stops the sale and reports the conflict when stock moved first', async () => {
    withFailingTransactions();
    Product.updateOne.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });

    await expect(recordSale(request())).rejects.toMatchObject({
      status: 409,
      code: 'SALE_STOCK_CONFLICT'
    });
    expect(saveSpy).not.toHaveBeenCalled();
  });

  test('gives the stock back when a later step fails', async () => {
    withFailingTransactions();
    saveSpy.mockRejectedValue(new Error('E11000 duplicate key error: clientRequestId'));

    await expect(recordSale(request())).rejects.toThrow(/duplicate key/);

    // One conditional decrement, then a compensating increment of the same size.
    const increments = Product.updateOne.mock.calls.filter(([, update]) => update.$inc.stock > 0);
    expect(increments).toHaveLength(1);
    expect(increments[0][1]).toEqual({ $inc: { stock: 2 } });
    expect(StockMovement.insertMany).not.toHaveBeenCalled();
  });

  test('only probes transactions once, then goes straight to the fallback', async () => {
    withFailingTransactions();
    expect(isTransactionFallbackActive()).toBe(false);
    await recordSale(request());
    expect(isTransactionFallbackActive()).toBe(true);
    expect(sessionSpy).toHaveBeenCalledTimes(1);

    await recordSale(request());
    expect(sessionSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy).toHaveBeenCalledTimes(2);
  });

  test('a business rejection inside a transaction is never treated as a fallback trigger', async () => {
    const stockError = Object.assign(new Error('Insufficient stock for LED Ceiling Panel Light'), { status: 409 });
    sessionSpy.mockResolvedValue({
      withTransaction: jest.fn().mockImplementation(async () => { throw stockError; }),
      endSession: jest.fn()
    });

    await expect(recordSale(request())).rejects.toThrow(/Insufficient stock/);
    expect(isTransactionFallbackActive()).toBe(false);
  });
});

describe('an administrator can still demand atomic commits', () => {
  test('SALE_REQUIRE_TRANSACTIONS=true refuses a sale that cannot be committed atomically', async () => {
    process.env.SALE_REQUIRE_TRANSACTIONS = 'true';
    await expect(processSale(request(), null)).rejects.toMatchObject({
      status: 503,
      code: 'SALE_TRANSACTIONS_UNAVAILABLE'
    });
    expect(Product.updateOne).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
  });
});

describe('a healthy replica set is unaffected', () => {
  test('the sale is committed inside the transaction and no conditional update is used', async () => {
    const withTransaction = jest.fn().mockImplementation(async (work) => work());
    sessionSpy.mockResolvedValue({ withTransaction, endSession: jest.fn() });

    const sale = await recordSale(request());

    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(sale.total).toBe(336);
    // Stock moves through the document path, which keeps the status middleware.
    expect(Product.updateOne).not.toHaveBeenCalled();
    expect(isTransactionFallbackActive()).toBe(false);
  });
});
