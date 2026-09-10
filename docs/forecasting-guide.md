# Forecasting Guide

This document explains how forecasting works in FinStock. It covers two main flows:

- `Sales Forecast / Insights`
- `Inventory Forecast / Insights`

Both flows follow the same general pattern: historical data is collected, a local statistical calculation is performed, and Gemini may enrich the result with a readable narrative and recommendations.

## Overview

### 1. Sales forecasting

Sales forecasting estimates expected product demand based on recent sales history.

Flow:

1. Completed sales are retrieved.
2. Product line items and recent daily sales history are collected.
3. A statistical forecast is calculated using Holt's Double Exponential Smoothing.
4. The result is sent to Gemini to produce a natural-language summary, narrative, and recommendation.
5. If Gemini is unavailable, a local fallback is used.

### 2. Inventory forecasting

Inventory forecasting focuses on stockout risk.

Flow:

1. Current stock and recent sales patterns are retrieved.
2. Forecast demand and risk probability are calculated using a standard-deviation-based approach.
3. A demand level and recommended action are returned.
4. Gemini enriches the result when available.

## Sales Forecast Logic

### Core file

- `server/utils/forecasting.js`

### Algorithm

`generateSalesTrend()` creates a future demand trend.

It:

- Uses an array of historical sales.
- Applies Holt's Double Exponential Smoothing.
- Returns:
  - `trendArray`: forecast for each day
  - `expectedTotal`: total forecasted units across the forecast horizon
  - `trajectory`: `upward`, `downward`, or `stable`

### Formula behavior

The calculation uses two smoothing factors:

- `alpha = 0.3` for the level
- `beta = 0.2` for the trend

When historical data is limited:

- If there are fewer than two data points, the available value is repeated for the forecast horizon.

### Sales threshold rules

In `server/routes/insights.js`, the demand level is based on `expectedTotal`:

- `High` when `expectedTotal >= horizon * 5`
- `Medium` when `expectedTotal >= horizon * 2`
- `Low` when it is below `horizon * 2`

### Sales response shape

The endpoint returns JSON with a structure similar to this:

```json
{
  "forecastDays": 7,
  "summary": "....",
  "items": [
    {
      "productId": "....",
      "productName": "....",
      "sku": "....",
      "demandLevel": "High",
      "urgencyLabel": "Prepare stock",
      "narrative": "....",
      "recommendation": "....",
      "expectedTotal": 120,
      "recommendedUnits": 25,
      "bufferUnits": 12,
      "rangeLow": 15,
      "rangeHigh": 22,
      "trend": [16, 17, 18, 19, 20, 21, 22]
    }
  ],
  "source": "gemini"
}
```

## Inventory Forecast Logic

### Core file

- `server/utils/forecasting.js`

### Algorithm

`calculateInventoryRisk()` estimates the probability of a stockout.

It:

- Calculates average daily sales from historical data.
- Calculates variance and standard deviation.
- Estimates forecast demand using:
  - `forecastDemand = mean * horizon`
- Estimates stockout probability using a Z-score-style approximation.
- Creates a volatility tag:
  - `seasonal_volatile` when the coefficient of variation is high
  - `stable` otherwise

### Inventory threshold rules

In `server/routes/insights.js`, the demand level is based on `probability`:

- `High` when `probability >= 70`
- `Medium` when `probability >= 35`
- `Low` when it is below `35`

### Inventory response shape

```json
{
  "forecastDays": 14,
  "summary": "....",
  "items": [
    {
      "productId": "....",
      "productName": "....",
      "sku": "....",
      "demandLevel": "Medium",
      "urgencyLabel": "Review stock",
      "narrative": "....",
      "recommendation": "....",
      "forecastDemand": 42,
      "probability": 61,
      "recommendedUnits": 10,
      "bufferUnits": 6,
      "rangeLow": 3,
      "rangeHigh": 8,
      "trend": []
    }
  ],
  "source": "local-fallback"
}
```

## API Endpoints

### Sales insights

- `POST /insights/generate`

Request body:

```json
{
  "horizon": 7,
  "type": "sales",
  "reportData": []
}
```

### Inventory insights

- `POST /insights/generate`

Request body:

```json
{
  "horizon": 14,
  "type": "inventory",
  "reportData": []
}
```

### Client-side wrappers

- `client/src/services/api.js`

Relevant methods:

- `salesAPI.getForecast()`
- `salesAPI.generateForecast()`
- `inventoryReportAPI.getForecast()`
- `inventoryReportAPI.generateForecast()`

## Data Flow

### Sales report page

File:

- `client/src/pages/owner/Sales/SalesReport.jsx`

What happens:

1. Completed sales are retrieved.
2. `insightRows` are created for each product.
3. The rows are sent to `insightsAPI.generate()`.
4. The response is post-processed for display in the UI.

### Inventory report page

The inventory report page follows the same general process:

1. Inventory report data is retrieved.
2. The data is sent to the forecast endpoint.
3. The result is rendered as cards, charts, and recommendations.

## Fallback Behavior

When Gemini is unavailable:

- The local statistical forecast continues to work.
- The response contains `source: "local-fallback"`.
- The narrative and recommendation are generated from the computed metrics.

When data is missing or invalid:

- The system may return an empty result.
- The UI may show an error such as:
  - no completed sales
  - no product line items
  - failed to generate insights

## Environment Variables

The following environment variables affect forecasting behavior:

- `GEMINI_API_KEY`
- `GEMINI_REQUEST_TIMEOUT_MS`
- `FORECAST_CACHE_TTL_MS`

## Notes for Maintainers

- The sales forecast depends only on completed sales.
- The inventory forecast depends on current stock and historical sales patterns.
- Computed metrics should not be changed when enriching the output with AI-generated text.
- Gemini should be used for wording and recommendations, not to overwrite the core mathematical calculations.

## Quick Summary

- Sales forecast = Holt's trend forecasting
- Inventory forecast = stockout risk estimation
- Gemini = narrative and recommendation enrichment
- Local fallback = remains available when the AI service is unavailable
  