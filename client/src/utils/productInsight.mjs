const numeric = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
export const insightNumber = (value) => numeric(value) === null ? 'Not available' : Number(value).toLocaleString('en-PH', { maximumFractionDigits: 2 });
export const insightMoney = (value) => numeric(value) === null ? 'Not available' : Number(value).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
export const insightDailyUnits = (value) => {
  const estimate = numeric(value);
  if (estimate === null) return 'Not available';
  if (estimate === 0) return '0 units (estimate)';
  if (estimate > 0 && estimate < 0.5) return 'Less than 1 unit (estimate)';
  return `About ${Math.round(estimate).toLocaleString('en-PH')} ${Math.round(estimate) === 1 ? 'unit' : 'units'} (estimate)`;
};

// One snapshot supplies the chart, detail rows and both export formats.
export function productInsight(insight, product, type, days) {
  const horizon = Math.min(30, Math.max(1, Number(days) || 7));
  const history = Array.isArray(insight.recentDailySales) ? insight.recentDailySales.slice(-7).map(numeric) : [];
  const enoughHistory = !(['insufficient', 'needs-review'].includes(insight.forecastEvidence) || (type === 'inventory' && insight.demandLevel === 'Insufficient Data')) && history.length >= 2 && history.every(value => value !== null && value >= 0);
  const demand = enoughHistory ? numeric(type === 'sales' ? insight.expectedTotal : insight.forecastDemand) : null;
  const stock = numeric(insight.currentStock ?? product?.stock ?? product?.currentQty);
  const cost = numeric(insight.cost ?? product?.cost);
  const quantity = insight.spikeDominated ? null : numeric(insight.recommendedUnits ?? insight.suggestedReorderQty);
  const daily = demand === null ? null : demand / horizon;
  const trend = Array.isArray(insight.trend) && insight.trend.length === horizon ? insight.trend.map(numeric) : Array(horizon).fill(daily);
  const generated = insight.forecastGeneratedAt ? new Date(insight.forecastGeneratedAt) : null;
  const businessDate = generated && !Number.isNaN(generated.getTime()) ? generated.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : null;
  const forecastDates = Array.from({ length: horizon }, (_, index) => {
    if (!businessDate) return `D${index + 1}`;
    const date = new Date(`${businessDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index + 1);
    if (insight.forecastStartDate) return new Date(Date.parse(`${insight.forecastStartDate}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10);
    return date.toISOString().slice(0, 10);
  });
  const points = [...history.map((value, index) => ({ day: insight.historyDates?.slice(-7)?.[index] || `H${index + 1}`, historical: value, forecast: null })), ...trend.map((value, index) => ({ day: forecastDates[index], historical: null, forecast: enoughHistory ? value : null }))];
  if (insight.spikeDominated) points.splice(history.length);
  const average = enoughHistory ? (insight.historySummary?.weightedDailyDemand ?? history.reduce((sum, value) => sum + value, 0) / history.length) : null;
  return { horizon, history, enoughHistory, demand, stock, cost, quantity, daily, points, forecastDates,
    risk: enoughHistory ? numeric(type === 'inventory' ? insight.probability : insight.stockoutProbability) : null,
    monthly: average === null ? null : average * 30,
    coverage: daily > 0 && stock !== null ? stock / daily : null,
    reorder: numeric(insight.reorderLevel ?? product?.reorderLevel),
    supplier: insight.supplier || product?.supplierName || product?.supplier || 'Not recorded',
    category: insight.category || product?.category || 'Not recorded',
    volatility: numeric(insight.volatilityScore),
    orderValue: quantity === null || cost === null ? null : quantity * cost };
}
