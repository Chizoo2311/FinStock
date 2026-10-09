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
  let recentUnits = 0, recentPeak = 0, recentSellingDays = 0, last7Units = 0;
  for (const [day, units] of daily) {
    const age = Math.round((Date.parse(end) - Date.parse(day)) / DAY);
    const weight = Math.pow(decay, age);
    total += units;
    weighted += units * weight;
    weightedSquares += units * units * weight;
    if (age < 30) { recentUnits += units; recentPeak = Math.max(recentPeak, units); recentSellingDays += 1; }
    if (age < 7) last7Units += units;
  }
  const average = weightSum ? weighted / weightSum : 0;
  const variance = weightSum ? Math.max(0, weightedSquares / weightSum - average * average) : 0;
  const spikeDominated = recentUnits > 0 && recentPeak / recentUnits >= 0.5;
  const exclusionReason = !total ? 'No sales history in completed days'
    : days < 7 ? 'Insufficient history: fewer than 7 completed days'
    : recentSellingDays < 3 ? 'Insufficient recurring sales: fewer than 3 selling days in the last 30 days' : null;
  const historyDates = Array.from({ length: Math.min(7, days) }, (_, i) => shiftDay(end, i - Math.min(7, days) + 1));
  const recentDailySales = historyDates.map(day => daily.get(day) || 0);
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
  return {
    historyDates, recentDailySales,
    historySummary: { startDate: start, endDate: end, observedDays: days, totalUnits: total, sellingDays: dates.length,
      last7Units, last30Units: recentUnits, recentSellingDays, recentPeak, spikeDominated,
      weightedDailyDemand: average, dailyVariance: variance, halfLifeDays: 30, trendFactor, dailyShapeReason,
      eligible: !exclusionReason, exclusionReason,
      availabilityNote: 'Zero-sale days may include stockouts; historical availability is not reconstructed. Today is excluded because it is incomplete.' }
  };
}

function sharedForecast(summary, stock, reorder, horizon, supply = {}) {
  const daily = summary.weightedDailyDemand;
  const total = Math.round(daily * horizon);
  const lead = supply.leadTimeDays;
  const coverageDays = Math.max(horizon, lead || 0);
  const coverageDemand = Math.ceil(daily * coverageDays);
  const due = supply.dueUnits || 0;
  // A policy floor, not an invented confidence-based safety buffer.
  const target = Math.max(reorder, coverageDemand);
  const recommendedUnits = summary.eligible ? Math.max(0, Math.ceil(target - stock - due)) : null;
  const deviation = Math.sqrt(summary.dailyVariance * horizon);
  const probability = !summary.eligible || !deviation ? null
    : Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(1.702 * (stock - total) / deviation)))));
  const factor = Number.isFinite(summary.trendFactor) ? summary.trendFactor : 0;
  const center = (horizon - 1) / 2;
  const dailyForecast = !factor ? Array(horizon).fill(total / horizon) : Array.from({ length: horizon }, (_, i) => {
    const position = center ? (i - center) / center : 0;
    return Number(((total / horizon) * (1 + factor * position)).toFixed(6));
  });
  if (factor && dailyForecast.length) {
    const remainder = total - dailyForecast.reduce((sum, value) => sum + value, 0);
    if (Math.abs(remainder) > 1e-9) dailyForecast[dailyForecast.length - 1] += remainder;
  }
  return { expectedTotal: total, dailyForecast, recommendedUnits,
    probability, coverageDays, coverageDemand, bufferUnits: Math.max(0, target - coverageDemand),
    volatilityScore: daily ? Math.round(Math.sqrt(summary.dailyVariance) / daily * 100) : null };
}

module.exports = { skuKey, businessDay, shiftDay, summarizeHistory, sharedForecast };
