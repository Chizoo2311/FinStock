import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as client from '../src/utils/salePricing.js';

// The POS shows totals from the browser copy of the pricing rules; the server records the sale with its own
// copy and refuses an offline sale whose total differs. The two must agree on every valid cart.
const server = createRequire(import.meta.url)('../../server/utils/salePricing.js');

let seed = 20261020;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const cents = (max) => Math.round(random() * max * 100) / 100;
const FIELDS = ['subtotal', 'discountType', 'discountAmount', 'taxableAmount', 'taxRate', 'taxAmount', 'deliveryFee', 'total'];

const cases = [
  { subtotal: 99.99 }, { subtotal: 0.01 }, { subtotal: 111.11, discountType: 'percent', discountValue: 33.33 },
  { subtotal: 1000, discountType: 'amount', discountValue: 1000 }, { subtotal: 1000, discountType: 'percent', discountValue: 100 },
  { subtotal: 12345678.91, discountType: 'percent', discountValue: 12.5, deliveryFee: 250 }, { subtotal: 0.05, deliveryFee: 0.01 }
];
for (let i = 0; i < 2000; i += 1) {
  const subtotal = cents(i % 10 === 0 ? 5000000 : 20000);
  const type = random() < 0.5 ? 'percent' : 'amount';
  const discountValue = random() < 0.3 ? 0 : type === 'percent' ? Math.round(random() * 10000) / 100 : cents(subtotal);
  cases.push({ subtotal, discountType: type, discountValue, deliveryFee: random() < 0.3 ? cents(1500) : 0 });
}

test('browser and server pricing give the same figures for every valid cart', () => {
  for (const input of cases) {
    const fromServer = server.calculateSalePricing({ ...input, taxRate: server.DEFAULT_TAX_RATE });
    const fromClient = client.calculateSalePricing({ ...input, taxRate: client.DEFAULT_TAX_RATE });
    for (const field of FIELDS) assert.equal(fromClient[field], fromServer[field], `${field} for ${JSON.stringify(input)}`);
  }
  assert.equal(client.DEFAULT_TAX_RATE, server.DEFAULT_TAX_RATE);
  assert.equal(client.MAX_CHANGE, server.MAX_CHANGE);
});

test('a discount the server refuses is also flagged by the browser before checkout', () => {
  const invalid = [
    { subtotal: 100, discountType: 'percent', discountValue: -1 }, { subtotal: 100, discountType: 'percent', discountValue: 100.01 },
    { subtotal: 100, discountType: 'amount', discountValue: 100.01 }, { subtotal: 0, discountType: 'amount', discountValue: 1 }
  ];
  for (const input of invalid) {
    assert.throws(() => server.calculateSalePricing(input), { code: 'INVALID_DISCOUNT' }, JSON.stringify(input));
    assert.notEqual(client.validateDiscount(input), '', JSON.stringify(input));
  }
  // The discount box always passes a value; a cart with no discount at all is not validated in the browser.
  for (const input of cases.filter((entry) => entry.discountValue !== undefined)) {
    assert.equal(client.validateDiscount(input) === '', server.validateDiscount(input) === '', JSON.stringify(input));
  }
});

test('rounding is identical, including half cents', () => {
  for (const value of [0.005, 1.005, 2.675, 1.115, 10.235, 999999.995, -0.005, 0, null, undefined, '12.345']) {
    assert.equal(client.roundCurrency(value), server.roundCurrency(value), String(value));
  }
});
