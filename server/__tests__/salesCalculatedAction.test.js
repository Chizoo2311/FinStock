const { calculatedSalesAction } = require('../utils/salesSummaryCards');

const facts = (over) => ({ forecastDays: 7, expectedUnits: 40, inStock: 100, trend: 'steady', ...over });

test.each([
  [facts({ expectedUnits: 0 }), 'High', /No sales are expected in the next 7 days/],
  [facts({ inStock: 10 }), 'High', /only 10 units in stock against about 40 units expected[\s\S]*Inventory Insights/],
  [facts({ expectedUnits: 4, inStock: 500 }), 'Low', /sells slowly[\s\S]*Hold off on reordering/],
  [facts({ trend: 'rising' }), 'High', /Demand is rising[\s\S]*100 units in stock cover the next 7 days/],
  [facts({ trend: 'falling' }), 'Medium', /Sales are slowing down[\s\S]*promotion/],
  [facts({}), 'Medium', /Sales are steady\. Keep the current price and display\. The 100 units in stock cover/],
  [facts({ inStock: null }), 'Medium', /^Sales are steady\. Keep the current price and display\.$/]
])('%#: an action from the figures alone', (input, demand, expected) => {
  const text = calculatedSalesAction(input, demand);
  expect(text).toMatch(expected);
  // It never tells the owner how many to order, and never claims to be AI advice.
  expect(text).not.toMatch(/order \d|\bAI\b|\bGemini\b|unavailable/);
});

test('one unit is written in the singular', () => {
  expect(calculatedSalesAction(facts({ expectedUnits: 5, inStock: 1 }), 'Low')).toMatch(/only 1 unit in stock against about 5 units/);
});
