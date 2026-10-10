import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveReorderLevel, stockStatusOf } from '../src/utils/stockStatus.mjs';

test('low stock follows the product reorder level, with 26 when none is set', () => {
  assert.equal(stockStatusOf(20, 20), 'Low Stock');
  assert.equal(stockStatusOf(21, 20), 'In Stock');
  assert.equal(stockStatusOf(26, 0), 'Low Stock');
  assert.equal(stockStatusOf(27, undefined), 'In Stock');
  assert.equal(stockStatusOf(0, 20), 'Out of Stock');
  assert.equal(effectiveReorderLevel('abc'), 26);
});
