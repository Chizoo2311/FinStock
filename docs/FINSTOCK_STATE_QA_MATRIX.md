# FinStock state and recovery QA matrix

This is a living feature inventory. Update the affected rows in every change.

POS compact status: the notice is hidden when online with no pending sales, session error or sync error. Offline/pending states show a short status and pending count/amount; sync diagnostics and pending receipt recovery are collapsed. Background polling does not display an empty syncing banner. Successful sync clears the notice. Catalog-empty/error states continue using the product panel. Browser checks for reconnect, narrow layout and expanded receipt recovery remain manual.

Offline sync diagnostic update: HTTP 503 transaction-configuration errors retain pending receipts/request IDs and display a safe actionable server message. Automated queue regression covers this recovery path. Administrator service setup and actual delivery of the cashier's existing queue require local runtime/browser verification; do not infer sync success from Wi-Fi or a connected database health response.

2026-09-10 runtime follow-up: local replica-set setup completed; primary readiness and a read-only transaction passed. Both reported pending sales reached the database with their original request IDs (PHP 312.48 and PHP 480.48). Browser pending-status/receipt presentation and physical printer checks remain manual.

Test notation: **S** = client lint/production build, **A** = automated server test suite, **M** = manual scenario. “M pending” is intentional and must not be represented as a passed interaction test.

| Module / feature | Success | Empty | Error | Processing | Edge case | Recovery | Implemented | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Global shell / connectivity | Reconnected banner | N/A | Offline banner | Reconnect status | Network loss during work | Retry/automatic refresh path | Yes | S; M pending |
| Authentication / session | Welcome identifies user | N/A | Safe login/session/reset error | Submit disabled/busy | Expired token, unsafe return URL, OTP resend abuse, initial reset form centered before OTP expansion | Sign in and restore safe owner route; resend cooldown | Yes | S + A; M pending |
| Route permissions | Allowed page renders | N/A | Clear access-required state | Route check | Direct URL without permission | Back or available-page action | Yes | S; M pending |
| Dashboard | Loaded live metrics | Contextual sales, inventory-health, and receiving states | Failed sources identified | Skeleton, no fake zeros | Partial endpoint failure | Retry dashboard data; links to source modules | Yes | S; M pending |
| Product catalog | Product action confirmation | No products vs no matches; contextual wizard states | Contained load/mutation message | Table skeleton, guarded save | Archived/stale record, long data | Retry/clear filters/add product; preserve form | Yes | S; M pending |
| Stock management | Product and movement identified | No movements vs no matches; searchable picker state | Safe atomic failure message | Skeleton and guarded adjustment | Duplicate click, stale stock, negative stock | Stable request key; clear filters/record stock/refresh conflict | Yes | S + A; M pending |
| Inventory status | Accurate stock summaries | Full no-inventory/no-match panel plus compact mobile state | Partial/full source warning | Skeleton | Sales source unavailable | Clear filters or open Product Catalog | Yes | S; M pending |
| Suppliers | Supplier action confirmation | No suppliers vs no search matches | Existing recoverable errors | Existing guarded actions | Archived supplier; aligned add/edit forms at constrained widths | Clear search/add supplier/restore/retry | Yes | S; M pending |
| Purchase orders | PO number and impact confirmed | No POs vs filters; supplier/product picker guidance | Safe create/load errors | Guarded submit | Duplicate submission, archived supplier | Clear filters/create PO/manage supplier or products | Yes | S + A; M pending |
| Receiving | Receiving/PO/stock impact confirmed | No receipts vs search; fully received state | No-change transaction failure | Guarded submit | Over-receipt, stale PO, duplicate click | Clear search/view POs; atomic/idempotent retry | Yes | S + A; M pending |
| Inventory reports / insights | Report data shown after load | Full-section ungenerated insight state; contextual table/chart states | Retryable report error | Skeleton; full-section insight generation state | Partial source data, extreme values, constrained layouts, consistent scrollable tables | Clear report filters/regenerate/change range | Yes | S; M pending |
| Point of sale / offline cash | Durable local receipt with pending status; server-confirmed receipt after sync; separate pending cash total | Empty cart, unprepared catalog, no products vs no matches, no device sales | Cart preserved on storage failure; queued paid sales retained on sync error; known expired session blocks payments | Synchronous checkout guard, device lock, sync busy state | Signed 24-hour prices, no offline discounts, stale stock, response loss, multi-tab clicks, storage failure, delayed/cross-day sync, constrained panel | Same request ID retries, Sync now, receipt reopening, owner conflict review; production app shell cache | Yes | S + A; M pending; see OFFLINE_POS.md |
| Transactions | Transaction list/detail with N/A for an unnamed customer and the recording account as cashier | No transactions vs no matches; missing line items | Full/partial safe error | Skeleton | Missing linked record or legacy cashier audit | Retry/clear filters | Yes | S + A; M pending |
| Item replacements | Replacement reference/status; original transaction excludes payment method and identifies customer/cashier | No requests vs no matches; no transaction lines; no replaceable quantity | Safe inline workflow/list errors retain data | Shared processing control and synchronous duplicate guard | Typed quantity min/max, fully replaced/reserved lines, scrollable constrained tables, original sale/status/stock conflicts | Stable request key accepted by client/server; retry/change transaction/new replacement/clear filters | Yes | S + A; M pending |
| Payments and cash | Existing balance/action confirmations; synced offline sales use original business date | Ledger, cash-sale, adjustment, chart, and reconciliation states | Safe retryable load/action errors | Shared skeleton and existing busy states | Count difference, invalid amount, late offline sales flag finalized counts for review while preserving original count | Sync device sales before counting; review updated ledger for late arrivals; clear filters/add adjustment/retry | Yes | S + A; late-sync M pending |
| Sales reports / insights | Loaded/exported report | Full-section ungenerated insight state; contextual tables/charts/details | Retryable report error | Skeleton; full-section insight generation state | No completed sales, custom ranges, constrained layouts, consistent scrollable tables | Reset insight filter/regenerate/change range | Yes | S; M pending |
| Notifications page | Action confirmation | No history vs no filter matches; detail selection prompt | Safe full/partial error | Shared processing state | Background refresh failure | Retry/clear filters | Yes | S + A; M pending |
| Notification bell | Unread state updates | Compact contextual no-notifications state | Compact shared load failure | Compact shared processing state | Polling/focus refresh failure | Retry | Yes | S; M pending |
| User management | User identified on save | No users vs no matches with contextual action | Load/save errors retain form | Guarded save and table state | Duplicate submit, permissions, archived user | Retry/clear/add/restore | Yes | S; M pending |
| Company settings / branding | Settings saved confirmation | Valid blank optional fields | Load retry and retained failed edits | Skeleton and guarded save | Invalid logo/contact/email, MFA failure, wide and constrained layouts | Retry; cancel restores server state | Yes | S + A; M pending |
| Account and security settings | Existing profile/password confirmation | N/A | Existing field/action errors | Existing guarded actions | Password policy, wrong current password | Correct fields and retry | Baseline reviewed | S; M pending |
| Settings activity / archive | Existing restore/detail feedback | No activity/nothing archived vs filtered matches | Contained module errors | Shared module loading states | Restricted restore permissions, aligned archive cards and responsive filters | Filter reset/restore retry | Yes | S; M pending |
| Audit log | Activity details shown | No entries vs no matches | Safe retryable load error | Skeleton | Large history/filter combinations | Retry/reset filters | Yes | S; M pending |

## Current verification record

- Client ESLint: passed with no errors or warnings.
- Client production build: passed.
- Server automated tests: 17 suites / 97 tests passed, including replacement request-key schema/uniqueness, POS retry recovery and safe failure messaging, stock quantity, adjustment direction, transaction-unavailable safety checks, unnamed-customer normalization, cashier account attribution, and walk-in analytics preservation.
- Manual browser scenarios: pending. Prioritize replacement/POS duplicate submission and response-loss recovery, receiving rollback, stock conflict, session expiry, offline reconnect, permission denial, and narrow-screen modal/table behavior.

## Supplier form modal layout verification (2026-09-11)

- Edit Supplier now shares Add Supplier's wider two-column desktop layout, responsive single-column fallback, multiline address field, category selection count and guidance, and optional-notes character counter.
- Supplier Information now uses a wider bounded desktop dialog, retains its responsive viewport sizing and header X dismissal, and removes the redundant footer Close action.
- Supplier detail, Add Supplier, and Save Changes primary actions use the same primary-blue pill treatment with normal-weight text; the detail action remains compact and the form actions retain their larger submit sizing.
- Supplier row actions now render above the horizontal table scroller and choose an available viewport direction, preventing the menu header and actions from being clipped while preserving constrained-width table scrolling.
- Supplier initials and the All Suppliers count use fixed equal dimensions and circular presentation across desktop and constrained table layouts.
- Existing edit prefilling, validation, category management, cancellation, submission, and amber edit treatment remain unchanged. No supplier API, record, report, permission, notification, audit, inventory, or financial write path changed.
- Automated verification: client ESLint and production build passed; all 17 server suites / 97 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: compare Add and Edit at desktop, tablet, mobile, and 200% zoom; verify long supplier/address/note values, many custom categories, keyboard navigation, validation failures with retained input, cancel/close, and successful saves.

## User credential email link verification (2026-09-10)

- New staff account credential emails now fall back to the Vercel login URL when `SYSTEM_LOGIN_URL` is not configured.
- If `SYSTEM_LOGIN_URL` is configured in Vercel, that environment value still controls the email link and must be set to the active production login route.
- Automated verification: server controller syntax check passed. Manual scenario pending: create a staff account in localhost and Vercel after SMTP credentials are corrected, then verify the email "Login here" link opens the Vercel `/login` page.

## Sales insight timeout recovery verification (2026-09-10)

- Sales insight generation now gives Gemini a shorter bounded window before returning the existing local forecast fallback, keeping the response inside the client request window.
- The client uses a longer timeout for insight generation than ordinary API calls, and Sales Report chart wrappers now keep stable minimum dimensions during responsive layout changes.
- Sales insight table columns now use the same bounded, compact scroll contract as Inventory Reports so wide screens do not spread the prioritization columns apart unnecessarily.
- Inventory and Sales insight generation now skip directly to local forecast fallback when `GEMINI_API_KEY` is missing and use a shorter default Gemini wait on Vercel before falling back.
- Automated verification: server route syntax check, client production build, forced missing-key fallback smoke test, and forced Gemini-timeout fallback smoke test passed. Manual scenario pending: generate Sales and Inventory Insights on Vercel with normal network and no completed sales; confirm fallback insight data or a clear empty/error state appears without a browser timeout.

## Empty-state design verification (2026-09-08)

- Shared full, compact, table-row, and inline empty-state treatments implemented across all routed owner modules.
- Client ESLint and production build passed. The build retains existing chunk-size and SweetAlert mixed-import warnings.
- Server automated tests passed: 15 suites / 73 tests. No API, calculation, record, permission, notification, audit, or business write path changed in this presentation-only update.
- Manual scenarios pending: verify first-use and filtered states in every module; desktop/mobile Inventory Status; narrow POS cart; notification bell and page; purchase-order and receiving modals; report tables/charts; keyboard focus on recovery actions; long translated-style copy; and 200% zoom/constrained layouts.

## Report insights layout verification (2026-09-08)

- Inventory and Sales ungenerated and processing insight states now span the complete card body while keeping the header and controls available.
- The ungenerated-state information divider now reaches both card edges without widening the centered supporting copy.
- Client lint and production build passed.
- Server automated tests passed: 15 suites / 73 tests. No API, calculation, record, report data, permission, notification, audit, or business write path changed in this layout-only update.
- Manual scenarios pending: verify both insight cards before generation and while generating at desktop, tablet, mobile, and 200% zoom widths.

## POS customer and cashier attribution verification (2026-09-09)

- New POS sales persist `N/A` when Customer Name is blank and preserve anonymous/walk-in cash analytics classification.
- New sale records use the authenticated account's current full name for Cashier. Legacy sales with an empty cashier recover the account name from their atomic sale-create audit when that audit is available.
- Item Replacements no longer displays Payment Method in transaction details, selected-transaction summaries, review, or saved-request details.
- Compact Item Replacements quantity labels consistently use the `Qty: 5` format across transaction, approval, and fulfillment views.
- Client ESLint and production build passed. The build retains the existing chunk-size and SweetAlert mixed-import warnings.
- Server automated tests passed: 16 suites / 78 tests.
- Manual scenarios pending: complete a POS sale with and without a customer name under owner and staff accounts; reopen both new and legacy transactions in Item Replacements; verify a legacy record without a matching create audit remains explicitly `Not recorded`; and check the revised fact grids at desktop, mobile, and 200% zoom widths.

## Item replacement selection and quantity verification (2026-09-09)

- Available affected items can be selected or cleared from either the checkbox or non-control area of the row. Fully replaced or actively reserved quantities stay unavailable and now explain why.
- Replacement quantity uses the POS-style segmented minus/input/plus control. It accepts typed whole numbers, clamps values to the authoritative available quantity, and keeps required/minimum/maximum feedback beside the affected line.
- Empty, loading, validation, request, offline/session, and recovery messages render inside the replacement dialog. The Set Reason and Resolution validation no longer depends on a toast behind the modal.
- Footer Cancel/Back and Next controls share dimensions across wizard steps, and the Set Reason and Resolution pill keeps a single-line label with a constrained-layout fallback.
- Replacement create retries reuse a per-attempt request key; the server returns the original replacement for duplicate delivery, protected by an owner-scoped unique index. Stock, movements, cash settlement, reports, notifications, and audit semantics are otherwise unchanged.
- Automated verification: client lint/build and server replacement/full suites. Manual scenarios pending: select/unselect mixed-availability lines; type blank, zero, above-maximum, and large quantities; retry after offline/session/stale failures; double-click every Next/Submit entry point; and check desktop, tablet, mobile, 200% zoom, long product names, and keyboard navigation.

## Replacement and POS completion regression verification (2026-09-09)

- Original-transaction and affected-item tables now keep bounded horizontal and vertical scroll regions instead of clipping rows. The affected-item table remains reachable when every line is unavailable.
- Replacement Review & Submit sections no longer shrink their bodies out of view, and the duplicate center Cancel action was removed. Quantity and catalog controls override the owner-wide pill theme where it previously broke their internal layout; select arrows use an inset hit area.
- Replacement creation now accepts the same request key that the client sends, closing the strict-schema rejection while retaining owner-scoped idempotency and atomic request/audit creation.
- POS Complete Payment uses a smaller bounded dialog with independently scrolling details and order items, plus deliberate space between the content and footer actions.
- Retryable POS completion responses are automatically reconciled once with the same request key. If confirmation still fails, the cart remains intact and a safe inline recovery state replaces the vague Server error toast; stock, movement, sale, discount audit, and notification behavior remain on the existing atomic server path.
- Automated verification: client ESLint and production build passed; all 16 server suites / 82 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: verify replacement tables and review content at desktop, tablet, mobile, and 200% zoom; submit same/exchange/shortage requests; simulate timeout/5xx before and after POS commit; retry with the same key; and verify one sale, one stock deduction, one movement set, one audit trail, and one receipt.

## Settings workspace layout verification (2026-09-09)

- Every Settings tab now uses one balanced shared page inset instead of stacking page, tab, and body padding. Cards remain content-height rather than stretching into unused vertical space, while longer Account & Security content keeps normal page scrolling.
- Archive filters and results now share identical outer edges and box sizing. The filter row uses a stable desktop grid, a two-row tablet layout, and a single-column mobile layout so the search, module filter, and Clear action remain aligned without horizontal clipping.
- Loading, restricted, empty, and populated Archive states retain the same full-width card boundary. This was a presentation-only change; settings data, permissions, restore mutations, notifications, and audit behavior were not changed.
- Automated verification: client ESLint and production build passed; all 16 server suites / 82 tests passed. The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: inspect all five Settings tabs at desktop, tablet, mobile, collapsed/expanded sidebar, 200% zoom, empty Archive, filtered Archive, long record names, and a populated Archive table with horizontal scrolling.

## Forgot-password responsive layout verification (2026-09-09)

- The initial email-only form remains vertically centered on desktop, including short CSS viewports caused by browser zoom.
- The short-height, top-aligned overflow layout is enabled only after OTP delivery succeeds and the taller code/password form is shown. Failed OTP requests keep the initial centered layout and preserve the entered email.
- Manual scenarios pending: inspect the initial, sending, failed-send, OTP-sent, resend, validation-error, and successful-reset states at desktop, short-height, 200% zoom, tablet, and mobile sizes.

## Report table visual consistency verification (2026-09-09)

- Inventory Reports and Sales Reports now share the Stock Management table rhythm: uppercase spaced headers, 14px by 20px header padding, 16px by 20px body padding, left-aligned content, clear row dividers, and centered action controls.
- Every report-table wrapper retains its full card width and horizontal scrolling for constrained layouts. Existing loading, empty, error, pagination, filters, report calculations, and detail actions are unchanged.
- Manual scenarios pending: inspect every Inventory and Sales report tab with populated, empty, long-value, large-record-count, tablet, mobile, and 200% zoom states.
