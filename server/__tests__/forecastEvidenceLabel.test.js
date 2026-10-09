const label = require('../utils/forecastEvidenceLabel');

test('labels sales evidence without claiming measured forecast accuracy', () => {
  expect(label({ eligible: true, observedDays: 90, recentSellingDays: 20, spikeDominated: false }).label).toBe('Strong sales history');
  expect(label({ eligible: true, observedDays: 40, recentSellingDays: 10, spikeDominated: false }).label).toBe('Moderate evidence');
  expect(label({ eligible: true, observedDays: 225, recentSellingDays: 3, spikeDominated: true }).label).toBe('Limited evidence');
  expect(label({ eligible: false, exclusionReason: 'No sales history' }).label).toBe('Insufficient data');
  expect(label({ eligible: true, observedDays: 90, recentSellingDays: 20 }).reason).toMatch(/accuracy has not been measured/);
});
