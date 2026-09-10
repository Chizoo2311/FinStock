const jwt = require('jsonwebtoken');
const { issueCatalog, verifyOfflineSale } = require('../utils/offlinePos');
const { _test: { buildSale } } = require('../controllers/salesController');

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
  test('rejects another cashier or another company', () => {
    expect(() => verifyOfflineSale(payload, { ...user, id: 'other' }, now + 1000)).toThrow();
    expect(() => verifyOfflineSale(payload, { ...user, effectiveUserId: 'other' }, now + 1000)).toThrow();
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
