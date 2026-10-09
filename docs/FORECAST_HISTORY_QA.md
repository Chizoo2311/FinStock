# All-history forecast verification (2026-10-08)

Supplement for FINSTOCK_STATE_QA_MATRIX.md. The matrix links this verification record.

## Scope and impact

Sales and Inventory insights read every active product and all completed-day sales by SKU from owner-scoped server records. Browser pagination, the report date filter and browser-supplied stock/history no longer determine forecasts. Reports share the same weighted daily demand, risk and replenishment calculation. No name fallback is used in this pipeline.

All history contributes to exponentially weighted demand (30-day half-life). Historical chart/export points show only the last 7 completed days. Current-day sales are excluded as incomplete, using Asia/Manila dates. Actual older imported sales are preserved without adding zero days before the observed product lifespan. The UI labels lifetime totals and weighted monthly demand.

Replenishment subtracts remaining quantities on dated open purchase orders due within coverage, after subtracting received quantities. Overdue/undated orders are displayed separately. Estimated lead time is the median of at least three completed orders for the SKU/supplier; otherwise unavailable. Risk uses current on-hand stock only, not guaranteed future receipts. Historical stock availability is not reconstructed. No backtesting or validated accuracy is claimed.

This is read-only: no stock, movements, sales, cash, receiving, audit, notification or permission records are mutated. Existing purchase-order write validation remains authoritative.

## States

- Success: all eligible products receive computed insights; up to 12 eligible priority products receive Gemini narratives. Both reports agree for the same source data and horizon. Details, chart, export and PO prefill use the computed quantity.
- Empty: no active products, excluded products and filter misses have distinct messages. Exclusions require more evidence: at least seven observed completed days, three selling days in the last 30 days, and no dominant recent sales day accounting for half or more of recent units.
- Error/recovery: source read failure rejects generation rather than silently substituting zero stock/receipts or browser data. Existing results remain on recoverable errors; retry is available. Gemini failures retain calculated fallback.
- Processing: existing asynchronous locks/loaders and cooldown handling remain.
- Edge: strict SKU isolation, product age, offline sale occurrence dates, incomplete/future dates, sparse/stale records, partial receiving, unknown lead time and duplicate clicks are accounted for. Memory snapshot version invalidates old-model results while retaining the thirty-minute navigation cache.

## Verification

Passed before final prompt/detail-label/cache-key cleanup:

- 40 server tests across demand history, authoritative inputs, insights generation, evidence and caveats.
- 4 client tests covering detail-model behavior and eligibility.
- Targeted client lint and production build.

Regressions cover all-history records beyond 90 days, recency weighting, no pre-creation padding, current/future day exclusion, sparse evidence, same-name/different-SKU isolation, remaining PO quantities, overdue receipts, owner scope, source failure and sales/inventory equality.

Final prompt/detail-label/cache-key cleanup passed targeted lint and the later production build; relevant server tests were rerun before push. Browser layout, live database/Gemini integration, large-catalog performance, and offline/session recovery were not manually tested. Existing bundle/import and Mongoose mock-timer warnings were observed.
