# Refactoring plan

Order is by risk to the business first, then by effort. Each step is one reviewable change with its own tests, and needs the owner's approval before it starts. Nothing here changes production data; the two index migrations are run by the owner after a backup.

## Done in this audit

| Group | What | Rollback |
|---|---|---|
| 1 Cleanup | Removed verified unused files, code, Tailwind tooling, server `axios` (UNUSED_CODE_REPORT.md). | `git checkout <commit before> -- <path>` for any file; `npm install` restores packages from the previous `package.json`. |
| 2 Lint | Client ESLint covers `.mjs`; server ESLint added; fixed the inventory AI wording guard (B-03). | Revert `client/eslint.config.js`, `server/eslint.config.js`, `server/package.json`. The B-03 fix should not be rolled back. |
| 3 Cash adjustment index | Partial index in `server/models/CashAdjustment.js` + migration script. | Restore the old index line; on a database already migrated, drop `unique_cash_adjustment_request` (the old index could not be built where adjustments without an id exist anyway). |
| 4 Pricing parity | Test that the browser and server pricing agree. | Test only. |
| 5 Dashboard movements | Dashboard reads movements from yesterday on. | Revert `client/src/pages/app/dashboard/Dashboard.jsx` (two lines). |
| 6 Images | Smaller storefront photo and logo. | Restore the two files from git. |
| 7 Shared default route | `client/src/utils/defaultRoute.js`. | Revert `App.jsx`, `Login.jsx`, remove the util. |
| 8 Sales Reports by period | Opens on Last 30 days; reads the chosen period plus the previous one; `GET /api/sales?includeReplacementHistory=true`. | Revert `SalesReports.jsx`, `hooks/useCachedQuery.js` (one added field), and the parameter in `routes/sales.js` / `salesController.js` (unused when absent). |
| — | SKU per business (earlier in the same session), escapeRegex/roundCurrency reuse. | See DATABASE_OPTIMIZATION.md for the index. |
| Tried, reverted | Lazy-loaded screens (FRONTEND_OPTIMIZATION.md F-01). | Already reverted; CSS byte-identical to before. |

## Next steps

| Step | Severity | Change | Why first | Possible regressions | Tests required |
|---|---|---|---|---|---|
| 0 | HIGH | Owner runs the two index migrations on Atlas (check first, backup, then `--apply`). | Without them the old SKU rule stays and cash adjustment retries remain unprotected on Atlas. | None to records; index only. | Script output pasted into the QA matrix. |
| 1 | MEDIUM | Long periods on Sales Reports ("All Time", "Last Year", long custom ranges): a server-built summary (totals, trend by month, categories, top products) instead of raw sales, reusing the screen's calculation code moved to `shared/` and run on the server; return only list fields and load a full sale when its receipt is opened. (The period part is done, see above.) | Those periods still read every sale in their range and will reach Vercel's limit as history grows. | Different totals if period edges or time zones are handled differently. | Before/after comparison of every figure for each period on a copy of real data (a restored backup), plus the existing report tests. |
| 2 | MEDIUM | Stock Management paging on the server (filters, search, page), keeping a full export. | Grows with every sale and receipt (B-02). | Filters and export. | Paging, filter, export tests; screenshot check. |
| 3 | MEDIUM | CI on GitHub Actions: client lint, build, unit and offline tests; server lint and tests with a MongoDB replica set service. Needs approval because it uses GitHub Actions minutes on the private repository. | Catches problems like B-03 before deployment. | None. | The workflow itself. |
| 4 | MEDIUM | CSS cleanup screen by screen (F-02): screen-specific parent classes, remove unused rules, reduce `!important`. | Makes every later UI change safer; required before step 5. | Visual changes. | Screenshot comparison of each screen, desktop and phone, before/after. |
| 5 | MEDIUM | Lazy-load screens again (F-01). | Faster first screen once CSS order no longer matters. | Visual. | Same screenshot comparison; offline POS test (service worker precache). |
| 6 | MEDIUM | One `ModuleLayout` for Sales, Inventory, Settings (D-01). | Removes ~750 copied lines and the triple permission menu. | Menu visibility per role; layout. | Permission menu test per role; screenshots. |
| 7 | LOW | Rate limit sale writes per signed-in user instead of per IP (B-11). | Busy shop on shared Wi-Fi. | Limits too loose or too tight. | Rate limit tests. |
| 8 | LOW | Split the largest screens gradually (F-07), winston logging (B-08), Gemini code out of the route file (B-09), zod for auth and users (B-10), `timestamps` on stock movements (DATABASE_OPTIMIZATION.md D-07), formatter reuse (DUPLICATE_CODE_REPORT.md D-07). | Maintainability. | Per change. | Per change. |
| 9 | LOW | Patch/minor dependency updates; helmet within 6.x (DEPENDENCY_AUDIT.md). Major upgrades (mongoose, express, zod) as separate projects. | Keeps fixes current. | Library behaviour. | Full suites. |

## Rules for every step

1. One logical group per change; no unrelated formatting.
2. Tests first for anything that touches inventory, money, permissions, receipts or offline sync.
3. Run client lint, build, unit and offline tests; server lint and full suite with integration tests; the Step C business audit for sales, stock or cash changes; a screenshot comparison for UI or CSS changes.
4. Update `docs/FINSTOCK_STATE_QA_MATRIX.md` and record anything not tested.
5. Do not deploy without the owner's go-ahead.
