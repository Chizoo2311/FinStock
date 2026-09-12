const jwt = require('jsonwebtoken');
const { issueCatalog, verifyOfflineSale } = require('../utils/offlinePos');
const { _test: { buildSale, SaleError, collectStockConflicts } } = require('../controllers/salesController');

describe('offline cash sale authorization', () => {
  const secret = process.env.JWT_SECRET;
  const user = { id: 'cashier', effectiveUserId: 'owner' };
  const now = 1800000000000;
  let catalog;
  let payload;
  beforeAll(() => { process.env.JWT_SECRET = 'offline-test-secret'; });
  afterAll(() => { if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; });
  beforeEach(() => {
    catalog = issueCatalog([{ _id: 'product', price: 25 }], user, now);
    payload = { clientRequestId: 'sale-original', offlineCatalog: catalog.token,
      offlineOccurredAt: new Date(now + 1000).toISOString(), paymentMethod: 'Cash', taxRate: 0.12,
      items: [{ productId: 'product', quantity: 1 }] };
  });
  test('honors signed original prices even when delivery happens days later', () => {
    expect(verifyOfflineSale(payload, user, now + 3 * 86400000)).toEqual({ product: 25 });
  });
  test('catalog signatures cannot serve as login tokens', () => {
    expect(() => jwt.verify(catalog.token, process.env.JWT_SECRET)).toThrow();
  });
  test.each([
    { paymentMethod: 'Card' }, { discountValue: 10 }, { taxRate: 0 },
    { offlineOccurredAt: new Date(now - 1).toISOString() },
    { offlineOccurredAt: new Date(now + 86400001).toISOString() },
    { items: [{ productId: 'unknown', quantity: 1 }] }, { clientRequestId: '' },
    { offlineCatalog: 'tampered' }
  ])('rejects changed or unauthorized payload %j', (changes) => {
    expect(() => verifyOfflineSale({ ...payload, ...changes }, user, now + 86400000)).toThrow();
  });
  test('any account of the same business can sell offline on a prepared device', () => {
    // A device prepared by the owner must still work for the cashier on the
    // next shift, and vice versa: the catalog authorizes the business.
    const cashier = { id: 'cashier-2', role: 'employee', ownerId: 'owner', effectiveUserId: 'owner' };
    expect(verifyOfflineSale(payload, cashier, now + 1000)).toEqual({ product: 25 });
    const ownerAccount = { id: 'owner', role: 'admin', effectiveUserId: 'owner' };
    expect(verifyOfflineSale(payload, ownerAccount, now + 1000)).toEqual({ product: 25 });
  });

  test('rejects another company', () => {
    expect(() => verifyOfflineSale(payload, { ...user, effectiveUserId: 'other' }, now + 1000)).toThrow();
  });

  test('records which account prepared the device without restricting use to it', () => {
    const claims = jwt.verify(catalog.token, require('crypto')
      .createHmac('sha256', process.env.JWT_SECRET)
      .update('finstock-offline-catalog-v1')
      .digest('hex'));
    expect(claims.issuedTo).toBe('cashier');
    expect(claims.owner).toBe('owner');
    expect(claims.actor).toBeUndefined();
  });
  test('records original sale date and signed price, and rejects inconsistent paid totals', () => {
    const productId = '507f1f77bcf86cd799439010';
    const products = new Map([[productId, { _id: productId, name: 'Tile', price: 99 }]]);
    const items = [{ productId, quantity: 1 }];
    const salePayload = { authorizedOfflinePrices: { [productId]: 25 },
      offlineOccurredAt: new Date(now).toISOString(), offlineTotal: 28, amountTendered: 30, taxRate: 0.12 };
    const sale = buildSale(products, items, salePayload, '507f1f77bcf86cd799439011', 'Cashier');
    expect(sale.items[0].price).toBe(25);
    expect(sale.total).toBe(28);
    expect(sale.changeAmount).toBe(2);
    expect(sale.createdAt.getTime()).toBe(now);
    expect(sale.syncedAt).toBeInstanceOf(Date);
    expect(() => buildSale(products, items, { ...salePayload, offlineTotal: 99 }, '507f1f77bcf86cd799439011')).toThrow(/totals need review/);
  });
});

describe('offline sync error contract', () => {
  const productId = '507f1f77bcf86cd799439010';
  const other = '507f1f77bcf86cd799439012';

  test('reports every product whose stock moved while the sale was offline', () => {
    const products = new Map([
      [productId, { _id: productId, name: 'Tile', stock: 1 }],
      [other, { _id: other, name: 'Grout', stock: 0 }]
    ]);
    const conflicts = collectStockConflicts(products, [
      { productId, quantity: 5 },
      { productId: other, quantity: 2 }
    ]);
    expect(conflicts).toEqual([
      { productId, name: 'Tile', requested: 5, available: 1, reason: 'stock' },
      { productId: other, name: 'Grout', requested: 2, available: 0, reason: 'stock' }
    ]);
  });

  test('a sale that current stock still covers reports no conflict', () => {
    const products = new Map([[productId, { _id: productId, name: 'Tile', stock: 9 }]]);
    expect(collectStockConflicts(products, [{ productId, quantity: 9 }])).toEqual([]);
  });

  test('a sale rejection carries a machine-readable code the POS can classify', () => {
    const error = new SaleError('Insufficient stock for Tile', 409, 'SALE_STOCK_CONFLICT', {
      conflicts: [{ productId, name: 'Tile' }]
    });
    expect(error.status).toBe(409);
    expect(error.code).toBe('SALE_STOCK_CONFLICT');
    expect(error.details.conflicts).toHaveLength(1);
    // Nothing internal leaks into the cashier-visible message.
    expect(error.message).not.toMatch(/mongo|ObjectId|stack/i);
  });

  test('an unclassified rejection still behaves like the previous contract', () => {
    const error = new SaleError('No sale items provided', 400);
    expect(error.status).toBe(400);
    expect(error.code).toBe('');
    expect(error.details).toBeNull();
  });
});
