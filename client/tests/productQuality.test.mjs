import test from 'node:test';
import assert from 'node:assert/strict';
import { qualityBadge, qualityLines, mostReplacedProducts } from '../src/utils/productQuality.mjs';

const q = (over) => ({ windowDays: 90, unitsSold: 40, replacementCases: 0, replacedUnits: 0, replacementRate: 0, topReasons: [],
  replacementFlag: 'none', damageRecords: 0, damagedUnits: 0, damageRate: 0, damageFlag: 'none', flag: 'none', ...over });

test('a flagged product gets a badge and advice; a quiet one says so plainly', () => {
  const often = q({ replacementCases: 3, replacedUnits: 4, replacementRate: 10, topReasons: [{ reason: 'Damaged', units: 3 }], replacementFlag: 'high', flag: 'high' });
  assert.deepEqual(qualityBadge(often), { label: 'Often replaced', tone: 'high' });
  const lines = qualityLines(often).lines;
  assert.equal(lines[0], '4 units of 40 units sold in the last 90 days were replaced (10%), mostly for "Damaged".');
  assert.match(lines.at(-1), /raise it with the supplier/);
  assert.equal(qualityBadge(q({})), null);
  assert.deepEqual(qualityLines(q({})).lines, ['No replacements or damaged stock in the last 90 days.']);
});

test('one case is reported but not called a pattern', () => {
  const one = qualityLines(q({ replacementCases: 1, replacedUnits: 1, replacementRate: 2.5, replacementFlag: 'too-few' }));
  assert.equal(one.flag, 'none');
  assert.equal(one.lines[0], '1 unit of 40 units sold in the last 90 days was replaced (2.5%).');
  assert.equal(one.lines.at(-1), 'Too few cases yet to call it a pattern.');
});

test('damaged stock has its own line and badge', () => {
  const damaged = q({ damageRecords: 2, damagedUnits: 5, damageRate: 11.1, damageFlag: 'high', flag: 'high' });
  assert.deepEqual(qualityBadge(damaged), { label: 'Often damaged', tone: 'high' });
  assert.equal(qualityLines(damaged).lines[0], '5 units written off as damaged in the store in the last 90 days (11.1% of units that went out).');
});

test('most replaced products leave out rejected requests and compare with units sold in the period', () => {
  const records = [
    { status: 'Completed', requestedItems: [{ sku: 'A', name: 'Tiles', quantity: 2, reason: 'Damaged' }, { sku: 'A', name: 'Tiles', quantity: 1, reason: 'Wrong size' }] },
    { status: 'Pending', requestedItems: [{ sku: 'B', name: 'Door', quantity: 1, reason: 'Defective' }] },
    { status: 'Rejected', requestedItems: [{ sku: 'B', name: 'Door', quantity: 9, reason: 'Defective' }] }
  ];
  const list = mostReplacedProducts(records, [{ sku: 'A', product: 'Tiles', unitsSold: 30 }]);
  assert.deepEqual(list[0], { name: 'Tiles', sku: 'A', units: 3, cases: 1, unitsSold: 30, topReason: 'Damaged', supplier: null, rate: 10 });
  assert.deepEqual(list[1], { name: 'Door', sku: 'B', units: 1, cases: 1, unitsSold: 0, topReason: 'Defective', supplier: null, rate: null });
});

test('the supplier of replaced units is shown, marked likely when not certain', () => {
  const records = [{ status: 'Completed', requestedItems: [
    { sku: 'A', name: 'Tiles', quantity: 2, reason: 'Damaged', supplier: { name: 'Alpha Trading', certainty: 'sure' } },
    { sku: 'A', name: 'Tiles', quantity: 1, reason: 'Damaged', supplier: { name: 'Beta Supply', certainty: 'likely' } }] }];
  assert.deepEqual(mostReplacedProducts(records, [])[0].supplier, { name: 'Alpha Trading', likely: false, others: 1 });
  const lines = qualityLines({ windowDays: 90, unitsSold: 40, replacementCases: 2, replacedUnits: 3, replacementRate: 7.5, topReasons: [],
    suppliers: [{ name: 'Alpha Trading', units: 2, certainty: 'sure' }, { name: 'Beta Supply', units: 1, certainty: 'likely' }],
    replacementFlag: 'often', damageRecords: 0, damageFlag: 'none', flag: 'often' }).lines;
  assert.ok(lines.includes('Replaced units came from: Alpha Trading (2 units), Beta Supply (1 unit, likely).'));
});
