// Seasonal patterns in sales, worked out per category (and for the whole store) from the full sales history.
// Each level unlocks only when there is enough history to prove it, and only a clearly repeated pattern is
// allowed to change the forecast:
//   payday  (90 days)  sales around the 15th and the end of the month compared with other days
//   monthly (182 days) the busiest and slowest months so far; information only
//   yearly  (365 days) months that sell more or less than usual, proven only when the same month was high
//                      (or low) in at least two different years
const { shiftDay } = require('./demandHistory');

const PAYDAY_DAYS_NEEDED = 90;
const MONTHLY_DAYS_NEEDED = 182;
const YEARLY_DAYS_NEEDED = 365;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const parts = (day) => ({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)), date: Number(day.slice(8, 10)) });
const lastDateOfMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const round1 = (value) => Math.round(value * 10) / 10;
// A small sample is pulled toward "no effect" so a few busy days cannot produce a large adjustment.
const shrink = (raw, samples, weight) => (samples * raw + weight) / (samples + weight);
const clampFactor = (value) => Math.min(2, Math.max(0.5, value));

// Payday window: the 15th and the two days after it, and the last day of the month with the first two days of the next.
const isPayday = (day) => {
  const { year, month, date } = parts(day);
  return (date >= 15 && date <= 17) || date === lastDateOfMonth(year, month) || date === 1 || date === 2;
};

const daysBetween = (start, end) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;

function eachDay(start, end, visit) {
  for (let day = start; day <= end; day = shiftDay(day, 1)) visit(day);
}

// Very large days (a bulk order) are capped at three times a normal selling day before anything is compared,
// so a handful of big sales cannot make paydays, or a month, look busy or quiet.
function capDaily(daily) {
  const sold = [...daily.values()].filter((units) => units > 0).sort((a, b) => a - b);
  if (!sold.length) return daily;
  const cap = Math.max(1, sold[Math.floor(sold.length / 2)] * 3);
  return new Map([...daily].map(([day, units]) => [day, Math.min(units, cap)]));
}

// A payday pattern can only be judged for something that sells on a regular share of days.
const MIN_SELLING_SHARE = 0.3;
const MIN_SELLING_DAYS = 30;

function paydayPattern(daily, start, end, days) {
  const base = { daysOfHistory: days, daysNeeded: PAYDAY_DAYS_NEEDED, adjustsForecast: false };
  if (days < PAYDAY_DAYS_NEEDED) return { ...base, status: 'not-enough-history' };
  let sellingDays = 0, paydaySellingDays = 0;
  eachDay(start, end, (day) => { if ((daily.get(day) || 0) > 0) { sellingDays += 1; if (isPayday(day)) paydaySellingDays += 1; } });
  if (sellingDays < MIN_SELLING_DAYS || sellingDays / days < MIN_SELLING_SHARE || paydaySellingDays < 8) {
    return { ...base, status: 'no-clear-pattern', sellingDays,
      reason: `Sales were recorded on ${sellingDays} of ${days} days, which is too irregular to compare paydays with other days.` };
  }
  const months = new Map();
  let total = 0;
  eachDay(start, end, (day) => {
    const units = daily.get(day) || 0;
    total += units;
    const key = day.slice(0, 7);
    if (!months.has(key)) months.set(key, { paySum: 0, payDays: 0, otherSum: 0, otherDays: 0 });
    const bucket = months.get(key);
    if (isPayday(day)) { bucket.paySum += units; bucket.payDays += 1; } else { bucket.otherSum += units; bucket.otherDays += 1; }
  });
  if (total < 30) return { ...base, status: 'no-clear-pattern', reason: 'Too few sales to compare paydays with other days.' };
  const all = [...months.values()];
  const paySum = all.reduce((sum, m) => sum + m.paySum, 0), payDays = all.reduce((sum, m) => sum + m.payDays, 0);
  const otherSum = all.reduce((sum, m) => sum + m.otherSum, 0), otherDays = all.reduce((sum, m) => sum + m.otherDays, 0);
  const payMean = payDays ? paySum / payDays : 0;
  const otherMean = otherDays ? otherSum / otherDays : 0;
  const overall = total / days;
  if (!otherMean) return { ...base, status: 'no-clear-pattern', reason: 'Sales on ordinary days are too rare to compare.' };
  const lift = payMean / otherMean - 1;
  // A month counts only if it has enough of both kinds of day, and agrees with the overall direction.
  const checked = all.filter((m) => m.payDays >= 2 && m.otherDays >= 5);
  const consistent = checked.filter((m) => {
    const mPay = m.paySum / m.payDays, mOther = m.otherSum / m.otherDays;
    return lift > 0 ? mPay > mOther : mPay < mOther;
  }).length;
  const proven = Math.abs(lift) >= 0.15 && checked.length >= 3 && consistent / checked.length >= 0.75;
  return {
    ...base,
    status: proven ? 'pattern' : 'no-clear-pattern',
    liftPercent: Math.round(lift * 100),
    monthsChecked: checked.length,
    consistentMonths: consistent,
    adjustsForecast: proven,
    paydayFactor: proven ? clampFactor(shrink(payMean / overall, checked.length, 3)) : 1,
    otherFactor: proven ? clampFactor(shrink(otherMean / overall, checked.length, 3)) : 1
  };
}

// Daily average for every calendar month with at least 20 days of history.
function monthAverages(daily, start, end) {
  const months = new Map();
  eachDay(start, end, (day) => {
    const key = day.slice(0, 7);
    if (!months.has(key)) months.set(key, { units: 0, days: 0 });
    const bucket = months.get(key);
    bucket.units += daily.get(day) || 0;
    bucket.days += 1;
  });
  return [...months.entries()].filter(([, m]) => m.days >= 20)
    .map(([key, m]) => ({ key, year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)), dailyAverage: m.units / m.days }));
}

const monthLabel = (entry) => `${MONTH_NAMES[entry.month - 1]} ${entry.year}`;

function monthlyShape(daily, start, end, days) {
  const base = { daysOfHistory: days, daysNeeded: MONTHLY_DAYS_NEEDED };
  if (days < MONTHLY_DAYS_NEEDED) return { ...base, status: 'not-enough-history' };
  const months = monthAverages(daily, start, end);
  if (months.length < 3) return { ...base, status: 'not-enough-history' };
  const sorted = [...months].sort((a, b) => b.dailyAverage - a.dailyAverage);
  const busiest = sorted[0], slowest = sorted.at(-1);
  return {
    ...base,
    status: 'shape',
    monthsChecked: months.length,
    busiest: { month: monthLabel(busiest), dailyAverage: round1(busiest.dailyAverage) },
    slowest: { month: monthLabel(slowest), dailyAverage: round1(slowest.dailyAverage) }
  };
}

function yearlyPattern(daily, start, end, days) {
  const base = { daysOfHistory: days, daysNeeded: YEARLY_DAYS_NEEDED, adjustsForecast: false, monthIndex: Array(12).fill(1) };
  if (days < YEARLY_DAYS_NEEDED) return { ...base, status: 'not-enough-history' };
  const months = monthAverages(daily, start, end);
  // The typical month is the median, so one exceptional month cannot make every other month look low.
  const sortedAverages = months.map((m) => m.dailyAverage).sort((a, b) => a - b);
  const middle = Math.floor(sortedAverages.length / 2);
  const overall = !sortedAverages.length ? 0
    : sortedAverages.length % 2 ? sortedAverages[middle] : (sortedAverages[middle - 1] + sortedAverages[middle]) / 2;
  if (!overall) return { ...base, status: 'no-clear-pattern' };
  const monthIndex = Array(12).fill(1);
  const high = [], low = [];
  for (let month = 1; month <= 12; month += 1) {
    const ratios = months.filter((m) => m.month === month).map((m) => m.dailyAverage / overall);
    // Proven only when the month was seen in two or more years and was on the same side every time.
    const allHigh = ratios.length >= 2 && ratios.every((r) => r >= 1.1);
    const allLow = ratios.length >= 2 && ratios.every((r) => r <= 0.9);
    if (!allHigh && !allLow) continue;
    const index = clampFactor(shrink(ratios.reduce((sum, r) => sum + r, 0) / ratios.length, ratios.length, 2));
    monthIndex[month - 1] = index;
    (allHigh ? high : low).push({ month: MONTH_NAMES[month - 1], percent: Math.round((index - 1) * 100), years: ratios.length });
  }
  const proven = high.length + low.length > 0;
  return {
    ...base,
    status: proven ? 'pattern' : 'no-clear-pattern',
    adjustsForecast: proven,
    monthIndex,
    highMonths: high.sort((a, b) => b.percent - a.percent),
    lowMonths: low.sort((a, b) => a.percent - b.percent)
  };
}

// rows: [{ day: 'YYYY-MM-DD', units }] for one category or the whole store, up to `end` (yesterday).
// History starts at the first recorded sale; earlier days are not evidence of anything.
function analyzeSeasonality(rows, end) {
  const daily = new Map();
  for (const row of rows) {
    if (row.day <= end && Number(row.units) > 0) daily.set(row.day, (daily.get(row.day) || 0) + Number(row.units));
  }
  const start = [...daily.keys()].sort()[0] || null;
  const days = start ? daysBetween(start, end) : 0;
  const capped = capDaily(daily);
  const payday = start ? paydayPattern(capped, start, end, days) : { status: 'not-enough-history', daysOfHistory: 0, daysNeeded: PAYDAY_DAYS_NEEDED, adjustsForecast: false };
  const monthly = start ? monthlyShape(capped, start, end, days) : { status: 'not-enough-history', daysOfHistory: 0, daysNeeded: MONTHLY_DAYS_NEEDED };
  const yearly = start ? yearlyPattern(capped, start, end, days) : { status: 'not-enough-history', daysOfHistory: 0, daysNeeded: YEARLY_DAYS_NEEDED, adjustsForecast: false, monthIndex: Array(12).fill(1) };
  const level = days >= YEARLY_DAYS_NEEDED ? 'yearly' : days >= MONTHLY_DAYS_NEEDED ? 'monthly' : days >= PAYDAY_DAYS_NEEDED ? 'payday' : 'none';
  return { startDate: start, endDate: end, daysOfHistory: days, level, payday, monthly, yearly,
    adjustsForecast: Boolean(payday.adjustsForecast || yearly.adjustsForecast) };
}

// One factor per forecast day (the days after `end`). 1 means no seasonal change. The usual daily rate already
// reflects the current time of year, so a yearly pattern is applied relative to the month the history ends in.
function seasonalFactors(analysis, end, count) {
  if (!analysis?.adjustsForecast || count <= 0) return null;
  const currentIndex = analysis.yearly?.adjustsForecast ? analysis.yearly.monthIndex[parts(end).month - 1] : 1;
  return Array.from({ length: count }, (_, i) => {
    const day = shiftDay(end, i + 1);
    let factor = 1;
    if (analysis.payday?.adjustsForecast) factor *= isPayday(day) ? analysis.payday.paydayFactor : analysis.payday.otherFactor;
    if (analysis.yearly?.adjustsForecast) factor *= analysis.yearly.monthIndex[parts(day).month - 1] / currentIndex;
    return Number(clampFactor(factor).toFixed(4));
  });
}

// The part of an analysis that is sent to the browser: no per-day data.
function publicSeasonality(analysis, scope) {
  if (!analysis) return null;
  const { monthIndex, ...yearly } = analysis.yearly || {};
  return { scope, daysOfHistory: analysis.daysOfHistory, level: analysis.level, adjustsForecast: analysis.adjustsForecast,
    payday: analysis.payday, monthly: analysis.monthly, yearly };
}

module.exports = {
  PAYDAY_DAYS_NEEDED, MONTHLY_DAYS_NEEDED, YEARLY_DAYS_NEEDED,
  isPayday, analyzeSeasonality, seasonalFactors, publicSeasonality
};
