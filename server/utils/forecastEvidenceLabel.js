module.exports = function forecastEvidenceLabel(summary) {
  if (!summary?.eligible) return { label: 'Insufficient data', reason: summary?.exclusionReason || 'Sales history is insufficient for this forecast.' };
  if (summary.spikeDominated) return { label: 'Limited evidence', reason: `Sales occurred on ${summary.recentSellingDays} days in the last 30 days, but one day accounts for at least half of recent units. Verify whether that demand repeats. Forecast accuracy has not been measured.` };
  if (summary.observedDays >= 60 && summary.recentSellingDays >= 15) return { label: 'Strong sales history', reason: `${summary.observedDays} completed days observed with sales on ${summary.recentSellingDays} of the last 30 days. This describes available evidence, not forecast accuracy; accuracy has not been measured.` };
  if (summary.observedDays >= 30 && summary.recentSellingDays >= 8) return { label: 'Moderate evidence', reason: `${summary.observedDays} completed days observed with sales on ${summary.recentSellingDays} of the last 30 days. Forecast accuracy has not been measured.` };
  return { label: 'Limited evidence', reason: `${summary.observedDays} completed days observed with sales on ${summary.recentSellingDays} of the last 30 days. Forecast accuracy has not been measured.` };
};
