// Shared, auditable demand model for Sales and Inventory reports.
// Forecasts describe recorded sales, not unobserved customer demand.
const round = value => Math.round(value * 100) / 100;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const predict = (history, horizon, method) => {
  const average = mean(history);
  if (method === 'mean') return Array(horizon).fill(round(average));
  let level = history[0], trend = 0;
  for (let i = 1; i < history.length; i++) {
    const previous = level;
    level = .3 * history[i] + .7 * (level + .9 * trend);
    trend = .2 * (level - previous) + .8 * .9 * trend;
  }
  return Array.from({ length: horizon }, (_, i) => {
    const dampedSteps = .9 * (1 - .9 ** (i + 1)) / (1 - .9);
    return round(Math.max(0, level + dampedSteps * trend));
  });
};
const backtest = (history, horizon, method) => {
  let error = 0, actual = 0, observations = 0, windows = 0;
  // Non-overlapping holdouts; every prediction uses only earlier observations.
  for (let end = history.length; end - horizon >= 14 && windows < 4; end -= horizon) {
    const split = end - horizon;
    const forecast = predict(history.slice(0, split), horizon, method);
    history.slice(split, end).forEach((value, i) => {
      error += Math.abs(value - forecast[i]); actual += value; observations++;
    });
    windows++;
  }
  return { windows, observations, mae: observations ? round(error / observations) : null,
    wape: actual > 0 ? round(error / actual * 100) : null };
};
const generateSalesTrend = (historicalSales, forecastHorizon) => {
  const history = Array.isArray(historicalSales) ? historicalSales : [];
  const valid = history.every(value => Number.isFinite(value) && value >= 0);
  const saleDays = history.filter(value => value > 0).length;
  const historyDays = history.length;
  const status = !valid || historyDays < 14 ? 'insufficient' : !saleDays ? 'no-sales' : historyDays < 28 || saleDays < 7 ? 'limited' : 'available';
  const quality = { status, historyDays, saleDays, label: status === 'insufficient' ? 'Insufficient history' : status === 'no-sales' ? 'No recorded sales' : status === 'limited' ? 'Limited history' : 'History available' };
  if (status === 'insufficient' || status === 'no-sales') return { trendArray: [], expectedTotal: null, trajectory: 'unavailable', method: 'unavailable', quality, validation: { windows: 0, observations: 0, mae: null, wape: null } };
  const baseline = backtest(history, forecastHorizon, 'mean');
  const trendTest = backtest(history, forecastHorizon, 'damped');
  // Prefer the simpler mean unless the trend improves held-out absolute error.
  const method = baseline.windows >= 2 && trendTest.mae < baseline.mae * .95 ? 'damped' : 'mean';
  const trendArray = predict(history, forecastHorizon, method);
  const half = Math.min(7, Math.floor(history.length / 2));
  const recent = mean(history.slice(-half));
  const previous = mean(history.slice(-half * 2, -half));
  const change = previous > 0 ? round((recent - previous) / previous * 100) : null;
  return { trendArray, expectedTotal: round(trendArray.reduce((sum, value) => sum + value, 0)),
    trajectory: previous === 0 && recent > 0 ? 'upward' : change > 10 ? 'upward' : change < -10 ? 'downward' : 'stable',
    recentWeeklyUnits: round(recent * half), previousWeeklyUnits: round(previous * half), changePercent: change,
    method: method === 'mean' ? 'Historical daily average' : 'Damped trend smoothing', quality,
    validation: method === 'mean' ? baseline : trendTest };
};
const calculateInventoryRisk = (history, currentStock, horizon) => {
  const stats = generateSalesTrend(history, horizon);
  const demand = stats.expectedTotal;
  const average = history?.length ? mean(history) : 0;
  const deviation = history?.length ? Math.sqrt(mean(history.map(value => (value - average) ** 2))) : 0;
  // Coverage categories are scenario checks, not calibrated probabilities.
  return { forecastDemand: demand, probability: null,
    riskLevel: demand === null ? 'Unknown' : currentStock <= 0 || currentStock < demand ? 'High' : currentStock < demand * 1.1 ? 'Medium' : 'Low',
    coverageDays: demand > 0 ? round(currentStock / (demand / horizon)) : null,
    volatilityScore: average > 0 ? round(deviation / average * 100) : null };
};
module.exports = { generateSalesTrend, calculateInventoryRisk };
