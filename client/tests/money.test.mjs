import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPeso } from '../src/utils/money.js';

test('peso amounts always show two decimals with Philippine grouping', () => {
  assert.equal(formatPeso(1234.5), '₱1,234.50');
  assert.equal(formatPeso(0), '₱0.00');
  assert.equal(formatPeso(null), '₱0.00');
  assert.equal(formatPeso('12345678.9'), '₱12,345,678.90');
  assert.equal(formatPeso(0.005), '₱0.01');
});
