# FinStock technical QA and security report

Assessment date: 2026-09-17. Scope: report only; no application fixes or production writes.

## Result

**Not cleared for production security or financial-integrity sign-off.** This repository assessment identified **20 findings: 10 High and 10 Medium**. Sixteen were reproduced against real application code with mocked persistence/network, three are source-confirmed QA/UI defects, and one groups dependency scanner findings. These are not twenty demonstrated production exploits.

The broad test inventory is included below. Actual browser workflows, real database rollback/concurrency, live hosting security, load testing, and backup restoration remain **NOT RUN**. Passing the existing automated suite does not close those gaps.

Highest priorities: non-atomic sale fallback, password hashes in responses/audits, stale permissions and sessions, anonymous insight generation, offline business isolation, and stock/PO write validation.

## Evidence and environment

- Working tree based on commit `16d831da3741db299aad0deff0ace47aba5044ec`, including existing uncommitted changes. Findings apply to this working tree, not necessarily a deployed release.
- Windows/PowerShell; Node `v22.19.0`, npm `10.9.3`. Root package declares Node `24.x`; release verification on that runtime remains pending.
- Existing user changes were retained: App, OTP panel, offline POS service/tests, QA matrix, sales RBAC test, auth middleware, and untracked OfflinePosSync component.
- No `.env` contents or real credentials were used. Current tracked-path check found no `.env`, `.pem`, or `.key` files; this is **not** a complete secret scan or Git-history assessment.
- New files are this report and its evidence under [qa/2026-09-17](qa/2026-09-17). No dependency upgrades or application-code fixes were made.

| Check executed in this session | Result | Interpretation |
| --- | --- | --- |
| `npm.cmd --prefix client run lint` | PASS | Existing client ESLint rules passed. |
| `npm.cmd --prefix client run build` | PASS with warnings | Main JS 1,667.48 kB / gzip 445.95 kB; CSS 1,030.46 kB / gzip 163.06 kB. Large-chunk and SweetAlert mixed-import warnings. Not a measured page-speed result. |
| `npm.cmd --prefix server test -- --silent` | 21 suites, 144 tests passed | Includes simulated tests described in QA-01; does not prove production security or database atomicity. |
| `npm.cmd --prefix client run test:offline` | 27 tests passed | Uses fake IndexedDB, browser primitives, and API responses. Not a physical-device E2E run. |
| Isolated defect probes | 16/16 REPRODUCED | A successful probe means the undesirable behavior was reproduced, not that the application passed. |
| Production dependency audits | Findings in both projects | Server: 8 High, 4 Moderate; client: 4 High, 1 Moderate package entries. |
| Full dependency audits including development | Findings in both projects | Server: 13 High, 5 Moderate, 1 Low; client: 14 High, 4 Moderate, 1 Low package entries. |

Audit counts are npm package entries, may include transitive propagation, and must not be added together as unique vulnerabilities. No Critical entries were returned. Scanner severities are distinct from this report's application-risk ratings.

Reproduce the isolated evidence from the repository root:

```powershell
node --experimental-vm-modules docs/qa/2026-09-17/reproduce.cjs
```

[Probe source](qa/2026-09-17/reproduce.cjs) and [results](qa/2026-09-17/probe-results.json). The harness runs production auth logic where applicable, uses synthetic identities, does not load `.env`, and mocks database, email, Redis, and AI services. HTTP probes use local ephemeral Express servers, not the deployed app. It does not reproduce the full global middleware stack. A mocked `withTransaction` cannot establish real MongoDB rollback behavior.

Registry evidence: [server production](qa/2026-09-17/server-audit.json), [client production](qa/2026-09-17/client-audit.json), [server full](qa/2026-09-17/server-audit-all.json), [client full](qa/2026-09-17/client-audit-all.json). Audit commands returned findings; no `audit fix` was run.

## Severity and evidence labels

- **High:** consequential unauthorized access, sensitive-data disclosure, financial/inventory corruption, or dependency advisories requiring priority applicability review.
- **Medium:** recoverable integrity, availability, reporting, or verification gaps with narrower prerequisites.
- **REPRODUCED:** actual code exhibited the stated behavior with controlled mocks; deployment exploitability may still be conditional.
- **SOURCE-CONFIRMED:** the logic establishes the defect, but the complete browser/database scenario was not executed.
- **SCANNER-CONFIRMED:** vulnerable package ranges were reported; reachable exploitation was not established.

## Findings summary

| ID | Severity | Finding | Evidence |
| --- | --- | --- | --- |
| DATA-07 | High | Sale fallback can leave a persisted sale with restored stock and no movement; retry reports success | REPRODUCED |
| SEC-01 | High | Password hashes exposed in staff listing and serialized audit details | REPRODUCED |
| SEC-02 | High | Permission revocation does not take effect for an existing JWT | REPRODUCED |
| SEC-03 | High | Password change leaves existing access tokens valid | REPRODUCED |
| SEC-04 | High | Insights endpoint lacks authentication/permission enforcement | REPRODUCED; AI cost impact conditional |
| SEC-05 | High | Logout revocation disappears across processes without available Redis | REPRODUCED; deployment conditional |
| OFF-01 | High | Shared offline catalog is not partitioned by business | REPRODUCED |
| DATA-01 | High | Product edit bypasses stock movements and transaction safeguards | REPRODUCED |
| DATA-02 | High | PO edit trusts submitted totals/counts and does not enforce current status | REPRODUCED |
| SEC-06 | High | Dependency audit reports High advisories | SCANNER-CONFIRMED; applicability pending |
| SEC-07 | Medium | CSV serializers preserve spreadsheet formula prefixes | REPRODUCED; spreadsheet execution pending |
| DATA-03 | Medium | Next-day receiving retry is rejected before duplicate lookup | REPRODUCED |
| DATA-04 | Medium | Archived purchase orders can still receive stock | REPRODUCED |
| DATA-05 | Medium | Opening cash has partial-write and ambiguous retry behavior | REPRODUCED |
| DATA-06 | Medium | Failed settings save can leave company data partially updated | REPRODUCED |
| FUN-01 | Medium | Vercel mode makes zero Gemini generation attempts | REPRODUCED |
| FUN-02 | Medium | Module permissions do not grant required read dependencies | REPRODUCED |
| FUN-03 | Medium | A failed report dependency discards valid report content | SOURCE-CONFIRMED |
| FUN-04 | Medium | Sales report uses only the first 100 replacement records | SOURCE-CONFIRMED |
| QA-01 | Medium | Security/performance suites report success without exercising claimed behavior | SOURCE-CONFIRMED |

## Reproduction details

### DATA-07 — Non-atomic sale fallback

**High / REPRODUCED.** `server/controllers/salesController.js:59`, `:875`, `:906`, `:923`, `:1606`, `:1643`.

- Preconditions: MongoDB transactions unavailable; `SALE_REQUIRE_TRANSACTIONS` is not explicitly `true`. The live setting/topology was not inspected.
- Steps: begin with stock 10; submit a two-unit sale with an idempotency key; allow sale persistence, then fail `StockMovement.insertMany`; retry the same request.
- Expected: refuse before business writes when transactions are unavailable, per repository requirements; no sale, stock, movement, cash/report, or audit discrepancy.
- Actual in the probe: first response 500; sale persists; stock restored to 10; zero movement records; retry returns 200 with `success: true` and `duplicate: true` without repairing the missing effects.
- Impact: sales/cash calculations can include an undelivered inventory deduction. Partial movement insertion or a failed compensating increment could create additional inconsistencies. The existing fallback test checks sale-save failure, not this later failure.
- Recommended acceptance criterion: all consequential writes commit in one database transaction; no compensating-write fallback. Verify actual rollback at every write boundary and same-key recovery.

### SEC-01 — Password hashes in responses and audit history

**High / REPRODUCED.** `server/controllers/userController.js:20`, `:29`, `:169`, `:260`; `server/models/User.js:46`; `server/utils/auditLog.js`; `server/routes/auditLog.js`.

- Steps: create a synthetic staff fixture with a password-hash marker; call `getAllUsers`; pass the same user through the actual audit serializer. In staging, inspect `GET /api/users` and User audit entries after create/update.
- Expected: response and audit allowlists exclude password hashes and other authentication secrets.
- Actual: staff-list JSON contains `password`; audit serialization retains it. Production hash values were not read. Audit routes also permit roles with `salesReports`, `settings`, or `settingsSystemActivity`, so exposure is not limited to the staff-management page.
- Impact: stored password verifiers reach additional clients and persistent audit data, increasing offline password-guessing exposure.
- Acceptance criterion: field allowlists on user responses and audit payloads; inspect and remediate historical audit records separately. Verify all user update/archive/status paths, not just the list endpoint.

### SEC-02 — Revoked permissions remain in JWT

**High / REPRODUCED.** `server/middleware/auth.js:108`, `:113`, `:126`; `server/controllers/authController.js:288`; `server/controllers/userController.js:238`.

- Steps: issue a staff token with `paymentsCash: true`; set current user permissions to false; send a protected request with the old token.
- Expected: current server authorization denies the request immediately after revocation.
- Actual: production-mode middleware fetches only active/archive status, then uses JWT permissions; the probe returns 200. Login tokens are issued with a seven-day lifetime.
- Impact: a revoked staff member can retain previously granted read/write privileges until token expiry or effective revocation. Role changes share the stale-claim concern.
- Acceptance criterion: resolve current authorization or enforce a persisted authorization/session version on every protected request; test revocation during online and offline-sync workflows.

### SEC-03 — Password changes do not revoke existing sessions

**High / REPRODUCED for change-password; reset-password path source-reviewed.** `server/controllers/authController.js:816`, `:955`; `server/middleware/auth.js:108`.

- Steps: retain an authenticated token in session A; change the password in session B; use session A's original token.
- Expected: a password-security action invalidates other sessions according to an explicit session policy; recovered accounts must be able to evict a stolen session.
- Actual: the isolated change-password succeeds and the prior token still gets 200; no blacklist call occurs. The reset handler also changes the password without a session-version/password-change timestamp check in authentication; full reset-plus-browser replay remains pending.
- Impact: changing/resetting credentials does not reliably terminate an already authenticated intruder.
- Acceptance criterion: persisted per-user revocation/session version, tested across workers and password change/reset. Clearly specify whether the initiating session is retained.

### SEC-04 — Anonymous insights generation

**High / REPRODUCED at route level.** `server/routes/insights.js:482`; `server/server.js:423`.

- Steps in staging: obtain an ordinary public CSRF cookie/token via `GET /api/csrf-token`; without an access token, POST `/api/insights/generate` with `{"type":"sales","horizon":7,"reportData":[]}` and matching CSRF header.
- Expected: 401 before forecast computation/provider invocation; authenticated users also need the appropriate report permission.
- Actual: the isolated route accepts an anonymous request, returns 200, and invokes the mocked AI adapter once in non-Vercel mode. Source inspection confirms the application mounts this router without an authentication guard. Global CSRF/rate limits exist; the probe does not bypass or exercise them.
- Impact: unauthorized computation and, on a configured non-Vercel deployment, potential AI quota/cost abuse. No cross-tenant database disclosure was demonstrated: without `req.user`, the product enrichment lookup is skipped.
- Acceptance criterion: enforce auth and report-specific permission, validate/bound horizon and dataset size, and apply appropriate usage controls. Live abuse/load behavior remains untested.

### SEC-05 — Logout revocation is process-local without Redis

**High / REPRODUCED, conditional on Redis unavailability.** `server/middleware/auth.js:24`, `:42`, `:60`; `server/utils/redisClient.js`.

- Steps: with Redis absent/unavailable, log out a token on worker A; replay it on fresh worker B or after worker restart.
- Expected: the logged-out token stays invalid across all workers until expiry.
- Actual: the isolated first instance returns 401; a fresh instance returns 200. The fallback blacklist is an in-memory Map.
- Impact: multi-instance/serverless/restarted deployments may accept logged-out tokens. This does not claim the deployed Redis service is absent.
- Acceptance criterion: durable cross-instance revocation with defined outage behavior; exercise logout during Redis failure and recovery.

### OFF-01 — Device-wide catalog crosses business boundaries

**High / REPRODUCED in fake IndexedDB.** `client/src/services/offlinePos.js:10`, `:83`, `:90`, `:142`; `server/utils/offlinePos.js`.

- Steps: prepare business A's catalog; switch on the same browser/device to an account belonging to business B without its own prepared catalog; go offline; read POS and submit a local sale.
- Expected: only accounts belonging to business A inherit A's catalog; B must prepare its own catalog before accepting offline payment.
- Actual: `readPos` uses the same shared key for any cashier scope, and the probe queues a sale for B using A's catalog.
- Impact: local business catalog disclosure and acceptance of a paid local order that cannot be reconciled under B. Server verification does enforce the catalog owner and should reject cross-business synchronization; this is not a proven server tenant-isolation bypass.
- Acceptance criterion: namespace cached catalogs by verified business identity; preserve same-business cashier sharing, per-cashier queues, and pending receipts. Test both same-business and different-business account switching on a real device.

### DATA-01 — Product edit bypasses stock safeguards

**High / REPRODUCED.** `server/routes/products.js:75`, `:116`; `server/controllers/productController.js:511`, `:587`.

- Steps: with `productCatalog` permission but no `stockManagement` permission, PUT `/api/products/<id>` with `{"stock":999.9}` against stock 10.
- Expected: reject direct stock mutation or apply the authorized stock workflow atomically, with whole-quantity validation and movement/audit linkage.
- Actual controller probe: stock becomes 999, response 200, save has no session, and this controller has no StockMovement write. Route schema accepts numeric stock and requires only `productCatalog`.
- Impact: inventory changes without movement reconciliation; absolute stock overwrite can erase concurrent changes. POS availability, inventory valuation, reports, alerts, and procurement use the changed stock.
- Acceptance criterion: trace every stock producer, including initial product stock, and prohibit bypasses of the authoritative movement/transaction path.

### DATA-02 — Purchase-order edit trusts client totals and ignores current status

**High / REPRODUCED for accepted update; state-transition absence source-confirmed.** `server/routes/procurement.js:36`; `server/controllers/procurementController.js:230`.

- Steps: PATCH an existing PO with `{"total":0,"items":999,"status":"Cancelled"}` while its actual line totals differ. Repeat against a Received or archived PO in staging.
- Expected: recompute totals/counts from validated owned products/supplier; enforce allowed transitions based on current PO and receiving state.
- Actual: real route validation accepts the request, controller writes those fields, and the update filter has no current-status/archive check. No current PO read or model `runValidators` option is used in that update.
- Impact: PO reports, receiving references, outstanding quantities, and audit snapshots can disagree. Received-to-Cancelled browser/database reproduction remains pending.
- Acceptance criterion: a server-owned state transition and recalculation path; reject modifications that invalidate prior receiving records.

### SEC-06 — Vulnerable dependency ranges reported

**High / SCANNER-CONFIRMED; reachable exploitation not established.** See four audit JSON files linked above and `server/package-lock.json`, `client/package-lock.json`.

- Steps: run `npm.cmd --prefix server audit --omit=dev --json` and the client equivalent; repeat without `--omit=dev` for tooling.
- Expected: no unresolved applicable high-risk dependencies in a release; assess and document any non-applicable advisory.
- Actual production entries: server High includes axios, express-rate-limit, form-data, ip-address, lodash, mongoose, nodemailer, path-to-regexp; client High includes axios, form-data, react-router, react-router-dom. Some entries propagate transitive findings rather than represent distinct root advisories.
- Impact depends on usage: Node-specific Axios/FormData behavior and React Router SSR features must not be assumed reachable in a browser-only build. No advisory payload was sent to production.
- Acceptance criterion: review each advisory URL, installed version and reachable feature, select compatible updates, and rerun build/security/regression checks. Major upgrades need compatibility review; no automatic fixes were applied.

### SEC-07 — Formula-capable CSV cells remain unneutralized

**Medium / REPRODUCED serialization; spreadsheet execution NOT RUN.** `client/src/pages/owner/Sales/SalesReport.jsx:590`; `client/src/pages/owner/Inventory/Inventory&Reports.jsx:340`; related serializers in Payments and StockManagement.

- Steps: use a harmless `=1+1` text value in an exported customer/product/reference field; export CSV; inspect the raw cell. Verify spreadsheet behavior later in a disposable file.
- Expected: untrusted text exports as literal data, not a formula.
- Actual: both extracted real `toCsvSafe` helpers return `=1+1` unchanged. Other examined exporters quote values but do not explicitly neutralize formula prefixes.
- Impact: formula interpretation when a compatible spreadsheet opens an exported record; no code execution or data exfiltration was attempted or demonstrated.
- Acceptance criterion: one shared exporter policy for formula-leading text, quotes, separators, tabs/newlines, and locale behavior; verify Excel/LibreOffice import modes used by staff.

### DATA-03 — Receiving replay fails after the date boundary

**Medium / REPRODUCED.** `server/controllers/procurementController.js:306`, `:324`.

- Steps: successfully receive today using a request key; lose the response; replay the same payload after the server's next day boundary.
- Expected: return the original receiving/PO result for the same key without another stock increment.
- Actual isolated probe: an older date returns 400 before any duplicate-record lookup, even when the fixture contains the original result.
- Impact: an already committed receipt appears unrecoverable through the promised idempotent retry. Business timezone differences need a separate live check.
- Acceptance criterion: duplicate-result reconciliation precedes time-sensitive validation for a new operation.

### DATA-04 — Archived PO remains receivable

**Medium / REPRODUCED.** `server/controllers/procurementController.js:338`.

- Steps: archive a Pending/Partial PO, then submit a valid receiving payload for its known number.
- Expected: reject the archived PO before inventory writes, or require an explicit authorized restore.
- Actual fixture: controller receives an `archived:true` PO, increments stock, writes a movement and receipt, and returns 201. It checks Cancelled/Received status but not archive state.
- Impact: archive visibility and actual receiving eligibility disagree; hidden orders can still affect inventory and reports.
- Acceptance criterion: authoritative eligibility check inside the receiving transaction, including concurrent archive/receive behavior.

### DATA-05 — Opening cash partial write and retry ambiguity

**Medium / REPRODUCED.** `server/controllers/cashController.js:375`, `:399`, `:416`; `server/routes/cash.js`.

- Steps: set opening cash; fail the legacy CashBalance update after the opening-history insert; replay the original operation as if its response were lost.
- Expected: defined atomic required writes and a retry result that identifies the original successful operation.
- Actual: first response 201 despite the compatibility update failure; second response 409. The opening endpoint has no request-key replay contract.
- Impact: compatibility readers can diverge and retry UX cannot distinguish the original write from a competing opening. The dated opening remains the accounting source of truth; this finding does **not** claim the authoritative amount is lost or duplicated.
- Acceptance criterion: explicitly define critical versus compatibility writes, surface/recover degraded compatibility state, and provide safe idempotent reconciliation.

### DATA-06 — Settings save can leave partial company updates

**Medium / REPRODUCED.** `server/controllers/settingsController.js:205`, `:234`, `:250`.

- Steps: update company name; allow `User.findByIdAndUpdate`; fail the subsequent `Settings.findOneAndUpdate`.
- Expected: all required company/settings records change together, or none do; error communicates whether anything changed.
- Actual isolated failure injection: operation errors while User businessName is already `After`; Settings write did not complete.
- Impact: company information, branding/receipts, cached settings and audit visibility can diverge.
- Acceptance criterion: atomic company/settings/audit writes or a redesigned single source of truth with explicit recovery.

### FUN-01 — Vercel mode skips Gemini entirely

**Medium / REPRODUCED.** `server/routes/insights.js:11`, `:90`.

- Steps: run the router with `VERCEL=1`, configured synthetic API key, and an available mocked model; request insights.
- Expected: make an initial generation attempt; disabling retries should not disable the first call.
- Actual: the retry-delay list is empty and the loop executes zero times; response is 200 with `source: local-fallback`.
- Impact: a deployed feature can look available but never use AI enrichment. No real model/provider availability was tested.
- Acceptance criterion: initial attempt independent of optional retry delays; test success, provider error, timeout, and fallback labeling.

### FUN-02 — Module access and API read permissions disagree

**Medium / REPRODUCED at route level.** `server/routes/products.js:9`; `client/src/pages/owner/Inventory/InventoryStatus.jsx:67`; `StockManagement.jsx:193`; `SalesReport.jsx:127`.

- Steps: grant staff only inventoryStatus/stockManagement plus required account access; open the allowed module or call its product-list dependency. Separately test a salesReports-only staff account.
- Expected: permitted modules have appropriately scoped read dependencies without requiring unrelated write privileges.
- Actual route probe: GET products returns 403 for inventoryStatus/stockManagement. SalesReport additionally requires product, cash, and replacement endpoints whose guards use other permissions.
- Impact: legitimate staff see empty/error/unusable module workflows. Broadening permissions to work around it would unnecessarily expand access.
- Acceptance criterion: map every page to its API dependencies; implement least-privilege read paths and per-role contract tests.

### FUN-03 — Report failures discard valid content

**Medium / SOURCE-CONFIRMED; browser reproduction pending.** `client/src/pages/owner/Sales/SalesReport.jsx:127`, `:143`, `:1432`.

- Steps: load a populated sales report; fail one dependent request during reload, such as cash adjustments or replacements, while sales still succeeds.
- Expected: retain previously valid data, identify the unavailable section, and retry safely.
- Actual code: `Promise.all` rejects, catch clears every loaded array and balance, and the page renders a single blocking error state.
- Impact: one permission/network failure hides otherwise usable content, contrary to the repository's partial-load/recovery requirements.
- Acceptance criterion: preserve valid sections, label incomplete totals, and avoid presenting missing data as zero.

### FUN-04 — Replacement report silently caps its source data

**Medium / SOURCE-CONFIRMED; seeded database/browser reproduction pending.** `client/src/pages/owner/Sales/SalesReport.jsx:132`, `:809`; `server/controllers/replacementController.js:49`, `:533`.

- Steps: seed 101+ new-format replacement records, including records in an older requested report period; open the report and compare against the full dataset.
- Expected: counts/amounts reflect all records in the selected period, or incompleteness is explicitly shown.
- Actual code: the report requests only `list({limit:100})`, stores only returned replacements, does not paginate using `total`, and then filters that first page locally.
- Impact: counts/reasons/amounts omit older records and can show no replacements for a period that has records.
- Acceptance criterion: server-side period aggregation or complete pagination; test more than 100 records and historical date ranges.

### QA-01 — Simulated security/performance success is misleading

**Medium / SOURCE-CONFIRMED.** `server/securityTable.test.js:24`; `server/performanceTable.test.js:24`; `server/performance.test.js:8`; `server/__tests__/session1Monitoring.test.js:49`.

- Steps: read/run those suites; inspect assertions and whether the named endpoint/security control is actually invoked.
- Expected: an authorization/CSRF/XSS/rate-limit/performance test should fail when its real control or latency requirement fails.
- Actual: the security table's nine tests assign `pass = true`; performance-table tests measure artificial sleeps; basic performance tests compare fixed strings. Monitoring includes a fake API call. These are demonstrations, not evidence of the named production behaviors.
- Impact: green test totals create false confidence, particularly for sensitive-data protection and load performance. The existing sale-fallback suite also intentionally approves behavior forbidden by the repository's atomicity standard.
- Acceptance criterion: separate demonstration exercises from acceptance tests, add meaningful route/database/browser assertions, and align test expectations with the current engineering standard.

## Connected write-path review

| Workflow | Records and consumers traced | Assessment |
| --- | --- | --- |
| Product create/edit | Product stock/status/cost; catalog and POS; inventory valuation; alerts; audit | Direct stock save has no movement transaction (DATA-01). Initial-stock reconciliation needs dedicated DB tests. |
| Stock adjustment | Product → StockMovement → transactional audit → post-commit notification → inventory/report consumers | Transaction and server quantity checks present; real rollback/concurrency pending. Product edit remains an alternate bypass. |
| Sale | Product decrement → Sale → StockMovement → late-offline reconciliation update → audit → cache/notifications → cash/report totals | Transaction path exists, but default unsupported-transaction fallback breaks integrity (DATA-07). |
| Purchase order | Supplier/product association → calculated create totals → PO/audit → notification → procurement/report lists | Create uses a transaction; edit has a different trust/state boundary (DATA-02). Concurrent supplier/archive changes pending. |
| Receiving | PO/prior receipts → product stock → PO fulfillment state → Receiving/movements/audit → notifications/reports | Transaction present; archived eligibility and cross-day replay defects (DATA-03/04). |
| Replacement | Original sale/revision and requested quantities → approval → outgoing/incoming products → movements → ExchangeSettlement → completed request/audit → cash/reports | Transaction, owner filters, completion state guard and unique settlement index present; real rollback/duplicate/concurrency pending. Reporting cap is FUN-04. |
| Opening/adjustment/reconciliation | Dated opening and legacy balance; adjustment/settlement/sale reads; reconciliation → ledger/report/audit/notifications | Opening partial write/retry defect (DATA-05). Adjustment/reconciliation critical audit atomicity and concurrent count finalization remain unverified. |
| Staff changes | User role/permissions/active state → token/UI access → audit and notifications | Hash disclosure and stale authorization/session findings (SEC-01/02/03/05). |
| Settings | User company fields → Settings → receipts/branding → audit/notifications | Partial persistence reproduced (DATA-06). |

Post-commit notifications in several controllers use `.catch(() => null)`. Whether notification delivery is recoverable and adequately monitored has not been verified. The report does not treat noncritical notification failure as proof that the underlying transaction failed.

## Full testing inventory and execution status

PARTIAL means some code or automated evidence exists; it is not a module pass. All live/manual items below are NOT RUN unless explicitly stated otherwise.

| # | Testing area | Status this assessment | Remaining acceptance work |
| --- | --- | --- | --- |
| 1 | Smoke | PARTIAL: build/tests | Start the deployed-equivalent app, authenticate, visit each module. |
| 2 | Functional | PARTIAL: code/probes | Every form/button/search/filter/sort/page/action with real fixtures. |
| 3 | Authentication | PARTIAL: existing MFA/reset suites, SEC-03/05 | Two browsers, all expiry/resend/reset/logout paths, mail delivery failure. |
| 4 | Roles/permissions | PARTIAL; findings SEC-02, FUN-02 | Owner/admin/employee/staff matrix for every API and page, revocation mid-workflow. |
| 5 | Business/data isolation | PARTIAL; OFF-01 | Two businesses across all ID-based endpoints, exports, notifications and browser storage. |
| 6 | Product catalog | PARTIAL; DATA-01 | Create/edit/archive/restore/delete, duplicate SKU per business, images, category changes. |
| 7 | Inventory/stock | PARTIAL: safety suite | Real concurrent adjustments/sales; all status/valuation/movement references agree. |
| 8 | Suppliers/procurement | PARTIAL; DATA-02/03/04 | Duplicate PO lines, partial/full receiving, supplier changes, over-receiving, archive races. |
| 9 | POS/sales | PARTIAL; DATA-07 | Tender/change/discount authorization, receipts, commit failures and recovery. |
| 10 | Offline POS | PARTIAL: 27 mocked tests; OFF-01 | Real device, multi-tab/cashier stock reservations, cold cache, storage quota, reconnect/logout. |
| 11 | Transactions/replacements | PARTIAL: policy/workflow tests | Full create/approve/reject/schedule/complete/settlement/receipt with real records. |
| 12 | Payments/cash | PARTIAL: accounting/opening tests; DATA-05 | Reconciliation during concurrent sale/adjustment, precision, late offline sales, balance agreement. |
| 13 | Calculation accuracy | PARTIAL: pricing/accounting tests | Independent expected values, cents/large limits, all document/report totals. |
| 14 | Reports/dashboard | PARTIAL; FUN-03/04 | Historical periods, large datasets, every role, charts, exports vs source records. |
| 15 | Notifications/audit | PARTIAL: tests/source; SEC-01 | Recipient isolation, dedupe, delivery retries, completeness, sanitized historical records. |
| 16 | Settings/user management | PARTIAL; DATA-06, SEC-01/02 | MFA edit token, account lifecycle, credential-email failure, receipts/logo refresh. |
| 17 | API contracts | PARTIAL: route/probe tests | All endpoint status/schema/error contracts; malformed IDs, unexpected fields, missing inputs. |
| 18 | Database integrity | PARTIAL: schemas/source | Actual deployed indexes, unique constraints, orphan detection, migrations, tenant SKU behavior. |
| 19 | Atomicity/rollback | FAIL in isolated sale/settings/opening cases | Actual replica-set failure injection before/after every critical write. |
| 20 | Idempotency/concurrency | PARTIAL; DATA-03/05/07 | Same-key retries, racing writers, timeouts after commit, stalled/restarted workers. |
| 21 | Six UI states | PARTIAL: shared components/source | Apply the six-state checklist below to every asynchronous feature. |
| 22 | Failure/recovery | PARTIAL: isolated faults/offline tests | Real network interruption, service outages, partial responses, preserved work and explicit recovery. |
| 23 | Input boundaries | PARTIAL: Zod/controller tests | Zero/negative/fraction/huge values, Unicode, long names, dates, image dimensions/types. |
| 24 | Security | PARTIAL; SEC findings | Dedicated security checklist below; no live penetration test completed. |
| 25 | Responsive/browser | NOT RUN | 320/375/768/desktop widths, 200% zoom, target Chrome/Edge/Firefox/Safari. |
| 26 | Accessibility | NOT RUN | Keyboard/focus trap, screen reader, contrast, error announcements, reduced motion. |
| 27 | Performance | PARTIAL: build-size evidence only | Browser timings, API percentiles, query plans, memory/CPU with representative data. |
| 28 | Load/stress/endurance | NOT RUN | Dedicated test environment; defined concurrent users/rate and recovery objectives. |
| 29 | Date/timezone | PARTIAL: source/unit evidence | Business midnight vs server UTC, leap/month/year boundaries, receiving retries, late sales. |
| 30 | Integration/E2E | NOT RUN against real services | PO → receive → stock → sale → cash → replacement → reports/audit with independent reconciliation. |
| 31 | Regression | PASS for existing automated commands only | Browser and real-DB regressions; replace misleading acceptance tests. |
| 32 | Deployment/backup | NOT RUN live | Node 24, HTTPS/headers, secrets/access policies, health, replica set, restores and rollback. |
| 33 | User acceptance | NOT RUN | Owner/cashier/staff validate actual business rules and exception handling. |

## Dedicated website security checklist

| Control | Evidence/status | Verification still needed |
| --- | --- | --- |
| MFA/password/login recovery | Existing tests pass; SEC-03 | End-to-end account takeover/recovery and session eviction. |
| OTP abuse | Code uses `Math.random()` for OTP generation and increments attempts without a per-record rejection threshold in examined auth paths; IP rate limit exists | Cryptographic generation and per-account/challenge attempt policy review; resend races/distributed guessing. Prediction was not demonstrated. |
| Authorization | SEC-02, SEC-04, FUN-02 | Every method/endpoint, current role and permission, ownership changes. |
| Tenant isolation/IDOR | Owner filters present in examined business mutations; OFF-01 | Adversarial two-business API/storage/export tests. |
| Session cookies/revocation | HttpOnly, SameSite=Lax, production Secure configured; SEC-03/05 | Actual proxy/cross-origin cookie behavior, multiple workers, Redis outage and stolen-session eviction. |
| CSRF | Signed double-submit cookie/header code present | Test real global stack: missing/mismatched/invalid signatures, cross-site POST, expiry and concurrent token refresh. Simulated CSRF table is not evidence. |
| XSS/HTML/printing | Request sanitizer and React rendering present; print HTML paths inspected | Stored/reflected/DOM payloads, SVG/data URLs, receipt windows, email HTML and CSP enforcement. |
| Injection/query abuse | Zod and mongo-sanitize present; some search fields reach raw regex | NoSQL operator payloads, bounded regex/input tests, malformed identifiers. No database stress payloads executed. |
| CSV exports | SEC-07 | Spreadsheet import modes and every exporter. |
| File/image inputs | No complete upload/storage assessment | Content/type/size validation, SVG behavior, external image handling, access control. |
| Rate limits/availability | Global/auth/OTP/write limits present; SEC-04 | Worker-shared counters, proxy-IP spoofing, account-targeted abuse, body size/depth, resource limits. |
| Secrets/exposure | No matching tracked `.env`/key paths in current index | Git history, built assets/source maps, logs, backup dumps, provider keys, rotation and secret access. |
| Dependencies | SEC-06 | Advisory applicability, compatible remediation, lockfile/build artifact verification. |
| HTTPS/CORS/CSP/headers | Helmet, configured CORS, optional HTTPS/HSTS middleware; static Vercel hosting configured | Live TLS and both frontend/API origins; do not assume Express headers protect Vercel static responses. |
| Outbound calls/SSRF | AI route lacks guard; dependency advisories include conditional SSRF cases | Reachable URL inputs, mail transports, egress controls and provider access. No SSRF exploit established. |
| Logging/audit/alerts | SEC-01; audit helpers and suspicious-action logging present | Secret redaction, retention/access, tamper protection and actionable alerts. |
| Financial/inventory abuse | DATA-01/02/07 | Price/discount/tax/quantity tampering, large values, duplicate delivery, ownership and concurrency. |
| Backups/incident response | NOT RUN | Restore rehearsal, recovery objectives, session/key revocation procedure, incident contacts. |
| Phishing/domain/email | NOT RUN | SPF/DKIM/DMARC, trusted domain/link handling, staff phishing-response practice. No messages sent. |

## Six-state manual acceptance template

Apply to Dashboard, Catalog, Stock, Inventory Status, Suppliers, POs, Receiving, POS, Transactions, Replacements, Cash, Reports, Notifications, Staff and every Settings tab. These manual scenarios remain NOT RUN.

| State | Steps | Required result |
| --- | --- | --- |
| Success | Complete one valid operation; compare linked records and refetch | Confirm correct record/reference only after required writes commit; one set of effects. |
| Empty | Use new account/no records, then a populated account with unmatched filters | Distinguish no data from no matches; offer permitted create/reset-filter action. |
| Error | Fail initial load, one dependent fetch, and a save | Safe message; valid content/inputs preserved; no invented zero totals; outcome/retry clear. |
| Processing | Throttle response; double-click; attempt close/back/navigation | Contextual loader; synchronous duplicate guard; no misleading outcome during an in-flight mutation. |
| Edge cases | Expire/revoke session, archive selected record, alter stock concurrently, submit boundaries, narrow layout | Current server validation and permissions; stable layout; no unauthorized/partial records. |
| Recovery | Lose a committed response; reconnect/reload; retry same key | Original result reconciled without duplicate stock/cash/audit effects; work and pending receipts preserved. |

## Release follow-up order

1. Resolve and retest DATA-07, SEC-01/02/03/04/05, OFF-01, DATA-01/02; determine SEC-06 applicability and remediation.
2. Use an isolated MongoDB replica set, two business tenants, representative staff permission sets, mail/AI stubs, and dedicated browsers to execute all remaining integrity and security scenarios.
3. Close Medium findings and run the full state/role/browser/report matrix; reconcile balances and stock independently.
4. Verify deployed headers, secrets, shared revocation/rate limits, Node 24 behavior, backup restoration and UAT. Record exact evidence for each Pass/Fail/Blocked/Not Run.

No application remediation was requested or performed. This report is a reviewable assessment and execution record, not a claim that all possible vulnerabilities or workflows have been tested.
