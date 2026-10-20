# Regression test report

Run on 2026-10-20 after all changes in this audit, on Windows, Node 22.19, local MongoDB 8.2 replica set. Every database test used a uniquely named throwaway database that was dropped afterwards; the live Atlas database and the local development data were not written to.

## Results

| Check | Command | Result |
|---|---|---|
| Client lint (now including `.mjs`) | `cd client && npx eslint .` | 0 problems |
| Client production build | `npm run build` | OK |
| Client unit tests | `node --test` over `client/tests/*.test.mjs` except the offline suite | 61 passed, 0 failed |
| Offline POS tests | `npm run test:offline` | 28 passed, 0 failed |
| Server lint (new) | `cd server && npm run lint` | 0 problems |
| Server tests, all integration suites on | `RUN_AUTH_DB_TESTS=1 RUN_FUNCTIONAL_DB_TESTS=1 TEST_ACTIVE_SESSIONS_URI=… TEST_TRANSACTIONS_MONGO_URI=… npx jest` | 530 passed, 10 skipped, 0 failed |
| Sales Reports, every period, old code vs new code | headless Edge, fixed two-year data set (2,600 sales, old embedded replacements, 40 replacement cases, 30 cash adjustments) | visible text identical for All Time, Last 7 days, Last 30 days, Last 3 months, Last 6 months, Last Year; the same run without the old replacements differs in four periods (the check is sensitive) |
| Business audit through the real API (inventory, POS, offline POS, replacements, database integrity) | scratchpad script, 60 checks | 58 pass, 0 fail, 2 notes (by-design offline 24-hour window; SKU index now per business) |
| Sign-in return address (landing, login, dashboard) | headless Edge with mocked API | all three land on the dashboard |
| Visual comparison, 17 screens at 1366 px, before/after | headless Edge screenshots compared pixel by pixel | identical after reverting lazy loading; stylesheet byte-identical to the previous build |
| Dependency audit | `npm audit` both sides | 0 vulnerabilities |

## New tests added

| Test | Protects |
|---|---|
| `server/__tests__/inventoryExplanation.test.js` "1 units" case | The AI wording guard (B-03). Fails on the old code, passes on the new. |
| `server/__tests__/cashAdjustmentIndex.test.js` | Cash adjustment index and its migration (B-04). |
| `server/__tests__/skuPerBusiness.test.js` | SKU per business and its migration; sale retry with a different cart. |
| `client/tests/salePricingParity.test.mjs` | Browser and server pricing agree on 2,007 carts; invalid discounts refused by both; identical rounding. |
| `client/tests/defaultRoute.test.mjs` | First screen after sign-in per role. |
| `client/tests/publicPages.test.mjs` | Public pages are never a return address after sign-in. |
| `client/tests/money.test.mjs` | One peso format. |
| `server/__tests__/salesListWindow.test.js` | Sales list for a period, with old replacements, end date and search. |

Removed tests: `client/tests/forecastSku.test.mjs` and `inventoryInsightView.test.mjs`, which only tested removed code.

## Flaky test found and fixed

`skuPerBusiness.test.js` failed once in a full run (index builds under load exceeded Jest's 5-second default) and passed alone. It now has the same 30-second timeout as the other database suites; the full runs after that change passed (526, then 530 with the Sales Reports tests). The new database tests also connect with automatic index building off, because a background index build could recreate a test database after it was dropped (two empty leftovers were found and removed).

## Not run, and why

| Check | Why |
|---|---|
| `server/__tests__/demo/performance.test.js`, `server/__tests__/demo/performanceTable.test.js` (the 10 skipped tests) | Opt-in performance suites; the list endpoints were timed directly instead (36 MB / 19 MB results in BACKEND_OPTIMIZATION.md). |
| Index migrations on Atlas | Owner runs them after a backup (DATABASE_OPTIMIZATION.md). |
| Real phones, real thermal printer, offline mode with the network switched off on a device | Need the physical devices. |
| Two devices selling at the same time on the live site | Needs the live site; covered on a throwaway database by the business audit. |
| React render profiling and memory | Not done in this audit. |
| TypeScript checks | The project has no TypeScript. |
