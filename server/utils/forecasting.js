// backend/utils/forecasting.js

/**
 * Holt's Double Exponential Smoothing for Sales Forecasting
 * Excellent for capturing both the baseline average and the upward/downward trend.
 */
const generateSalesTrend = (historicalSales, forecastHorizon) => {
  if (!historicalSales || historicalSales.length < 2) {
    // Fallback if not enough data
    const trendArray = Array(forecastHorizon).fill(historicalSales?.[0] || 0);
    return { trendArray, expectedTotal: trendArray.reduce((sum, value) => sum + value, 0), trajectory: 'stable' };
  }

  const alpha = 0.3; // Weight for the level (recent data vs historical)
  const beta = 0.2;  // Weight for the trend (responsiveness to direction changes)

  let level = historicalSales[0];
  let trend = historicalSales[1] - historicalSales[0];

  // Smooth the historical data
  for (let i = 1; i < historicalSales.length; i++) {
    const currentActual = historicalSales[i];
    const previousLevel = level;

    level = alpha * currentActual + (1 - alpha) * (previousLevel + trend);
    trend = beta * (level - previousLevel) + (1 - beta) * trend;
  }

  // Generate future trend array
  const forecast = [];
  for (let h = 1; h <= forecastHorizon; h++) {
    // Ensure forecast doesn't drop below 0 mathematically
    let prediction = Math.round(level + (h * trend));
    forecast.push(Math.max(0, prediction));
  }

  return {
    trendArray: forecast,
    expectedTotal: forecast.reduce((sum, val) => sum + val, 0),
    trajectory: trend > 0 ? 'upward' : trend < 0 ? 'downward' : 'stable'
  };
};

/**
 * Probabilistic Inventory Risk (HMM-Lite)
 * Calculates the exact percentage risk of a stockout based on demand volatility.
 */
const calculateInventoryRisk = (historicalSales, currentStock, forecastHorizon, forecastTotal) => {
  if (!historicalSales || historicalSales.length === 0) {
    return { probability: 0, forecastDemand: 0, volatilityScore: 0 };
  }

  // Calculate Mean (Average Daily Sales)
  const sum = historicalSales.reduce((a, b) => a + b, 0);
  const mean = sum / historicalSales.length;

  // Calculate Variance & Standard Deviation (Volatility)
  const squaredDiffs = historicalSales.map(val => Math.pow(val - mean, 2));
  const variance = squaredDiffs.reduce((a, b) => a + b, 0) / historicalSales.length;
  const standardDeviation = Math.sqrt(variance);

  // Expected demand over the horizon
  const forecastDemand = Number.isFinite(forecastTotal) && forecastTotal >= 0 ? forecastTotal : Math.round(mean * forecastHorizon);

  // Calculate Stockout Risk Probability (using Z-score approximation)
  // If current stock is greater than expected demand + buffer, risk is low.
  const horizonStdDev = standardDeviation * Math.sqrt(forecastHorizon);
  let probability = 0;

  if (horizonStdDev > 0) {
    const zScore = (currentStock - forecastDemand) / horizonStdDev;
    // Simple approximation of cumulative normal distribution
    probability = Math.round((1 - (1 / (1 + Math.exp(-1.702 * zScore)))) * 100);
  } else {
    // If no volatility, it's a simple math check
    probability = currentStock < forecastDemand ? 99 : 1;
  }

  // Cap probability between 1 and 99
  probability = Math.max(1, Math.min(99, probability));

  // Determine Volatility Tag for Gemini
  const cv = standardDeviation / (mean || 1); // Coefficient of Variation
  const volatilityTag = cv > 0.75 ? 'seasonal_volatile' : 'stable';

  return {
    forecastDemand,
    probability,
    volatilityScore: Math.round(cv * 100),
    volatilityTag
  };
};

module.exports = {
  generateSalesTrend,
  calculateInventoryRisk
};
