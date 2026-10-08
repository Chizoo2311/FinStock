export function insightExclusionReason(item) {
  if (item.historySummary) return item.historySummary.eligible ? null : item.historySummary.exclusionReason || 'Insufficient sales history';
  const history = item.recentDailySales;
  if (!Array.isArray(history) || !history.length) return 'No sales history';
  if (history.every(value => value === 0)) return 'No recorded sales in the analyzed period';
  if (item.spikeDominated || item.forecastEvidence === 'needs-review') return 'Needs review: one sales day dominates the history';
  if (item.requiresVerification || item.forecastEvidence === 'insufficient' || item.demandLevel === 'Insufficient Data'
    || history.length < 7 || history.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) return 'Insufficient valid sales history';
  return null;
}
