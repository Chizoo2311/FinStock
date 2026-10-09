const applyLocalInsightDemo = require('../utils/localInsightDemo');

const original = {
  sku: '379-2F', productCreatedAt: '2026-02-25T08:53:17.815Z', forecastStartDate: '2026-10-09',
  currentStock: 206, reorderLevel: 25, supply: { dueUnits: 0 }, recentDailySales: [0, 0, 0, 0, 0, 0, 161]
};

const env = { NODE_ENV: process.env.NODE_ENV, VERCEL: process.env.VERCEL,
  FINSTOCK_LOCAL_INSIGHT_DEMO: process.env.FINSTOCK_LOCAL_INSIGHT_DEMO };

afterEach(() => {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('local FLOOR DRAIN demo shapes the seven-day line without changing inputs', () => {
  process.env.NODE_ENV = 'development';
  delete process.env.VERCEL;
  process.env.FINSTOCK_LOCAL_INSIGHT_DEMO = 'floor-drain';
  const unchanged = { ...original, sku: 'OTHER' };
  const [demo, other] = applyLocalInsightDemo([original, unchanged], 7);
  expect(demo.demoForecast).toBe(true);
  expect(demo.recentDailySales).toEqual([12, 18, 24, 30, 36, 42, 48]);
  expect(demo.sharedDemand.dailyForecast[0]).toBeLessThan(demo.sharedDemand.dailyForecast.at(-1));
  expect(demo.sharedDemand.dailyForecast.reduce((sum, units) => sum + units, 0)).toBeCloseTo(demo.sharedDemand.expectedTotal);
  expect(other).toBe(unchanged);
  expect(original.recentDailySales).toEqual([0, 0, 0, 0, 0, 0, 161]);
});

test('production and Vercel never apply local demo data', () => {
  process.env.FINSTOCK_LOCAL_INSIGHT_DEMO = 'floor-drain';
  process.env.NODE_ENV = 'production';
  expect(applyLocalInsightDemo([original], 7)[0]).toBe(original);
  process.env.NODE_ENV = 'development';
  process.env.VERCEL = '1';
  expect(applyLocalInsightDemo([original], 7)[0]).toBe(original);
});
