const purchaseUnitCost = require('../utils/purchaseUnitCost');

test('the supplier cost is used when it is set', () => {
  expect(purchaseUnitCost({ cost: 200 }, { name: 'A', cost: 180 })).toBe(180);
});

test('a supplier link without a cost falls back to the product cost', () => {
  expect(purchaseUnitCost({ cost: 200 }, { name: 'A' })).toBe(200);
  expect(purchaseUnitCost({ cost: 200 }, { name: 'A', cost: null })).toBe(200);
  expect(purchaseUnitCost({ cost: 200 }, { name: 'A', cost: 0 })).toBe(200);
  expect(purchaseUnitCost({ cost: 200 }, undefined)).toBe(200);
});

test('no usable cost anywhere returns 0 so the order is rejected', () => {
  expect(purchaseUnitCost({ cost: 0 }, { name: 'A' })).toBe(0);
  expect(purchaseUnitCost({}, { name: 'A', cost: -5 })).toBe(0);
  expect(purchaseUnitCost({ cost: 'abc' }, null)).toBe(0);
});
