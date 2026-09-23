# Functional QA handoff status

Updated: 2026-09-23. Source: `FinStock_Functional_QA_Developer_Handoff.docx` supplied by the user. The document was used as a findings checklist; repository changes were made under the user's request to complete the functional work.

## Finding disposition

| Finding | Code disposition | Evidence / scope |
| --- | --- | --- |
| FQA-001 | Existing transactional sale entry point retained and verified | Unsupported transactions fail closed; added real database rollback after sale/stock/movement writes when audit fails. |
| FQA-002 | Fixed | PO costs come from the selected supplier association, never submitted prices. Invalid/zero supplier costs and excessive totals are rejected. |
| FQA-003 | Fixed | Only pending, active orders without receipts can change notes/delivery or be cancelled. Financial/line/reference changes are rejected. Cancellation is prohibited after a supplier payment. Order update and audit share a transaction. |
| FQA-004 | Implemented | Supplier payment history in PO details; positive cash payment, server balance check against PO obligation, transactional paid total + payment + linked Cash Out + audit. Scoped unique request key. Concurrent overpayment/replay and rollback tested. |
| FQA-005 | Fixed | Ordinary product updates reject stock. Product edit excludes stock and displays it read-only. Existing stock changes use Stock Management. |
| FQA-006 | Existing fix verified | Current user authorization/session version is loaded by production authentication. Existing real authentication integration tests cover invalidation. |
| FQA-007 | Existing fix verified | Persisted session versions revoke old credentials after password security operations. |
| FQA-008 | Existing fix retained | Authenticated, type-specific Insights permission/payload checks and bounded generation gate. External AI provider not exercised. |
| FQA-009 | Fixed | Catalogs include server business ID and share only within that business. Unscoped legacy catalogs are not inherited; paid queues remain intact. Same-business sharing, cross-business rejection, reconnect and expired catalogs tested. |
| FQA-010 | Fixed | Archived receiving rejected before inventory writes; verified against real MongoDB. |
| FQA-011 | Fixed | Sales Reports can read its product, cash balance/summary/adjustment, and replacement-list dependencies. Operational writes still require their own permissions. |
| FQA-012 | Fixed | Receiving key replay precedes current-date validation. Tested with a committed receipt and a now-past supplied date. |
| FQA-013 | Fixed | Opening cash has scoped replay key/index, original-response recovery, transaction for dated opening + compatibility balance + audit. |
| FQA-014 | Fixed | Reconciliation has scoped replay key/index; count and audit commit together. Replay occurs before current-day validation. Supplier payments and reconciliation serialize on the daily opening. |
| FQA-015 | Fixed | User company identity, Settings and audit now commit in one transaction. Real injected-audit failure leaves both unchanged. |
| FQA-016 | Fixed | Independent report loads retain successful sources; unavailable sections are labelled, first-load missing data is not displayed as zero, failed-source retry preserves successful reads. Cash-period failures are explicit. |
| FQA-017 | Fixed | Replacement report loads all pages, validates completeness and fails explicitly on malformed/stalled pagination. Tests include 235 records and failure on a later page. |
| FQA-018 | Fixed for retryable delivery failures | Delivery failures are logged and stored for bounded retry when notifications are read. Recipient deduplication makes retries safe. Fixed an existing conflicting MongoDB update on the dedupe field found by real integration testing. |
| FQA-019 | Fixed | Server generates UUID-strength PO references and retries reference collisions up to three times. Existing global unique index is retained, avoiding a destructive index migration. |
| FQA-020 | Fixed | Inventory Status/Stock Management can read required products without catalog mutation permission. |
| FQA-021 | Fixed | Retired return routes explicitly return HTTP 410; supported client uses replacement routes. |
| FQA-022 | Misleading acceptance evidence removed | Synthetic timing suites are explicitly named demonstration-only and skipped by the default suite. Real HTTP authorization/security and isolated database tests provide actual regression evidence. No load-test clearance claimed. |

## Supplier payment rules

- A purchase order's total is its recorded obligation; receiving status and payment status are independent. Creating/receiving a PO does not create cash out.
- Record an actual supplier cash payment from the PO details. This records accounting activity; it does not transfer funds through a bank or external service.
- Requires Supply & Procurement and Payments & Cash permissions, a daily opening, an active non-cancelled PO, and an unreconciled drawer. Amount cannot exceed the remaining PO balance.
- One `SupplierPayment` links to one `CashAdjustment`, classified as Supplier Payment in the ledger and included once in existing cash totals/reports/reconciliation. Negative drawer positions remain visible under existing cash-accounting behavior.
- Payment draft/request key survives modal closure and reload in the same browser tab. An uncertain result is retried with the original payload. Definitive validation/permission conflicts allow correction.
- Existing historical payments are not inferred or imported. No supplier refund/reversal, bank-payment integration, or historical-data reconciliation was performed.

## Verification

Final results: default server suite 188 passed across 25 suites; 53 skipped include the two opt-in real database suites (43 tests, run separately) and 10 synthetic demonstration tests. Separate real MongoDB runs passed 28 functional integrity tests and 15 authentication tests. Client offline 28/28, query cache 11/11, report pagination 3/3; client lint and build passed. Build retains existing bundle-size and SweetAlert mixed-import warnings.

Local preview: `http://127.0.0.1:5174`. Development API calls use the existing Vite proxy; live `/api/health` confirmed the backend/database connection. Production API URL selection is unchanged.

- Isolated real MongoDB replica-set suite: purchase pricing/state, receiving rollback/concurrency/replay, stock edit rejection, settings/opening/reconciliation rollback, supplier payment replay/concurrency/tenant isolation, cash totals, sale rollback, and notification retry/deduplication.
- Real route middleware tests: dependent reads, denied mutation access, dual payment permissions, rejected PO financial edits, and retired endpoint response.
- Client: offline suite, query-cache suite, replacement pagination tests, lint and production build.
- Playwright with mocked API responses: 1440x1000 desktop and 390x844 mobile; payment submission failure, reload and original-key retry; partial report failure and failed-source-only recovery; no runtime exceptions. This is UI evidence, not browser-to-real-database E2E.
- Existing mocked/unit tests remain distinct from real database and browser evidence. Synthetic timing demonstrations do not count as passing acceptance tests.

## Remaining release checks

Re-run the added tests from PowerShell:

```powershell
# From server/
$env:RUN_FUNCTIONAL_DB_TESTS = '1'
npx jest --runInBand --runTestsByPath __tests__/functionalIntegrityIntegration.test.js
Remove-Item Env:RUN_FUNCTIONAL_DB_TESTS
npm test -- --silent

# From client/
node --test tests/reportSources.test.mjs tests/queryCache.test.mjs
npm run test:offline
npm run lint
npm run build
```

The database test creates and drops only a unique `finstock_functional_test_*` database on the local replica set. The browser harness (`client/tests/functionalBrowser.cjs`) expects Vite at `http://127.0.0.1:5174`, installed Edge, and Playwright under `%TEMP%/finstock-qa-tools/node_modules`. It intercepts API traffic with fixtures. Screenshots are written to `%TEMP%/finstock-functional-browser`.

Manual/live checks remain: full owner/manager/supervisor/cashier browser matrix, every sale/receiving/stock/replacement write-boundary fault, concurrent last-unit sale/replacement and late offline reconciliation, historical production-data reconciliation, physical printing, browser restart/storage quota/network loss against the real server, SMTP/AI/Redis outages, deployed cookie/CSP/CORS behavior, backup restore, and real load/endurance tests.

Notification recovery is bounded to five claimed retries, ten jobs per notification-list request. Exhausted jobs remain for investigation. If the database is unavailable while persisting a retry, the failure is logged; this is not a transactionally coupled business-event outbox and does not guarantee delivery across every process-crash boundary.

No production records were reconciled, no deployment was performed, and green tests alone are not release approval.
