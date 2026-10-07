const { generateSalesTrend, calculateInventoryRisk } = require('./forecasting');
const { shiftDay } = require('./insightData');
const n = value => Number(value).toLocaleString('en-PH', { maximumFractionDigits: 2 });

function analyzeProduct(row, type, horizon) {
  const history = row.recentDailySales;
  const stats = generateSalesTrend(history, horizon);
  const risk = calculateInventoryRisk(history, row.currentStock, horizon);
  const demand = stats.expectedTotal;
  const pending = row.pendingPurchaseOrderQty;
  const bufferUnits = demand === null ? 0 : Math.ceil(demand * .1);
  const targetStock = demand === null ? null : Math.max(row.reorderLevel, Math.ceil(demand + bufferUnits));
  // Subtract all open orders to avoid duplicate procurement; their arrival is not guaranteed.
  const recommendedUnits = targetStock === null ? 0 : Math.max(0, targetStock - row.currentStock - pending);
  const riskLevel = demand === null ? 'Unknown' : row.currentStock < row.reorderLevel && risk.riskLevel === 'Low' ? 'Medium' : risk.riskLevel;
  const daily = demand === null ? null : demand / horizon;
  const demandLevel = daily === null ? 'Unknown' : daily >= 5 ? 'High' : daily >= 2 ? 'Medium' : 'Low';
  const observed = history.reduce((sum, value) => sum + value, 0);
  const basis = `${n(observed)} units were recorded across ${history.length} complete days; ${stats.quality.saleDays} days had sales.`;
  const comparison = stats.recentWeeklyUnits === undefined ? 'A weekly comparison is not available yet.'
    : `The latest week recorded ${n(stats.recentWeeklyUnits)} units versus ${n(stats.previousWeeklyUnits)} in the preceding week${stats.changePercent === null ? '; a percentage change cannot be calculated from a zero baseline' : ` (${stats.changePercent > 0 ? '+' : ''}${n(stats.changePercent)}%)`}.`;
  const forecastText = demand === null
    ? `${stats.quality.label}. A demand estimate is withheld; zero recorded sales alone does not prove zero customer demand.`
    : `The ${stats.method.toLowerCase()} model projects ${n(demand)} units over ${horizon} days. This is an estimate of recorded sales, not a guarantee of customer demand.`;
  const stockText = `Current stock is ${n(row.currentStock)} units; the reorder point is ${n(row.reorderLevel)}. ${n(pending)} units remain on open purchase orders.`;
  const coverageText = risk.coverageDays === null ? 'Stock coverage cannot be estimated without a positive forecast.'
    : `On-hand stock covers approximately ${n(risk.coverageDays)} days at the projected average. Incoming stock is excluded from this coverage check until received.`;
  const orderText = demand === null
    ? 'Do not create a forecast-based order yet. Verify sales recording and physical stock; review the reorder point manually.'
    : recommendedUnits > 0
      ? `Review an order of ${n(recommendedUnits)} units: target ${n(targetStock)} minus on-hand ${n(row.currentStock)} minus open orders ${n(pending)}. The target uses the higher of the reorder point or forecast plus a 10% planning buffer.`
      : `No additional order is suggested: on-hand stock and open orders cover the ${n(targetStock)}-unit target. Confirm arrival dates before relying on pending stock.`;
  const forecastEndDate = shiftDay(row.forecastStartDate, horizon - 1);
  const uncertainIncoming = row.incomingOrders.filter(order => !order.expectedDate || order.expectedDate < row.forecastStartDate || order.expectedDate > forecastEndDate);
  const incomingText = pending > 0
    ? `Confirm the ${n(pending)} pending units before ordering again. ${uncertainIncoming.length ? 'Some orders are overdue, undated or scheduled beyond this forecast; follow up with the supplier.' : 'Scheduled dates do not guarantee arrival before a shortage; check the earliest delivery.'}`
    : 'Confirm supplier lead time and price before ordering; delivery lead time is not modeled.';
  const salesAction = demand === null ? 'Review sales recording and availability before planning a promotion or sales target.'
    : stats.trajectory === 'downward' ? 'Review the recent sales decline and availability before increasing stock or running a promotion. The records do not establish its cause.'
      : stats.trajectory === 'upward' ? 'Check product availability against the sales projection and compare the next week of actual sales before raising the sales target.'
        : 'Use the projection as a planning baseline and compare actual weekly sales before changing price, promotions or stock targets.';
  const narrative = type === 'sales' ? `${basis} ${comparison}` : `${stockText} ${coverageText}`;
  const recommendation = type === 'sales' ? salesAction : orderText;
  const nextSteps = type === 'sales'
    ? [salesAction, demand === null ? 'Collect at least 14 complete days of sales history and check days without sales.' : `${forecastText} Revenue shown uses the current catalog price, before discounts and returns; it is not profit.`, 'Regenerate after more completed sales days. Compare observed results with this dated snapshot; investigate differences before taking action.']
    : [orderText, incomingText, 'Verify physical stock and compare actual sales after receiving. Recalculate before submitting a purchase order if stock or open orders have changed.'];
  return { ...row, type, forecastDays: horizon, forecastEndDate,
    forecastDates: Array.from({ length: horizon }, (_, index) => shiftDay(row.forecastStartDate, index)),
    expectedTotal: demand, forecastDemand: demand, trend: stats.trendArray,
    trajectory: stats.trajectory, quality: stats.quality, validation: stats.validation, method: stats.method,
    expectedRevenue: demand !== null && row.price !== null ? Math.round(demand * row.price * 100) / 100 : null,
    rangeLow: stats.trendArray.length ? Math.min(...stats.trendArray) : null,
    rangeHigh: stats.trendArray.length ? Math.max(...stats.trendArray) : null,
    probability: null, stockoutProbability: null, riskLevel, coverageDays: risk.coverageDays,
    volatilityScore: risk.volatilityScore, demandLevel: type === 'sales' ? demandLevel : riskLevel,
    urgencyLabel: type === 'sales' ? stats.quality.label : demand === null ? 'Review data' : riskLevel === 'High' ? 'Review shortage' : recommendedUnits > 0 ? 'Review replenishment' : 'Monitor stock',
    recommendedUnits, suggestedReorderQty: recommendedUnits, bufferUnits, targetStock,
    narrative, recommendation, nextSteps, forecastExplanation: forecastText, coverageExplanation: coverageText,
    evidence: basis, comparison, narrativeSource: 'computed',
    // AI may choose the lead explanation, but cannot invent facts or change quantities.
    narrativeOptions: [narrative, `${forecastText} ${type === 'sales' ? comparison : stockText}`],
    limitation: 'Uses recorded fulfilled-sale quantities, including original sales later returned; replacement issues are excluded. Missing or unsynced sales, stockouts, promotions and seasonality are not modeled.'
  };
}
module.exports = { analyzeProduct };
