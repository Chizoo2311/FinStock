import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeReplacementReasons } from '../src/utils/replacementReasons.mjs';
test('combines case types and aliases once per case while preserving custom reasons', () => {
  const rows = summarizeReplacementReasons([
    { caseType: 'Exchange', requestedItems: [{ reason: 'defective' }, { reason: 'Defective Item' }, { reason: 'wrong-item' }] },
    { caseType: 'Replacement', requestedItems: [{ reason: 'Defective Item' }] },
    { reason: 'vwavbwaba' },
  ]);
  assert.deepEqual(rows.map(({reason, count}) => ({reason, count})), [{reason:'Defective', count:2}, {reason:'Incorrect Item', count:1}, {reason:'vwavbwaba', count:1}]);
  assert.equal(rows[0].percentage, 2 / 3 * 100);
});
test('empty and missing reasons remain honest', () => {
  assert.deepEqual(summarizeReplacementReasons([]), []);
  assert.deepEqual(summarizeReplacementReasons([{}]), [{reason:'Not specified', count:1, percentage:100}]);
});
