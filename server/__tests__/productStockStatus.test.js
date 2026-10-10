const productStockStatus = require('../utils/productStockStatus');
const { effectiveReorderLevel } = productStockStatus;

test('a product is low at or below its own reorder level', () => {
  expect(productStockStatus(20, 20)).toBe('Low Stock');
  expect(productStockStatus(21, 20)).toBe('In Stock');
  expect(productStockStatus(26, 5)).toBe('In Stock');
});

test('a product without a reorder level uses 26', () => {
  expect(effectiveReorderLevel(0)).toBe(26);
  expect(effectiveReorderLevel(undefined)).toBe(26);
  expect(productStockStatus(26, 0)).toBe('Low Stock');
  expect(productStockStatus(27, undefined)).toBe('In Stock');
});

test('out of stock and overstocked keep their own labels', () => {
  expect(productStockStatus(0, 20)).toBe('Out of Stock');
  expect(productStockStatus(1000, 20)).toBe('Overstocked');
});
