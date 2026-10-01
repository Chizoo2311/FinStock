import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectReplacementSources, replacementCaseType } from '../src/utils/replacementReport.mjs';
const start = new Date('2026-09-01T00:00:00Z');
const end = new Date('2026-09-30T23:59:59Z');
test('modern cases survive a missing populated sale and legacy cases use case date', () => {
  const rows = selectReplacementSources([{ _id:'case', sale:'sale', originalSale:null, createdAt:'2026-09-05' }], [{ _id:'old', createdAt:'2025-01-01', replacementStartDate:'2026-09-06' }], start, end);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].reportModern, true);
});
test('modern source suppresses embedded duplicate even when modern case is outside period', () => {
  assert.equal(selectReplacementSources([{ sale:'sale', createdAt:'2026-08-30' }], [{ _id:'sale', replacementStartDate:'2026-09-01' }], start, end).length, 0);
});
test('mixed modern cases and historical different-product exchanges are identified', () => {
  assert.equal(replacementCaseType({ reportModern:true, items:[{ resolution:'same' }, { resolution:'exchange' }] }), 'Exchange');
  assert.equal(replacementCaseType({ reportModern:true, items:[{ resolution:'same' }] }), 'Replacement');
  assert.equal(replacementCaseType({ replacementItems:[{ sku:'A', price:10 }], issuedReplacementItems:[{ sku:'B', price:10 }] }), 'Exchange');
});
