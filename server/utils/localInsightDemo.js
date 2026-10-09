const { skuKey, shiftDay, summarizeHistory, sharedForecast } = require('./demandHistory');

const enabled = () => process.env.NODE_ENV !== 'production'
  && !process.env.VERCEL
  && process.env.FINSTOCK_LOCAL_INSIGHT_DEMO === 'floor-drain';

function applyLocalInsightDemo(items, horizon) {
  if (!enabled()) return items;
  return items.map(item => {
    if (skuKey(item.sku) !== '379-2F') return item;
    const asOf = item.forecastStartDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf || '')) return item;
    const units = [
      ...Array.from({ length: 23 }, (_, index) => 8 + Math.floor(index / 4)),
      12, 18, 24, 30, 36, 42, 48
    ];
    const rows = units.map((quantity, index) => ({ day: shiftDay(asOf, index - units.length), units: quantity }));
    const history = summarizeHistory(rows, item.productCreatedAt, asOf);
    return {
      ...item, ...history, demoForecast: true,
      sharedDemand: sharedForecast(history.historySummary, item.currentStock, item.reorderLevel, horizon, item.supply),
      forecastMethod: 'LOCAL DEMO: synthetic FLOOR DRAIN sales; no POS, stock, cash or report records changed'
    };
  });
}

module.exports = applyLocalInsightDemo;
