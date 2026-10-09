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

test('confidence is measured by replaying the estimate on past periods', () => {
  const { backtestConfidence } = require('../utils/demandHistory');
  const day = offset => new Date(Date.parse('2026-10-08T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
  const steady = Array.from({ length: 60 }, (_, index) => ({ day: day(index - 60), units: 4 }));
  expect(backtestConfidence(steady, day(-60), '2026-10-08', 7)).toEqual({ confidence: 99, periods: 4, periodDays: 7, lastPeriod: { estimate: 28, actual: 28 } });
  const erratic = steady.map((row, index) => ({ ...row, units: index % 20 === 0 ? 80 : 0 }));
  expect(backtestConfidence(erratic, day(-60), '2026-10-08', 7).confidence).toBeLessThan(60);
  // 10 days of history cannot test a 7-day estimate that itself needs 7 days of records.
  expect(backtestConfidence(steady.slice(-10), day(-10), '2026-10-08', 7)).toBeNull();
  expect(backtestConfidence(steady, day(-60), '2026-10-08', 30).periods).toBe(1);
});

test('sales summary facts report the weekly change and a standout weekday only when clear', () => {
  const { salesFacts, calculatedCards, resolveCards } = require('../utils/salesSummaryCards');
  const day = offset => new Date(Date.parse('2026-10-08T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
  // 2026-10-03 is a Saturday: Saturdays sell 10, other days 3; the latest week adds one unit a day.
  const rows = Array.from({ length: 35 }, (_, index) => {
    const date = day(index - 35);
    const saturday = new Date(`${date}T00:00:00Z`).getUTCDay() === 6;
    return { day: date, units: (saturday ? 10 : 3) + (index >= 28 ? 1 : 0) };
  });
  const { historySummary } = summarizeHistory(rows, day(-35), '2026-10-08');
  expect(historySummary).toMatchObject({ last7Units: 35, prior7Units: 28, weekdayPattern: { day: 'Saturday', lastTwo: [10, 11] } });
  const facts = salesFacts({ historySummary, trend: Array(14).fill(5), expectedTotal: 70, expectedRevenue: 7000, currentStock: 20 }, 14);
  expect(facts).toMatchObject({ trend: 'rising', weekBeforeUnits: 28, lastWeekUnits: 35, nextWeeksExpected: [35, 35] });
  const cards = calculatedCards(facts);
  expect(cards.map(card => card.title)).toEqual(['Demand is rising', 'Best selling day', 'What this means']);
  expect(cards[1].text).toMatch(/^Saturday is usually the best day, with about \d+(\.\d)? units\./);
  expect(cards[1].text).toMatch(/Last week's biggest day was Saturday, with 11 units\.$/);
  expect(cards[2].text).toContain('₱7,000.00');
  const withAction = resolveCards('Feature the product near the entrance. You have 20 units in stock.', facts);
  expect(withAction.source).toBe('gemini');
  expect(withAction.cards[2].text).toBe('Expect about 70 units and ₱7,000.00 in the next 14 days. Feature the product near the entrance.');
  expect(withAction.cards.slice(0, 2)).toEqual(cards.slice(0, 2));
  expect(resolveCards(null, facts)).toEqual({ cards, source: 'calculated' });
  const even = summarizeHistory(rows.map(row => ({ ...row, units: 3 })), day(-35), '2026-10-08').historySummary;
  expect(even.weekdayPattern).toBeNull();
});

test('a sustained rise lifts the estimate, a single big day does not', () => {
  const day = offset => new Date(Date.parse('2026-10-08T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
  const steady = Array.from({ length: 60 }, (_, index) => ({ day: day(index - 60), units: 5 }));
  const flat = summarizeHistory(steady, day(-60), '2026-10-08').historySummary;
  expect(flat).toMatchObject({ forecastBasis: 'average' });
  expect(flat.forecastDailyDemand).toBeCloseTo(flat.weightedDailyDemand, 6);
  // Every day of the last week sold 20 instead of 5.
  const rising = summarizeHistory(steady.map((row, index) => (index >= 53 ? { ...row, units: 20 } : row)), day(-60), '2026-10-08').historySummary;
  expect(rising.forecastBasis).toBe('recent-rise');
  expect(rising.forecastDailyDemand).toBeGreaterThan(rising.weightedDailyDemand + 5);
  expect(rising.forecastDailyDemand).toBeLessThan(20);
  expect(sharedForecast(rising, 100, 10, 7).expectedTotal).toBe(Math.round(rising.forecastDailyDemand * 7));
  // One 200-unit day in an otherwise normal week changes nothing.
  const bulk = summarizeHistory(steady.map((row, index) => (index === 59 ? { ...row, units: 200 } : row)), day(-60), '2026-10-08').historySummary;
  expect(bulk.forecastBasis).toBe('average');
});

test('daily estimates follow the usual weekday pattern and still add up to the total', () => {
  const day = offset => new Date(Date.parse('2026-10-08T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
  // Saturdays sell 12, other days 3, for 8 weeks.
  const rows = Array.from({ length: 56 }, (_, index) => {
    const date = day(index - 56);
    return { day: date, units: new Date(`${date}T00:00:00Z`).getUTCDay() === 6 ? 12 : 3 };
  });
  const { historySummary } = summarizeHistory(rows, day(-56), '2026-10-08');
  expect(historySummary.weekdayFactors).toHaveLength(7);
  expect(historySummary.dailyShapeReason).toMatch(/each day of the week/);
  const forecast = sharedForecast(historySummary, 100, 10, 7);
  // 2026-10-08 is a Thursday, so the third forecast day (index 2) is Saturday.
  expect(forecast.dailyForecast.indexOf(Math.max(...forecast.dailyForecast))).toBe(2);
  expect(forecast.dailyForecast[2]).toBeGreaterThan(forecast.dailyForecast[0] * 1.5);
  expect(forecast.dailyForecast.reduce((sum, units) => sum + units, 0)).toBeCloseTo(forecast.expectedTotal, 6);
  // Even sales every day stay level, and thin history gets no weekday shape at all.
  const even = summarizeHistory(rows.map(row => ({ ...row, units: 4 })), day(-56), '2026-10-08').historySummary;
  expect(new Set(sharedForecast(even, 100, 10, 7).dailyForecast.map(units => units.toFixed(3))).size).toBe(1);
  expect(summarizeHistory(rows.slice(-10), day(-10), '2026-10-08').historySummary.weekdayFactors).toBeNull();
});
