const { shiftDay, sharedForecast } = require('../utils/demandHistory');
const { isPayday, analyzeSeasonality, seasonalFactors, publicSeasonality } = require('../utils/seasonality');

// A daily history ending on `end`, `days` long, with units chosen per day.
const history = (end, days, unitsFor) => Array.from({ length: days }, (_, i) => {
  const day = shiftDay(end, i - days + 1);
  return { day, units: unitsFor(day, i) };
});
const END = '2026-10-15';

test('payday window is the 15th to 17th and the last day of the month to the 2nd', () => {
  expect(['2026-10-15', '2026-10-17', '2026-10-31', '2026-11-01', '2026-11-02', '2026-02-28'].every(isPayday)).toBe(true);
  expect(['2026-10-14', '2026-10-18', '2026-10-30', '2026-11-03', '2026-02-27'].some(isPayday)).toBe(false);
});

test('under 90 days, nothing is claimed and nothing in the forecast changes', () => {
  const analysis = analyzeSeasonality(history(END, 40, (day) => (isPayday(day) ? 20 : 5)), END);
  expect(analysis).toMatchObject({ level: 'none', daysOfHistory: 40, adjustsForecast: false });
  expect(analysis.payday).toMatchObject({ status: 'not-enough-history', daysNeeded: 90 });
  expect(seasonalFactors(analysis, END, 7)).toBeNull();
});

test('a payday rise repeated every month is found and raises payday days only', () => {
  const analysis = analyzeSeasonality(history(END, 130, (day) => (isPayday(day) ? 12 : 6)), END);
  expect(analysis.level).toBe('payday');
  expect(analysis.payday).toMatchObject({ status: 'pattern', adjustsForecast: true, liftPercent: 100 });
  expect(analysis.payday.monthsChecked).toBeGreaterThanOrEqual(3);
  const factors = seasonalFactors(analysis, END, 7); // Oct 16 to Oct 22
  expect(factors[0]).toBeGreaterThan(1); // the 16th
  expect(factors[1]).toBeGreaterThan(1); // the 17th
  expect(factors[2]).toBeLessThan(1); // the 18th
  // Shrunk toward 1: a payday factor stays well below the raw ratio for a few months of evidence.
  expect(factors[0]).toBeLessThan(12 / 7.4);
});

test('a pattern seen in only one month, or too small a difference, does not change the forecast', () => {
  const oneMonth = analyzeSeasonality(history(END, 130, (day) => (isPayday(day) && day.startsWith('2026-09') ? 40 : 6)), END);
  expect(oneMonth.payday.adjustsForecast).toBe(false);
  expect(oneMonth.payday.status).toBe('no-clear-pattern');
  const small = analyzeSeasonality(history(END, 130, (day) => (isPayday(day) ? 6.5 : 6)), END);
  expect(small.payday.adjustsForecast).toBe(false);
});

test('six months of history shows the busiest and slowest month, as information only', () => {
  const analysis = analyzeSeasonality(history(END, 200, (day) => (day.slice(5, 7) === '07' ? 12 : 5)), END);
  expect(analysis.level).toBe('monthly');
  expect(analysis.monthly).toMatchObject({ status: 'shape', busiest: { month: 'July 2026', dailyAverage: 12 } });
  expect(analysis.yearly.status).toBe('not-enough-history');
});

test('a month that sold more in two different years is proven and applied relative to now', () => {
  // Two years of history; March and April sell twice as much both years.
  const rows = history('2026-10-15', 730, (day) => (['03', '04'].includes(day.slice(5, 7)) ? 10 : 5));
  const analysis = analyzeSeasonality(rows, '2026-10-15');
  expect(analysis.level).toBe('yearly');
  expect(analysis.yearly.status).toBe('pattern');
  expect(analysis.yearly.highMonths.map((m) => m.month)).toEqual(expect.arrayContaining(['March', 'April']));
  // From the middle of February, the days in March are raised compared with February.
  const factors = seasonalFactors(analysis, '2026-02-20', 14);
  expect(factors.slice(0, 8).every((f) => f === 1)).toBe(true);
  expect(factors[10]).toBeGreaterThan(1);
});

test('a high month seen in only one year is shown as not proven', () => {
  const rows = history('2026-10-15', 400, (day) => (day.startsWith('2026-03') ? 15 : 5));
  const analysis = analyzeSeasonality(rows, '2026-10-15');
  expect(analysis.yearly.status).toBe('no-clear-pattern');
  expect(analysis.yearly.adjustsForecast).toBe(false);
});

test('the shared forecast uses the factors for the total, the daily line and the order cover', () => {
  const summary = { eligible: true, weightedDailyDemand: 10, dailyVariance: 4, endDate: END };
  const plain = sharedForecast(summary, 30, 5, 7);
  const factors = [1.5, 1.5, 1, 1, 1, 1, 1, 1, 1, 1];
  const seasonal = sharedForecast(summary, 30, 5, 7, { leadTimeDays: 10 }, factors);
  expect(plain.expectedTotal).toBe(70);
  expect(seasonal.expectedTotal).toBe(80);
  expect(seasonal.dailyForecast.reduce((sum, v) => sum + v, 0)).toBeCloseTo(80, 6);
  expect(seasonal.dailyForecast[0]).toBeGreaterThan(seasonal.dailyForecast[3]);
  expect(seasonal.coverageDemand).toBe(110);
  // No factors: exactly the previous behaviour.
  expect(sharedForecast(summary, 30, 5, 7, {}, null)).toEqual(plain);
});

test('what is sent to the browser has no per-day data', () => {
  const analysis = analyzeSeasonality(history(END, 130, (day) => (isPayday(day) ? 12 : 6)), END);
  const shown = publicSeasonality(analysis, 'Tiles');
  expect(shown).toMatchObject({ scope: 'Tiles', level: 'payday', adjustsForecast: true });
  expect(shown.yearly.monthIndex).toBeUndefined();
});

test('a store that sells on few days, or has a few huge days, is not given a pattern', () => {
  // Sales on one day in five: too irregular to judge.
  const sparse = analyzeSeasonality(history(END, 200, (day, i) => (i % 5 === 0 ? (isPayday(day) ? 2 : 40) : 0)), END);
  expect(sparse.payday).toMatchObject({ status: 'no-clear-pattern', adjustsForecast: false });
  expect(sparse.payday.reason).toMatch(/too irregular/);
  // Daily sales of 6 with three bulk orders of 500 on ordinary days: the bulk days are capped, so no false "paydays sell less".
  const spiky = analyzeSeasonality(history(END, 130, (day, i) => ([20, 60, 100].includes(i) && !isPayday(day) ? 500 : 6)), END);
  expect(spiky.payday.adjustsForecast).toBe(false);
});
