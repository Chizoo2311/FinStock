// Conservative evidence gate; thresholds describe sales velocity, never stock levels.
// Demand bands set by the owner: High 10 or more units a day, Medium 5 to under 10, Low under 5.
module.exports = function inventoryEvidence(item) {
  if (item.historySummary) {
    const summary = item.historySummary;
    if (!summary.eligible) return { demandLevel: 'Insufficient Data', riskLevel: 'Insufficient Data', probability: null,
      evidenceReason: summary.exclusionReason, forecastEvidence: summary.spikeDominated ? 'needs-review' : 'insufficient' };
    const daily = summary.forecastDailyDemand ?? summary.weightedDailyDemand;
    const probability = item.statisticalProbability;
    return { demandLevel: daily >= 10 ? 'High' : daily >= 5 ? 'Medium' : 'Low',
      riskLevel: item.currentStock < item.statisticalForecastDemand ? 'High' : probability >= 40 ? 'Moderate' : 'Low',
      probability, forecastEvidence: 'available', evidenceReason: `All ${summary.observedDays} completed days; recent sales carry greater weight. Risk excludes expected receipts and is unvalidated.` };
  }
  const history = item.recentDailySales;
  const ageDays = item.productCreatedAt ? (Date.now() - new Date(item.productCreatedAt).getTime()) / 86400000 : null;
  const valid = Array.isArray(history) && history.length >= 7
    && history.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)
    && (ageDays === null || (Number.isFinite(ageDays) && ageDays >= 7));
  const total = valid ? history.reduce((a, b) => a + b, 0) : 0;
  // All-zero histories cannot distinguish no demand from unavailable stock/missing observations.
  if (!valid || total === 0) return { demandLevel: 'Insufficient Data', riskLevel: 'Insufficient Data', probability: null,
    evidenceReason: 'At least 7 days of valid history with recorded sales are needed; zero sales alone do not establish demand.' };
  const daily = total / history.length;
  const demandLevel = daily >= 10 ? 'High' : daily >= 5 ? 'Medium' : 'Low';
  const stock = Number(item.currentStock ?? item.currentQty);
  const demand = Number(item.statisticalForecastDemand);
  const varies = history.some(n => n !== history[0]);
  const probability = varies && Number.isFinite(item.statisticalProbability) ? item.statisticalProbability : null;
  const riskLevel = !Number.isFinite(stock) || !Number.isFinite(demand) ? 'Insufficient Data'
    : stock < demand ? 'High' : probability >= 40 ? 'Moderate' : 'Low';
  return { demandLevel, riskLevel, probability,
    evidenceReason: `${daily.toFixed(2)} units/day across ${history.length} days. Demand bands: Low <5, Medium 5–<10, High ≥10 units/day. Risk compares stock with forecast demand; estimates exclude unconfirmed receipts.` };
};
