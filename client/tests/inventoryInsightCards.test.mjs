import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryInsightCards } from '../src/utils/inventoryInsightCards.mjs';

test('a recent surge explains both paces and the shorter cover', () => {
  const [pace, supply] = inventoryInsightCards({ currentStock: 206, dailyDemand: 7, recentDailyDemand: 37.4, recentSurge: true,
    daysOfCover: 5.5, daysOfCoverUsual: 29.4, leadTimeDays: null, reorderLevel: 25, supply: { dueUnits: 0 } });
  assert.equal(pace[0], 'Selling faster than usual');
  assert.match(pace[1], /usually sells about 7 units a day.*averaged 37\.4 a day.*5\.3 times/);
  assert.equal(supply[0], 'Stock is running low');
  assert.match(supply[1], /206 units in stock will last about 6 days at the recent pace, or about 29 days at the usual pace/);
});

test('delivery time decides whether the cover is enough', () => {
  const base = { currentStock: 40, dailyDemand: 4, recentDailyDemand: 4, daysOfCover: 10, daysOfCoverUsual: 10, reorderLevel: 10, supply: {} };
  assert.match(inventoryInsightCards({ ...base, leadTimeDays: 14 })[1][1], /arrive after the shelf is empty/);
  assert.match(inventoryInsightCards({ ...base, leadTimeDays: 5 })[1][1], /leaves only about 5 days of buffer/);
  assert.match(inventoryInsightCards({ ...base, leadTimeDays: 2 })[1][1], /still time before an order is needed/);
});

test('slow sellers, empty shelves and missing figures are handled', () => {
  assert.equal(inventoryInsightCards({ currentStock: 6897, dailyDemand: 0.03, daysOfCover: null, reorderLevel: 25 })[0][0], 'Very slow seller');
  assert.match(inventoryInsightCards({ currentStock: 0, dailyDemand: 2, recentDailyDemand: 2, daysOfCover: 0, supply: { dueUnits: 12 } })[1][1], /12 units are already on order/);
  assert.equal(inventoryInsightCards({ currentStock: 5 }), null);
});
