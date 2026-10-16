const DAY = 86400000;
const skuKey = value => String(value || '').trim().toUpperCase();
const businessDay = value => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const shiftDay = (day, offset) => new Date(Date.parse(`${day}T00:00:00Z`) + offset * DAY).toISOString().slice(0, 10);

// Exponential weights use every recorded day; 30 days halves a day's influence.
// Zero-sale days within the observed lifespan remain in the denominator.
function summarizeHistory(rows, createdAt, asOf) {
  const end = shiftDay(asOf, -1);
  const daily = new Map();
  for (const row of rows) {
    if (row.day <= end && Number.isFinite(row.units) && row.units > 0) daily.set(row.day, (daily.get(row.day) || 0) + row.units);
  }
  const dates = [...daily.keys()].sort();
  const created = createdAt && Number.isFinite(new Date(createdAt).getTime()) ? businessDay(createdAt) : null;
  // Preserve actual imported sales that predate catalog creation, without padding earlier days.
  const start = dates[0] && created ? (dates[0] < created ? dates[0] : created) : dates[0] || created;
  const days = start && start <= end ? Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1 : 0;
  const decay = Math.pow(0.5, 1 / 30);
  const weightSum = days ? (1 - Math.pow(decay, days)) / (1 - decay) : 0;
  let total = 0, weighted = 0, weightedSquares = 0;
  let recentUnits = 0, recentPeak = 0, recentSellingDays = 0, last7Units = 0, prior7Units = 0, last7Peak = 0, prior7Peak = 0;
  for (const [day, units] of daily) {
    const age = Math.round((Date.parse(end) - Date.parse(day)) / DAY);
    const weight = Math.pow(decay, age);
    total += units;
    weighted += units * weight;
    weightedSquares += units * units * weight;
    if (age < 30) { recentUnits += units; recentPeak = Math.max(recentPeak, units); recentSellingDays += 1; }
    if (age < 7) { last7Units += units; last7Peak = Math.max(last7Peak, units); }
    else if (age < 14) { prior7Units += units; prior7Peak = Math.max(prior7Peak, units); }
  }
  const average = weightSum ? weighted / weightSum : 0;
  const variance = weightSum ? Math.max(0, weightedSquares / weightSum - average * average) : 0;
  const spikeDominated = recentUnits > 0 && recentPeak / recentUnits >= 0.5;
  const exclusionReason = !total ? 'No sales history in completed days'
    : days < 7 ? 'Insufficient history: fewer than 7 completed days'
    : recentSellingDays < 3 ? 'Insufficient recurring sales: fewer than 3 selling days in the last 30 days' : null;
  const historyDates = Array.from({ length: Math.min(7, days) }, (_, i) => shiftDay(end, i - Math.min(7, days) + 1));
  const recentDailySales = historyDates.map(day => daily.get(day) || 0);
  // A sustained rise moves the estimate toward the recent pace. The long-run average alone lags
  // when a product sells more on most days of the last week; one dominant day is left out so a
  // single bulk sale cannot raise the estimate.
  let recentPace = null, forecastDailyDemand = average, forecastBasis = 'average';
  if (recentDailySales.length === 7 && last7Units > 0) {
    const used = [...recentDailySales];
    if (last7Peak / last7Units >= 0.5) used.splice(used.indexOf(Math.max(...used)), 1);
    const sellingDays = used.filter(units => units > 0).length;
    recentPace = used.reduce((sum, units) => sum + units, 0) / used.length;
    if (sellingDays >= 4 && recentPace >= 1.5 * average && recentPace - average >= 1) {
      // More selling days give the recent pace more say, up to three quarters.
      forecastDailyDemand = average + (recentPace - average) * 0.75 * (sellingDays / used.length);
      forecastBasis = 'recent-rise';
    }
  }
  // Shape only the daily sales view when independent selling days support a direction.
  // A dominant day can change the total estimate, but cannot establish a trend.
  const first = recentDailySales.slice(0, 3);
  const last = recentDailySales.slice(-3);
  const recentTotal = recentDailySales.reduce((sum, units) => sum + units, 0);
  const peakShare = recentTotal ? Math.max(...recentDailySales) / recentTotal : 0;
  const hasTrendEvidence = recentDailySales.length === 7
    && recentDailySales.filter(units => units > 0).length >= 4
    && first.some(units => units > 0) && last.some(units => units > 0)
    && peakShare < 0.4 && !spikeDominated;
  const firstMean = first.reduce((sum, units) => sum + units, 0) / 3;
  const lastMean = last.reduce((sum, units) => sum + units, 0) / 3;
  const relativeChange = firstMean + lastMean > 0 ? (lastMean - firstMean) / (firstMean + lastMean) : 0;
  const trendFactor = hasTrendEvidence && Math.abs(relativeChange) >= 0.1
    ? Math.max(-0.25, Math.min(0.25, relativeChange)) : 0;
  const dailyShapeReason = trendFactor ? 'Daily estimates reflect a modest recent sales direction for this SKU.'
    : recentDailySales.filter(units => units > 0).length < 4 ? 'Daily estimates stay level because fewer than four of the last seven completed days have recorded sales for this SKU.'
      : peakShare >= 0.4 || spikeDominated ? 'Daily estimates stay level because one sales day dominates the recent record; the spike does not establish a repeatable daily pattern.'
        : 'Daily estimates stay level because recent sales do not establish a clear direction.';
  // Strongest weekday over the last 4 weeks, reported only when it clearly stands out.
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const byWeekday = WEEKDAYS.map(() => []);
  for (let age = 0; age < Math.min(28, days); age += 1) {
    const day = shiftDay(end, -age);
    byWeekday[new Date(`${day}T00:00:00Z`).getUTCDay()].push(daily.get(day) || 0);
  }
  const weekdayMeans = byWeekday.map(list => (list.length ? list.reduce((sum, units) => sum + units, 0) / list.length : 0));
  const topDay = weekdayMeans.indexOf(Math.max(...weekdayMeans));
  const otherMeans = weekdayMeans.filter((_, index) => index !== topDay && byWeekday[index].length);
  const otherAverage = otherMeans.length ? otherMeans.reduce((sum, mean) => sum + mean, 0) / otherMeans.length : 0;
  // Both recent occurrences must beat the other days, so one unusually large sale cannot crown a weekday.
  const weekdayPattern = days >= 14 && byWeekday[topDay].length >= 2 && byWeekday[topDay].slice(0, 2).every(units => units > 0 && units >= 1.5 * otherAverage && units > Math.max(...otherMeans, 0))
    && otherMeans.length >= 4 && weekdayMeans[topDay] >= 1.5 * otherAverage && weekdayMeans[topDay] - otherAverage >= 1
    ? { day: WEEKDAYS[topDay], average: Math.round(weekdayMeans[topDay]), lastTwo: [byWeekday[topDay][1], byWeekday[topDay][0]],
      otherDaysLow: Math.round(Math.min(...otherMeans)), otherDaysHigh: Math.round(Math.max(...otherMeans)) }
    : null;
  // Day-of-week shape for the daily estimate: how each weekday usually compares with an average
  // day over the last 8 weeks. Very large days are capped so one sale cannot define a weekday, and
  // every factor is pulled toward 1 because eight occurrences are a small sample. With too little
  // selling history (sales on fewer than 16 of those days) the shape stays flat rather than inventing variation.
  const shapeWindow = Math.min(56, days);
  const shapeDays = WEEKDAYS.map(() => []);
  for (let age = 0; age < shapeWindow; age += 1) {
    const day = shiftDay(end, -age);
    shapeDays[new Date(`${day}T00:00:00Z`).getUTCDay()].push(daily.get(day) || 0);
  }
  const shapeAll = shapeDays.flat();
  const shapeMean = shapeAll.length ? shapeAll.reduce((sum, units) => sum + units, 0) / shapeAll.length : 0;
  const cap = Math.max(1, shapeMean * 4);
  const cappedMean = shapeAll.length ? shapeAll.reduce((sum, units) => sum + Math.min(units, cap), 0) / shapeAll.length : 0;
  const hasWeekdayShape = shapeWindow >= 28 && shapeAll.filter(units => units > 0).length >= 16 && cappedMean > 0;
  const weekdayFactors = hasWeekdayShape ? shapeDays.map((list) => {
    const mean = list.reduce((sum, units) => sum + Math.min(units, cap), 0) / list.length;
    return Number(((list.length * (mean / cappedMean) + 4) / (list.length + 4)).toFixed(4));
  }) : null;
  // Best and slowest weekday, from the same capped 8-week figures that shape the daily estimate,
  // so the summary card and the chart always name the same day.
  const shapeMeans = shapeDays.map(list => (list.length ? list.reduce((sum, units) => sum + Math.min(units, cap), 0) / list.length : 0));
  const bestIndex = shapeMeans.indexOf(Math.max(...shapeMeans));
  const slowIndex = shapeMeans.indexOf(Math.min(...shapeMeans));
  const weekdayStats = days >= 14
    ? { daysChecked: shapeWindow, sellingDays: shapeAll.filter(units => units > 0).length, ...(hasWeekdayShape ? {
      busiestDay: WEEKDAYS[bestIndex], busiestAverage: Math.round(shapeMeans[bestIndex] * 10) / 10,
      quietestDay: WEEKDAYS[slowIndex], quietestAverage: Math.round(shapeMeans[slowIndex] * 10) / 10 } : { tooFewSellingDays: true }) }
    : null;
  // The single biggest day of the last 7 days, named so the card can say when it happened.
  const peakAt = last7Peak > 0 ? recentDailySales.lastIndexOf(last7Peak) : -1;
  const last7PeakDay = peakAt >= 0 ? WEEKDAYS[new Date(`${historyDates[peakAt]}T00:00:00Z`).getUTCDay()] : null;
  const shapeReason = weekdayFactors && Math.max(...weekdayFactors) - Math.min(...weekdayFactors) >= 0.1
    ? 'Daily estimates follow how each day of the week usually sells for this product over the last 8 weeks.' : dailyShapeReason;
  return {
    historyDates, recentDailySales,
    historySummary: { startDate: start, endDate: end, observedDays: days, totalUnits: total, sellingDays: dates.length,
      last7Units, prior7Units, last7Peak, last7PeakDay, prior7Peak, weekdayPattern, weekdayStats, last30Units: recentUnits, recentSellingDays, recentPeak, spikeDominated,
      weightedDailyDemand: average, forecastDailyDemand, forecastBasis, recentPace, dailyVariance: variance, halfLifeDays: 30, trendFactor, weekdayFactors, dailyShapeReason: shapeReason,
      eligible: !exclusionReason, exclusionReason,
      availabilityNote: 'Zero-sale days may include stockouts; historical availability is not reconstructed. Today is excluded because it is incomplete.' }
  };
}

// seasonalFactors: optional, one factor per day after the history ends (see utils/seasonality.js). Without it,
// or for days it does not cover, every day counts as an ordinary day.
function sharedForecast(summary, stock, reorder, horizon, supply = {}, seasonalFactors = null) {
  const daily = summary.forecastDailyDemand ?? summary.weightedDailyDemand;
  const seasonal = (i) => (Array.isArray(seasonalFactors) && Number.isFinite(seasonalFactors[i]) ? seasonalFactors[i] : 1);
  const dayWeight = (days) => Array.from({ length: days }, (_, i) => seasonal(i)).reduce((sum, value) => sum + value, 0);
  const total = Math.round(daily * dayWeight(horizon));
  const lead = supply.leadTimeDays;
  const coverageDays = Math.max(horizon, lead || 0);
  const coverageDemand = Math.ceil(daily * dayWeight(coverageDays));
  const due = supply.dueUnits || 0;
  // A policy floor, not an invented confidence-based safety buffer.
  const target = Math.max(reorder, coverageDemand);
  const recommendedUnits = summary.eligible ? Math.max(0, Math.ceil(target - stock - due)) : null;
  const deviation = Math.sqrt(summary.dailyVariance * horizon);
  const probability = !summary.eligible || !deviation ? null
    : Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(1.702 * (stock - total) / deviation)))));
  const factor = Number.isFinite(summary.trendFactor) ? summary.trendFactor : 0;
  const center = (horizon - 1) / 2;
  const weekdays = Array.isArray(summary.weekdayFactors) && summary.weekdayFactors.length === 7 && summary.endDate ? summary.weekdayFactors : null;
  // Each day's share of the period total: the recent direction times the usual weight of its weekday.
  const weights = Array.from({ length: horizon }, (_, i) => {
    const position = center ? (i - center) / center : 0;
    const weekday = weekdays ? weekdays[new Date(`${shiftDay(summary.endDate, i + 1)}T00:00:00Z`).getUTCDay()] : 1;
    return Math.max(0, (1 + factor * position) * weekday * seasonal(i));
  });
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  const dailyForecast = !weightSum ? Array(horizon).fill(total / horizon)
    : weights.map(value => Number((total * value / weightSum).toFixed(6)));
  if ((factor || weekdays || seasonalFactors) && dailyForecast.length) {
    const remainder = total - dailyForecast.reduce((sum, value) => sum + value, 0);
    if (Math.abs(remainder) > 1e-9) dailyForecast[dailyForecast.length - 1] += remainder;
  }
  return { expectedTotal: total, dailyForecast, recommendedUnits,
    probability, coverageDays, coverageDemand, bufferUnits: Math.max(0, target - coverageDemand),
    volatilityScore: daily ? Math.round(Math.sqrt(summary.dailyVariance) / daily * 100) : null };
}

// Measured confidence: replay the same weighted-average method on past periods
// of the same length and score how close each estimate was to actual sales.
// Null when there is not enough history for even one past period.
function backtestConfidence(rows, createdAt, asOf, horizon) {
  const scores = [];
  let lastPeriod = null;
  for (let k = 1; k <= 4; k += 1) {
    const cutoff = shiftDay(asOf, -horizon * k);
    const past = summarizeHistory(rows, createdAt, cutoff).historySummary;
    if (past.observedDays < 7) break;
    const last = shiftDay(cutoff, horizon - 1);
    const actual = rows.reduce((sum, row) => row.day >= cutoff && row.day <= last && row.units > 0 ? sum + row.units : sum, 0);
    const estimate = (past.forecastDailyDemand ?? past.weightedDailyDemand) * horizon;
    const larger = Math.max(estimate, actual);
    scores.push(larger > 0 ? 1 - Math.abs(estimate - actual) / larger : 1);
    if (k === 1) lastPeriod = { estimate: Math.round(estimate), actual };
  }
  if (!scores.length) return null;
  const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return { confidence: Math.max(1, Math.min(99, Math.round(mean * 100))), periods: scores.length, periodDays: horizon, lastPeriod };
}

module.exports = { skuKey, businessDay, shiftDay, summarizeHistory, sharedForecast, backtestConfidence };
