const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');

test('uses lifetime records beyond 90 days but weights recent units more', () => {
  const old = [{ day: '2025-01-01', units: 100 }];
  const recent = [{ day: '2026-10-01', units: 5 }, { day: '2026-10-03', units: 5 }, { day: '2026-10-07', units: 5 }];
  const result = summarizeHistory([...old, ...recent], '2025-01-01', '2026-10-08');
  expect(result.historySummary.totalUnits).toBe(115);
  expect(result.historySummary.observedDays).toBeGreaterThan(600);
  expect(result.historySummary.eligible).toBe(true);
  expect(result.historyDates).toEqual(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07']);
  const oldWeight = summarizeHistory(old, '2025-01-01', '2026-10-08').historySummary.weightedDailyDemand;
  expect(result.historySummary.weightedDailyDemand - oldWeight).toBeGreaterThan(oldWeight);
});

test('no padded days before creation; no partial today or future sales', () => {
  const result = summarizeHistory([{ day: '2026-10-08', units: 50 }, { day: '2026-10-10', units: 60 }], '2026-10-06T00:00:00Z', '2026-10-08');
  expect(result.historySummary.observedDays).toBe(2);
  expect(result.recentDailySales).toEqual([0, 0]);
  expect(result.historySummary.eligible).toBe(false);
});

test('isolated sales and stale-only history do not unlock forecasts', () => {
  for (const rows of [[], [{ day: '2026-10-07', units: 400 }], [{ day: '2025-01-01', units: 40 }]]) {
    expect(summarizeHistory(rows, '2025-01-01', '2026-10-08').historySummary.eligible).toBe(false);
  }
});

test('shared forecast accounts for due receipts and estimated lead-time coverage', () => {
  const summary = { eligible: true, weightedDailyDemand: 10, dailyVariance: 4 };
  const result = sharedForecast(summary, 20, 25, 7, { leadTimeDays: 10, dueUnits: 30 });
  expect(result.expectedTotal).toBe(70);
  expect(result.dailyForecast.reduce((a, b) => a + b, 0)).toBe(70);
  expect(result.coverageDemand).toBe(100);
  expect(result.recommendedUnits).toBe(50);
  expect(sharedForecast(summary, 20, 25, 7).recommendedUnits).toBe(50);
  expect(sharedForecast({ ...summary, eligible: false }, 0, 25, 7).recommendedUnits).toBeNull();
});

test('a calculated zero horizon total produces zero daily points', () => {
  const forecast = sharedForecast({ eligible: true, weightedDailyDemand: 0.03, dailyVariance: 0 }, 20, 5, 7);
  expect(forecast.expectedTotal).toBe(0);
  expect(forecast.dailyForecast).toEqual([0, 0, 0, 0, 0, 0, 0]);
});

test('sales daily points follow supported SKU direction without changing the shared total', () => {
  const start = '2026-10-01';
  const rows = [2, 2, 3, 3, 4, 4, 5].map((units, index) => ({
    day: new Date(Date.parse(`${start}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10), units
  }));
  const { historySummary } = summarizeHistory(rows, '2026-09-01', '2026-10-08');
  const forecast = sharedForecast(historySummary, 10, 5, 7);
  expect(historySummary.trendFactor).toBeGreaterThan(0);
  expect(forecast.dailyForecast[0]).toBeLessThan(forecast.dailyForecast.at(-1));
  expect(forecast.dailyForecast.reduce((sum, units) => sum + units, 0)).toBeCloseTo(forecast.expectedTotal, 6);

  const level = summarizeHistory(rows.map(row => ({ ...row, units: 3 })), '2026-09-01', '2026-10-08');
  expect(new Set(sharedForecast(level.historySummary, 10, 5, 7).dailyForecast).size).toBe(1);
  const spike = summarizeHistory(rows.map((row, index) => ({ ...row, units: index === 6 ? 100 : 1 })), '2026-09-01', '2026-10-08');
  expect(spike.historySummary.trendFactor).toBe(0);
  expect(spike.historySummary.dailyShapeReason).toMatch(/one sales day dominates/);
  const sparse = summarizeHistory(rows.slice(0, 2), '2026-09-01', '2026-10-08');
  expect(sparse.historySummary.dailyShapeReason).toMatch(/fewer than four/);
});


test('concentrated sales qualify only with recurring selling days and retain the warning evidence', () => {
  const rows = [{ day: '2026-10-01', units: 400 }, { day: '2026-10-03', units: 10 }, { day: '2026-10-07', units: 10 }];
  const { historySummary } = summarizeHistory(rows, '2026-09-01', '2026-10-08');
  expect(historySummary).toMatchObject({ eligible: true, spikeDominated: true, totalUnits: 420 });
  const caveats = require('../utils/forecastCaveats')({ historySummary });
  expect(caveats).toMatchObject({ provisionalForecast: true, requiresVerification: false, spikeDominated: false });
  expect(caveats.evidenceWarning).toContain('95%');
  expect(summarizeHistory(rows.slice(0, 2), '2026-09-01', '2026-10-08').historySummary.eligible).toBe(false);
  expect(summarizeHistory(rows, '2026-10-01', '2026-10-04').historySummary.eligible).toBe(false);
});
