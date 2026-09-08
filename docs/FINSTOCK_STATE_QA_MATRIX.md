# FinStock state and recovery QA matrix

This is a living feature inventory. Update the affected rows in every change.

Test notation: **S** = client lint/production build, **A** = automated server test suite, **M** = manual scenario. “M pending” is intentional and must not be represented as a passed interaction test.

| Module / feature | Success | Empty | Error | Processing | Edge case | Recovery | Implemented | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Global shell / connectivity | Reconnected banner | N/A | Offline banner | Reconnect status | Network loss during work | Retry/automatic refresh path | Yes | S; M pending |
| Authentication / session | Welcome identifies user | N/A | Safe login/session/reset error | Submit disabled/busy | Expired token, unsafe return URL, OTP resend abuse | Sign in and restore safe owner route; resend cooldown | Yes | S + A; M pending |
| Route permissions | Allowed page renders | N/A | Clear access-required state | Route check | Direct URL without permission | Back or available-page action | Yes | S; M pending |
| Dashboard | Loaded live metrics | Contextual sales, inventory-health, and receiving states | Failed sources identified | Skeleton, no fake zeros | Partial endpoint failure | Retry dashboard data; links to source modules | Yes | S; M pending |
| Product catalog | Product action confirmation | No products vs no matches; contextual wizard states | Contained load/mutation message | Table skeleton, guarded save | Archived/stale record, long data | Retry/clear filters/add product; preserve form | Yes | S; M pending |
| Stock management | Product and movement identified | No movements vs no matches; searchable picker state | Safe atomic failure message | Skeleton and guarded adjustment | Duplicate click, stale stock, negative stock | Stable request key; clear filters/record stock/refresh conflict | Yes | S + A; M pending |
| Inventory status | Accurate stock summaries | Full no-inventory/no-match panel plus compact mobile state | Partial/full source warning | Skeleton | Sales source unavailable | Clear filters or open Product Catalog | Yes | S; M pending |
| Suppliers | Supplier action confirmation | No suppliers vs no search matches | Existing recoverable errors | Existing guarded actions | Archived supplier | Clear search/add supplier/restore/retry | Yes | S; M pending |
| Purchase orders | PO number and impact confirmed | No POs vs filters; supplier/product picker guidance | Safe create/load errors | Guarded submit | Duplicate submission, archived supplier | Clear filters/create PO/manage supplier or products | Yes | S + A; M pending |
| Receiving | Receiving/PO/stock impact confirmed | No receipts vs search; fully received state | No-change transaction failure | Guarded submit | Over-receipt, stale PO, duplicate click | Clear search/view POs; atomic/idempotent retry | Yes | S + A; M pending |
| Inventory reports / insights | Report data shown after load | Full-section ungenerated insight state; contextual table/chart states | Retryable report error | Skeleton; full-section insight generation state | Partial source data, extreme values, constrained layouts | Clear report filters/regenerate/change range | Yes | S; M pending |
| Point of sale | Transaction reference and effects | Empty cart; catalog missing vs no matches | No-sale-recorded message | Checkout guarded synchronously | Insufficient stock, duplicate finalize | Clear filters/open Product Catalog; cart retained | Yes | S + A; M pending |
| Transactions | Transaction list/detail | No transactions vs no matches; missing line items | Full/partial safe error | Skeleton | Missing linked record | Retry/clear filters | Yes | S; M pending |
| Item replacements | Replacement reference/status | No requests vs no matches; transaction/detail context | Form/list errors retain data | Guarded existing workflow | Original sale/status/stock conflicts | Retry/new replacement/clear filters | Yes | S + A; M pending |
| Payments and cash | Existing balance/action confirmations | Ledger, cash-sale, adjustment, chart, and reconciliation states | Safe retryable load/action errors | Shared skeleton and existing busy states | Count difference and invalid amount | Clear filters/add adjustment/retry/reconciliation | Yes | S + A; M pending |
| Sales reports / insights | Loaded/exported report | Full-section ungenerated insight state; contextual tables/charts/details | Retryable report error | Skeleton; full-section insight generation state | No completed sales, custom ranges, constrained layouts | Reset insight filter/regenerate/change range | Yes | S; M pending |
| Notifications page | Action confirmation | No history vs no filter matches; detail selection prompt | Safe full/partial error | Shared processing state | Background refresh failure | Retry/clear filters | Yes | S + A; M pending |
| Notification bell | Unread state updates | Compact contextual no-notifications state | Compact shared load failure | Compact shared processing state | Polling/focus refresh failure | Retry | Yes | S; M pending |
| User management | User identified on save | No users vs no matches with contextual action | Load/save errors retain form | Guarded save and table state | Duplicate submit, permissions, archived user | Retry/clear/add/restore | Yes | S; M pending |
| Company settings / branding | Settings saved confirmation | Valid blank optional fields | Load retry and retained failed edits | Skeleton and guarded save | Invalid logo/contact/email, MFA failure | Retry; cancel restores server state | Yes | S + A; M pending |
| Account and security settings | Existing profile/password confirmation | N/A | Existing field/action errors | Existing guarded actions | Password policy, wrong current password | Correct fields and retry | Baseline reviewed | S; M pending |
| Settings activity / archive | Existing restore/detail feedback | No activity/nothing archived vs filtered matches | Contained module errors | Shared module loading states | Restricted restore permissions | Filter reset/restore retry | Yes | S; M pending |
| Audit log | Activity details shown | No entries vs no matches | Safe retryable load error | Skeleton | Large history/filter combinations | Retry/reset filters | Yes | S; M pending |

## Current verification record

- Client ESLint: passed with no errors or warnings.
- Client production build: passed.
- Server automated tests: 15 suites / 73 tests passed, including stock quantity, adjustment direction, and transaction-unavailable safety checks.
- Manual browser scenarios: pending. Prioritize POS duplicate submission, receiving rollback, stock conflict, session expiry, offline reconnect, permission denial, and narrow-screen modal/table behavior.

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
