import test from 'node:test';
import assert from 'node:assert/strict';
import { productInsight, insightDailyUnits } from '../src/utils/productInsight.mjs';
import { insightNextStep, runInsightNextStep } from '../src/utils/insightNextStep.mjs';

test('chart total, recommendation value and PO prefill preserve the server recommendation', () => {
  const insight = { productId: 'p', recentDailySales: [2, 4], forecastDemand: 42, recommendedUnits: 50, suggestedReorderQty: 10, currentStock: 0, cost: 40 };
  const model = productInsight(insight, {}, 'inventory', 7);
  assert.equal(model.points.reduce((sum, point) => sum + (point.forecast || 0), 0), 42);
  assert.equal(model.orderValue, 2000);
  const action = insightNextStep(insight, {}, 10);
  let request;
  runInsightNextStep((route, options) => { request = options.state.createPurchaseOrder; }, action, {}, insight);
  assert.equal(request.quantity, model.quantity);
});
test('sales confidence is never substituted for stockout risk and missing history stays unavailable', () => {
  assert.equal(productInsight({ recentDailySales: [1, 2], probability: 98 }, {}, 'sales', 7).risk, null);
  const missing = productInsight({ forecastDemand: 300 }, {}, 'inventory', 7);
  assert.equal(missing.demand, null);
  assert.ok(missing.points.every(point => point.forecast === null));
});
test('forecast dates use the generated business date and sales trend remains unchanged', () => {
  const model = productInsight({ recentDailySales: [1, 2], trend: [3, 4], expectedTotal: 7, forecastGeneratedAt: '2026-10-06T17:00:00Z' }, {}, 'sales', 2);
  assert.deepEqual(model.forecastDates, ['2026-10-08', '2026-10-09']);
  assert.deepEqual(model.points.slice(-2).map(point => point.forecast), [3, 4]);
});

test('daily chart estimates display whole units while preserving the raw forecast', () => {
  assert.equal(insightDailyUnits(6.21), 'About 6 units (estimate)');
  assert.equal(insightDailyUnits(10.36), 'About 10 units (estimate)');
  assert.equal(insightDailyUnits(0.3), 'Less than 1 unit (estimate)');
  assert.equal(insightDailyUnits(0), '0 units (estimate)');
  const model = productInsight({ recentDailySales: [2, 3], trend: [6.21, 10.36], expectedTotal: 17 }, {}, 'sales', 2);
  assert.deepEqual(model.points.slice(-2).map(point => point.forecast), [6.21, 10.36]);
});
