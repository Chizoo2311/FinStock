// Operational concentration check, not a statistical outlier or accuracy test.
module.exports = function forecastCaveats(item) {
  if (item.historySummary) {
    const summary = item.historySummary;
    return { spikeDominated: summary.spikeDominated && !summary.eligible, requiresVerification: !summary.eligible,
      provisionalForecast: Boolean(summary.spikeDominated && summary.eligible),
      evidenceWarning: summary.exclusionReason || (summary.spikeDominated ? `One day accounts for ${Math.round(summary.recentPeak / summary.last30Units * 100)}% of recent sales. This provisional forecast includes that spike; verify whether it will recur before ordering.` : null),
      verificationAction: !summary.eligible ? `${summary.exclusionReason}. Verify sales and stock availability before forecasting or ordering.` : null,
      riskCaveat: 'On-hand stock risk estimate; accuracy is not validated. Expected receipts are not guaranteed and historical availability is not reconstructed.' };
  }
  const history = item.recentDailySales;
  const valid = Array.isArray(history) && history.length > 0 && history.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0);
  const total = valid ? history.reduce((sum, n) => sum + n, 0) : 0;
  const peak = valid ? Math.max(...history) : 0;
  const spike = valid && history.length >= 7 && total > 0 && peak / total >= 0.5;
  const weak = !valid || history.length < 7 || total === 0 || item.demandLevel === 'Insufficient Data' || item.forecastEvidence === 'insufficient';
  const warning = spike ? `One day accounts for ${Math.round(peak / total * 100)}% of recorded units (${peak} of ${total}). This concentration can raise the forecast; recurring demand is not established by that day alone.`
    : weak ? 'Available history does not adequately establish recurring demand. Verify recorded sales and stock availability before relying on the forecast.' : null;
  const quantity = Number(item.recommendedUnits ?? item.suggestedReorderQty);
  return { spikeDominated: spike, requiresVerification: spike || weak, evidenceWarning: warning,
    verificationAction: spike || weak ? `Verify ${spike ? 'the transactions behind the peak sales day and whether demand repeats' : 'sales history and stock availability'} before ordering from this forecast.${Number.isFinite(quantity) && quantity > 0 ? ` The suggested ${quantity} units are provisional; review pending receipts and reorder policy first.` : ''}` : null,
    riskCaveat: `Stockout risk is an estimate; its accuracy has not been validated.${spike ? ' The concentrated sales spike may also distort this estimate.' : weak ? ' Limited sales evidence makes this estimate uncertain.' : ''}` };
};
