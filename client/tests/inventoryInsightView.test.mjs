import test from 'node:test';
import assert from 'node:assert/strict';
import { shortAction, coverText, actionMixRows, filterByAction, verdictTone, dateText } from '../src/utils/inventoryInsightView.mjs';

test('short action wording is plain and carries the quantity only when ordering', () => {
  assert.equal(shortAction({ actionCode: 'HOLD', orderQuantity: 0 }), 'No order needed');
  assert.equal(shortAction({ actionCode: 'ORDER_SOON', orderQuantity: 40 }), 'Order 40 units');
  assert.equal(shortAction({ actionCode: 'ORDER_NOW', orderQuantity: 1 }), 'Order 1 unit now');
  assert.equal(shortAction({ actionCode: 'OVERSTOCK' }), 'Too much stock');
  assert.equal(shortAction({}), 'Not available');
});

test('cover text switches from days to weeks and never invents a pace', () => {
  assert.equal(coverText(null), 'No sales pace yet');
  assert.equal(coverText(0.4), 'Less than a day');
  assert.equal(coverText(6.3), '6 days');
  assert.equal(coverText(29.4), 'about 4 weeks');
  assert.equal(coverText(400), '2+ months');
  assert.equal(dateText('2026-10-28'), 'Oct 28');
  assert.equal(dateText(null), null);
});

test('action mix has no minimum bar width and shares add to 100', () => {
  const rows = actionMixRows({ ORDER_NOW: { count: 0, units: 0, value: 0 }, HOLD: { count: 3, units: 0, value: 0 }, OVERSTOCK: { count: 1, units: 0, value: 0 } });
  assert.equal(rows.find((row) => row.code === 'ORDER_NOW').share, 0);
  assert.equal(rows.find((row) => row.code === 'HOLD').share, 75);
  assert.equal(rows.reduce((sum, row) => sum + row.share, 0), 100);
  assert.deepEqual(actionMixRows(undefined).map((row) => row.share), [0, 0, 0, 0, 0]);
});

test('filtering by action and verdict colour', () => {
  const rows = [{ actionCode: 'HOLD' }, { actionCode: 'ORDER_NOW' }];
  assert.equal(filterByAction(rows, 'all').length, 2);
  assert.deepEqual(filterByAction(rows, 'HOLD'), [{ actionCode: 'HOLD' }]);
  assert.equal(verdictTone({ actionCode: 'HOLD' }), 'stable');
  assert.equal(verdictTone({ actionCode: 'ORDER_NOW' }), 'danger');
});
