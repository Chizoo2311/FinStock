// Amount received may not leave PHP 1,000 or more in change (almost always a typing mistake at the till).
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
const mongoose = require('mongoose');
const { _test: { buildSale, SaleError } } = require('../controllers/salesController');

const productId = new mongoose.Types.ObjectId();
const products = new Map([[String(productId), { _id: productId, name: 'Tile', sku: 'T-1', price: 100 }]]);
const items = [{ productId: String(productId), quantity: 1 }];
const build = (amountTendered) => buildSale(products, items, { amountTendered, paymentMethod: 'Cash' }, 'owner');

test('total 112.00: change up to 999.99 is accepted', () => {
  expect(build(1111.99)).toMatchObject({ total: 112, amountTendered: 1111.99, changeAmount: 999.99 });
  expect(build(1000)).toMatchObject({ changeAmount: 888 });
  expect(build(112)).toMatchObject({ changeAmount: 0 });
});

test('change of 1,000.00 or more is refused and says nothing was recorded', () => {
  for (const amount of [1112, 5000, 1000112]) {
    expect(() => build(amount)).toThrow(SaleError);
    try { build(amount); } catch (error) {
      expect(error).toMatchObject({ status: 400, code: 'SALE_TENDER_TOO_HIGH' });
      expect(error.message).toMatch(/No sale was recorded/);
    }
  }
});

test('a sale without an amount received is recorded as exact payment', () => {
  expect(build(undefined)).toMatchObject({ amountTendered: 112, changeAmount: 0 });
});
