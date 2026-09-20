## Procurement and Transactions mobile layout (2026-09-17)

- Impact: scoped mobile CSS for procurement header, tabs and Transactions table heading. Title occupies its own row; export, primary action, notifications and profile have separate grid cells. Tabs wrap with readable full labels; transaction heading/count align left and controls occupy the next row.
- Success/empty/error/processing/recovery: existing shared states, data, disabled/loading actions, form preservation and retry behavior retained. No mutations, stock/cash calculations, permissions, notifications, audit, records or reports changed.
- Manual checks pending: 320/375/540/767px widths, zoom, each procurement tab, permission-hidden actions, notification/profile menus, Transactions empty/filtered/loading/error states, keyboard navigation and desktop regression.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## Inventory Health tooltip layering (2026-09-17)

- Follow-up: removed the reserved top lane. Tooltip follows pointer movement beside the hovered side of the ring with an 8px gap; near viewport edges it uses the nearest vertical side. Fixed tooltip dimensions keep its positioning predictable, and movement animation is disabled. Manual hover across each slice, narrow-screen/zoom and viewport-edge checks pending; data and async state behavior unchanged.

- Impact: inventory chart presentation only. Tooltip sits above the donut's center total; title and count use explicit line spacing and a grid gap. Counts, calculations, permissions, records, reports, notifications and audit behavior remain unchanged.
- Success/empty/error/processing/recovery: existing dashboard and inventory states retained; tooltip still renders only with active chart payload. No asynchronous behavior added.
- Manual checks pending: hover each nonzero stock segment, move pointer away, check large counts and mobile/zoom layouts; confirm center text cannot paint over the tooltip.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed; existing SweetAlert mixed-import and bundle-size build warnings remain.

## Recent Activity below products and quick actions (2026-09-17)

- Impact: dashboard layout only. Recent Activity now spans the right-side area below Top Products by Quantity and Quick Actions; Operational Status remains on the left. Cards use content height instead of stretching to the tallest column. Activity entries use a vertical list with separators.
- Success/empty/error/processing/recovery: existing live activity records, module/time metadata, View System Activity permission check, empty/error states, retry handler and dashboard loading behavior retained. No changes to API calls, calculations, records, reports, notifications or audit writes.
- Edge cases: right-side cards wrap based on available width; the full layout stacks on narrow screens. Missing permission-filtered cards leave remaining cards usable; activity headers wrap and long activity titles retain wrapping.
- Manual checks pending: desktop/tablet/mobile, zoom, sidebar collapse, restricted permissions, activity empty/error/retry and navigation to System Activity.
- Automated verification: client lint/build and all 21 server suites (142 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## Operational Status responsive panels (2026-09-17)

- Impact: dashboard Operational Status CSS only. Purchase-order, receiving, replacement and inventory counts, source loading, permissions, routes, records, calculations, reports, notifications and audit behavior are unchanged.
- Success/empty/error/processing/recovery: retains existing dashboard data and shared state handling; this presentation change adds no asynchronous operation.
- Edge cases: panels adapt to their available width with a 230px preferred minimum, then stack in narrower cards; consistent padding, separated panels, flexible count columns, wrapping labels and non-shrinking link arrows prevent the four-column crowding. Keyboard focus is visible and permission-filtered groups fill available space.
- Manual verification pending: authenticated dashboard at desktop/tablet/mobile and 200% zoom, expanded/collapsed sidebar, large counts, restricted group visibility, loading/error/retry and keyboard navigation.
- Automated verification: client lint and production build passed; all 21 server suites / 142 tests passed. Build retains existing SweetAlert mixed-import and bundle-size warnings.

## Login and forgot-password expiry text (2026-09-17)

- Impact: removed the remaining "This code will expire in" text from forgot-password verification. Login already omits this text. Code expiry state, server validation, resend cooldowns, emails, permissions, records, notifications and audit behavior are unchanged; no inventory/financial workflow is affected.
- Success/empty/processing: existing verification/reset confirmation, blank-code validation and busy/disabled controls retained.
- Error/edge/recovery: expired codes remain blocked with an actionable request-new-code message; resend controls and input preservation remain unchanged. Offline/session and duplicate-request handling retain existing behavior.
- Manual verification pending: login and forgot-password at desktop/mobile widths, expiry while open, resend, offline retry and successful verification/reset.
- Automated verification: client ESLint and production build passed; 3 authentication/password-reset server suites (28 tests) passed. Existing SweetAlert mixed-import and bundle-size build warnings remain.

## POS receipt modal auto-close after print (2026-09-12)

- Impact: after the POS receipt print dialog opens and the browser returns from the print flow, the Payment Successful modal now closes automatically. Receipt preparation failures still keep the modal open so the cashier can retry.
- Success/error/recovery: successful online and pending offline receipts keep the same printable content and print-frame flow; failed print preparation reports a retryable error and preserves the receipt modal.
- No mutation changes: sales, offline save/sync, stock, cash, reports, notifications and audit records are unchanged; this is display-flow only after receipt creation.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for print complete, print cancel, blocked print dialog, fullscreen restore and thermal-printer output.

## Shared animated module loading state (2026-09-17)

- Initial module fetches now use one shared animated FinStock loading state instead of blank-looking skeleton rows. The design uses a continuously rotating blue/gold emblem, staggered moving dots, the FinStock wordmark, and the existing brand palette.
- The full-module loader is centered directly in the available content region without its own border, card surface, or rounded container. Its emblem, wordmark, dots, and copy use a reduced scale on desktop and constrained layouts; compact embedded loading remains smaller still.
- Shared success, empty, error, restricted, and processing states follow the same borderless presentation. Their icon, message, recovery actions, and compact/table variants are centered inside the surrounding module area instead of creating a second nested card.
- Table-row and inline empty states now explicitly neutralize feature-level row backgrounds, borders, shadows, and left alignment. The surrounding table or module remains the only container, including filtered-empty states with recovery actions such as Clear filters.
- Visible loading copy remains contextual to each destination (for example dashboard, products, inventory status, purchase orders, transactions, reports, settings, and cash records). Legacy labels beginning with “Loading” are presented as “Preparing” plus the relevant module name rather than a generic “Loading...” message.
- Compact embedded fetches use a smaller loader, while button-level processing continues to use the existing inline spinner so users retain the surrounding form or record context. All variants expose `role="status"`, polite live announcements, and `aria-busy`; reduced-motion preferences slow the animations.
- Success, empty, error, permissions, retry/recovery, records, calculations, notifications, audit entries, and all server mutation paths are unchanged. Manual checks remain pending for each module’s first load, slow/offline recovery, compact settings panels, mobile/tablet/desktop, and 200% zoom.

## Payments and cash table width consistency (2026-09-17)

- Cash ledger, Completed Cash Sales, and Cash Adjustments tables now fill their available card width on wide screens instead of shrinking to their column content. Empty states therefore span the full table card without a blank strip on the right.
- Existing minimum table widths and horizontal scroll containers remain in place for tablet, mobile, constrained layouts, and large financial values. Populated rows, pagination, export, filters, empty-state actions, and financial calculations are unchanged.
- This is presentation-only: no cash balance, opening cash, sale, adjustment, reconciliation, report, permission, notification, or audit mutation path changed.
- Automated verification: client lint, production build, and diff whitespace checks run for this change. Manual checks remain pending for all three tabs with empty/populated data, horizontal scroll, narrow layouts, and 200% zoom.

## POS receipt device reference visibility (2026-09-11)

- Impact: POS receipt now shows the device `clientRequestId` only while a cash sale is still saved locally with `pendingSync: true`. Online completed sales and already-synced offline receipts show the normal official receipt reference without the device recovery ID.
- Success/error/recovery: completed online sales keep their receipt, payment summary and print flow. Pending offline sales still expose the device reference on-screen so staff can recover or review the local sale before server confirmation.
- No mutation changes: sale creation, offline save, sync, stock reservation, cash, reports, notifications and audit paths continue unchanged; this is display-only.
- Verification: client lint/build and server tests rerun. Manual checks remain pending for online sale receipt, pending offline receipt, synced offline receipt, print preview and physical printer output.

## Shared owner action menu overflow (2026-09-11)

- Impact: applied the same fixed portal action-menu behavior to User Management staff rows, Supply & Procurement supplier rows, and Supply & Procurement purchase-order rows. Quick Actions now anchors to the clicked ellipsis, can extend past scrollable table containers, and no longer creates an internal table scrollbar.
- Success/empty/error/processing: user edit/status/archive, supplier view/edit/status/archive, and purchase-order view/receive/cancel/archive actions keep their existing confirmation, guarded mutation and recovery paths. Empty/loading/error table states are unchanged.
- Edge cases/recovery: menus use their actual rendered height for placement, open above the clicked trigger when needed, stay within the viewport, and reposition during table/page scroll instead of disappearing immediately.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for User Management lower rows, supplier lower rows, PO lower rows, narrow viewport, 200% zoom, outside-click close, and scrolling while a menu is open.

# FinStock state and recovery QA matrix

This is a living feature inventory. Update the affected rows in every change.

## Product catalog action menu overflow (2026-09-11)

- Impact: product row/card action menus now render as a fixed portal overlay outside the scrollable table/card containers, so opening Quick Actions no longer increases the table height or creates an extra internal scrollbar. The menu still closes on outside click, page scroll, resize, and after View/Edit/Archive actions.
- Success/empty/error/processing: product loading, empty states, filters, save/archive confirmation and guarded mutations continue through the existing catalog paths. This is presentation-only and does not change product, stock, supplier, report, notification or audit writes.
- Edge cases/recovery: the menu is clamped inside the viewport using its actual rendered size, opens directly above the clicked trigger when there is not enough room below, and repositions during table/page scroll instead of closing immediately.
- Verification: client lint/build and server tests rerun. Manual browser checks remain pending for desktop table lower rows, mobile cards, narrow viewport, 200% zoom, keyboard focus, outside-click close and scrolling while the menu is open.

## Supplier create phone validation (2026-09-11)

- Impact: supplier create/update route validation now accepts the same Philippine mobile format the Supply & Procurement form submits (`+639XXXXXXXXX`). Client supplier-create error handling also surfaces the first field-level validation message when the API returns a Zod validation error.
- Success/error/recovery: valid supplier submissions no longer fail route validation because of the `+` prefix; invalid phone formats still return a clear validation message and preserve the filled supplier form for correction.
- No mutation side effects changed: supplier duplicate checks, supplier save, audit logging, purchase orders, receiving, product supplier associations and reports continue through the existing controller/model paths.
- Verification: supplier route validation regression added for accepted `+639...` format and rejected `09...` format; client lint/build and server tests rerun. Manual supplier add/edit in browser remains pending.

## POS clear-order and receipt print fullscreen behavior (2026-09-11)

- Impact: Clear Order now targets the active fullscreen POS container, so its confirmation appears above the full-view POS instead of behind it. Receipt printing now prepares a hidden in-page print frame instead of opening and immediately closing a popup window; the receipt modal stays open after printing and attempts to restore POS fullscreen if the browser exited it for print.
- Success/empty: clearing a populated cart still requires confirmation and then resets cart, discount, customer/payment fields and sale retry state; empty carts do not show Clear Order. Receipt success modal keeps its print action and shows a preparing state while the browser print dialog is being opened.
- Error/recovery: canceling Clear Order preserves the full order. Print preparation failure keeps the receipt open and shows a retryable error. Browser print dialogs are modal browser UI, so the app behind them cannot be clicked until the dialog is closed. If browser policy blocks fullscreen restore after print, users are told to click Full View again.
- Processing/edge cases: duplicate receipt print clicks are disabled during print preparation. No inventory or financial mutation path changed; sales, stock, cash, reports, notifications and audit records continue through the existing checkout/sync flow.
- Verification: client lint/build and all 17 server suites (97 tests) passed; diff whitespace check passed. Manual scenarios pending: fullscreen clear-order confirmation, print from fullscreen across target browsers, fullscreen restore after cancel/complete print dialog, repeated print, close receipt after print and physical printer output.

- Follow-up print alignment: POS receipt print CSS now mirrors the Transactions receipt width, body padding, typography, row grid, divider and total styling to avoid side clipping on 58mm printers. The device request reference remains available in the on-screen POS receipt for pending/offline recovery but is hidden from the printed customer receipt. No sale, stock, cash, report, notification or audit calculations changed. Automated checks passed again; manual thermal-printer output comparison remains pending.

## Item replacement receipt print alignment (2026-09-11)

- Impact: replacement receipt print CSS now uses a narrower 46mm centered printable body on 58mm paper, compact receipt typography, max-content price columns and wrapping for transaction numbers, item names and settlement labels. The settlement row stacks its long value on print so "Additional Amount Paid by Customer" cannot push outside the paper edge.
- Follow-up: removed the separate "Settlement" label from the customer replacement receipt. The settlement result now appears as its own left-aligned section heading, matching "Original Item(s)" and "Replacement Item(s)", with the amount on the row below.
- Follow-up list layout: the Item Replacements results table now spans the full panel width instead of sizing to content, with fixed proportional columns so the Actions column reaches the right side and long values wrap inside their cells.
- No mutation changes: replacement completion, stock release, cash settlement, replacement reports, transactions, notifications and audit details still use the existing persisted replacement record.
- Verification: client lint/build and server tests rerun; manual thermal-printer output comparison remains pending for long transaction numbers, long item names, paid/refund/equal settlements and different driver margins.

## POS discount action placement (2026-09-11)

- Impact: moved the existing Add/Edit discount button from the fixed checkout summary into the scrollable cart list, directly after all selected products. One product puts it second; ten products put it eleventh. Removed its old footer margin and prevented flex shrinking. Totals and payment action retain their footer placement.
- Success/empty: applied discount label and amount still update; the action is absent for an empty cart and users without discount permission. Error/recovery: the same discount dialog preserves draft validation and edit/remove actions. Processing: existing sale confirmation/save guards remain unchanged. Edge cases: ordering follows add/remove operations automatically and the action scrolls with long carts; offline discounted-sale restrictions remain enforced.
- No financial mutation changes: discounts, subtotal, VAT, total, server validation, stock, cash, reports, notifications and audit continue through the existing calculation and checkout paths.
- Verification: client lint/build and all 17 server suites (97 tests) passed; diff whitespace check passed. Build retains existing mixed-import/chunk-size warnings. Manual scenarios pending: 0/1/10 products, add/remove/reorder, applied discount edit/remove, restricted user, offline checkout, keyboard access and narrow/fullscreen scrolling.

## Compact POS cart items (2026-09-11)

- Final arrangement: name at the upper left and Remove at the upper right; second row uses SKU, centered quantity selector and right-aligned line total. Removed the unit-price display next to SKU. Equal flexible outer columns keep quantity centered, names reserve space for Remove, and large totals can wrap. This is presentation-only: quantities, total calculations and all downstream writes remain unchanged.
- Final verification: client lint/build and all 17 server suites / 97 tests passed; diff whitespace check passed. Manual browser checks remain pending for the revised arrangement, long names/SKUs, large totals, narrow/fullscreen views, quantity validation and keyboard access. Existing success/empty/error/processing/recovery behavior remains intact.

- Follow-up: normal cart items now use two rows: product name/line total, then SKU/unit price/quantity controls. Removed routine stock guidance, including the maximum-reached status text; quantity limits still constrain input and disable increment/decrement appropriately. Actual validation feedback expands the row only when needed, retaining its live region and accessible description references. Long names/SKUs truncate visually with full text in title attributes.
- Follow-up verification: lint/build passed and all 97 server tests passed. Manual two-row layout, narrow screens, long values and quantity-warning checks remain pending. This presentation change adds no async operation or mutation; existing success, empty, processing and recovery behavior continues unchanged.

- Impact: cart presentation only. Removed cart thumbnails, placed SKU/unit price together, reduced padding/gaps and removed minimum card height. Quantity controls and concise stock guidance share a wrapping row; line totals remain in the layout at narrow widths and long names/amounts can wrap.
- Success/empty: adding, updating and removing items retain the existing cart totals and empty-cart action. Error/recovery: quantity corrections and stock-limit feedback remain beside the same accessible controls; entered quantity drafts retain existing recovery behavior. Processing: checkout confirmation and save guards remain intact. Edge cases: offline stock, maximum/minimum quantities and warning/error styling are preserved.
- No write-path changes: sale pricing, inventory, movements, cash, receipts, reports, permissions, notifications and audit records continue through the existing checkout/sync flow.
- Automated verification: client lint/build and 17 server suites (97 tests) passed. Existing build warnings concern mixed SweetAlert imports and chunk size.
- Manual checks pending: populated/empty cart, long names/SKUs, large totals, quantity errors, offline checkout, mobile/fullscreen and 200% zoom layout.

## POS checkout confirmation and offline banner (2026-09-11)

- Impact: GlobalStatus now follows router navigation and hides on POS only; POS device/offline/sync feedback remains available. Checkout uses the shared confirmation dialog before creating a request key or saving a sale.
- Write path reviewed: confirmation -> existing local IndexedDB sale/stock reservation -> sync (or direct discounted checkout) -> authorized sales endpoint -> atomic product stock, sale, stock movements, cash reconciliation and audit writes -> cache invalidation and notifications. Transactions, reports and replacement references continue to consume the same sale records; calculations and permissions are unchanged.
- Success: explicit confirmation shows item count, total, cash received and change; saving retains the existing receipt and pending-sync/completed-sale reference.
- Empty: empty carts cannot proceed to payment. Error/recovery: invalid customer/payment inputs retain validation; cancellation saves nothing and preserves the payment form; failed writes preserve the order and original retry key.
- Processing: synchronous submission lock covers both confirmation and save; Complete Sale is disabled while awaiting confirmation, then shows Saving sale during the existing write operation.
- Edge cases: shared dialog defaults focus to cancellation and supports Escape; confirmation targets the fullscreen element when present and appears above the payment dialog. Existing offline authorization, stale stock, partial response, session/permission and idempotency checks remain on the save/sync paths.
- Automated verification: client lint and production build passed; client offline tests passed (9); server tests passed (17 suites, 97 tests). Build retains SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: offline route navigation between POS and other screens; cancel/Escape then confirm checkout; rapid duplicate clicks; offline and discounted sales; session expiry/stale stock during confirmation; fullscreen, keyboard focus return, mobile, large currency values and 200% zoom. Live database side effects were not manually exercised.

POS compact status: the notice is hidden when online with no pending sales, session error or sync error. Offline/pending states show a short status and pending count/amount; sync diagnostics and pending receipt recovery are collapsed. Background polling does not display an empty syncing banner. Successful sync clears the notice. Catalog-empty/error states continue using the product panel. Browser checks for reconnect, narrow layout and expanded receipt recovery remain manual.

Offline sync diagnostic update: HTTP 503 transaction-configuration errors retain pending receipts/request IDs and display a safe actionable server message. Automated queue regression covers this recovery path. Administrator service setup and actual delivery of the cashier's existing queue require local runtime/browser verification; do not infer sync success from Wi-Fi or a connected database health response.

2026-09-10 runtime follow-up: local replica-set setup completed; primary readiness and a read-only transaction passed. Both reported pending sales reached the database with their original request IDs (PHP 312.48 and PHP 480.48). Browser pending-status/receipt presentation and physical printer checks remain manual.

Test notation: **S** = client lint/production build, **A** = automated server test suite, **M** = manual scenario. “M pending” is intentional and must not be represented as a passed interaction test.

| Module / feature | Success | Empty | Error | Processing | Edge case | Recovery | Implemented | Tested |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Global shell / connectivity | Reconnected banner | N/A | Offline banner | Reconnect status | Network loss during work | Retry/automatic refresh path | Yes | S; M pending |
| Authentication / session | Welcome identifies user after MFA | N/A | Safe credential, MFA, session, and reset errors | Login/verification/resend disabled or locked while busy | Mandatory MFA for every role, pending challenge, refresh/direct URL, expired OTP/session, resend abuse | Repeat primary login after an expired challenge; sign in and restore safe owner route; five-minute OTP resend cooldown | Yes | S + A; M pending |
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
- Server automated tests: 20 suites / 137 tests passed, including global MFA enforcement and pending-route denial, replacement request-key schema/uniqueness, POS retry recovery and safe failure messaging, stock quantity, adjustment direction, transaction-unavailable safety checks, unnamed-customer normalization, cashier account attribution, and walk-in analytics preservation.
- Manual browser scenarios: pending. Prioritize replacement/POS duplicate submission and response-loss recovery, receiving rollback, stock conflict, session expiry, offline reconnect, permission denial, and narrow-screen modal/table behavior.

## Login autofill field-border verification (2026-09-15)

- Email and password pill borders are now painted above the browser autofill layer, preventing saved credentials from erasing the top-center portion of either field.
- Empty, manually entered, browser-autofilled, password-hidden/visible, focused, validation-error, MFA, and submission behavior remain unchanged. No authentication request, session, permission, record, notification, or audit path changed.
- Manual scenarios pending: compare empty and saved-credential autofill in Chrome, Edge, Firefox, and Safari; verify keyboard focus, password visibility, mobile, constrained width, and 200% zoom.

## Forgot-password OTP entry consistency verification (2026-09-16)

- Forgot Password is now a progressive card flow: email entry, OTP verification, password creation, then an in-card success state. Password fields never render before the backend verifies the code, and successful recovery returns to normal login rather than signing the user in.
- The verification stage reuses the shared six-box MFA input, masks the destination email, preserves numeric/paste/keyboard behavior, and displays server-derived five-minute expiry plus a separate 30-second resend cooldown. Session-scoped timing metadata preserves the original server expiry across refresh without storing the OTP.
- Successful OTP verification records `verifiedAt` and issues a short-lived, HttpOnly `password_reset_challenge` cookie bound to the email and reset-record ID. Reset rejects missing, invalid, expired, unverified, or consumed proof; password and proof consumption commit in one database transaction.
- Successful resend invalidates the prior reset record, clears entered digits, and restarts both server-issued timestamps. The server also enforces the 30-second resend boundary; failed resend preserves entered code and password work where applicable.
- Email delivery failure now removes the unusable reset record, returns a safe 502 error, and renders Try Again/Change email recovery without SMTP details. The UI transitions to verification only after confirmed mail delivery.
- Forgot-password delivery, verification, resend, and completion feedback stays inside the recovery card instead of duplicating state in global toast popups that can obscure the form.
- Password requirements, mismatch feedback, duplicate-click locks, offline/server error recovery, show/hide controls, and responsive layout remain available. Password-reset success creates a traceable authentication audit entry without recording codes or passwords.
- Schema compatibility: the optional `verifiedAt` field requires no data migration. Inventory, sales, purchasing, cash, reports, roles, and permissions are unaffected; normal login and MFA use their existing endpoints and records.
- Automated verification: focused password-reset controller coverage added for timing, delivery failure, proof issuance, bypass rejection, and transactional completion. Client lint, production build, focused tests, and full server suite results are recorded with this change.
- Manual scenarios pending: live email delivery, incorrect/expired OTP, refresh during verification and password creation, resend at 30 seconds, change email, offline recovery, transaction-unavailable response, new-password login followed by MFA, mobile/tablet/desktop, constrained height, and 200% zoom.

## Global MFA-on-every-login verification (2026-09-15)

- Valid primary credentials now always enter the existing email OTP login challenge for every active, email-verified owner, staff, and custom-role account. Roles and module permissions are evaluated only after authentication and do not control the MFA decision.
- The password step invalidates any existing token presented by that browser, clears the normal access cookie, and issues only a short-lived HttpOnly `mfa_challenge` cookie. Login OTP resend and verification require that password-backed challenge; the normal seven-day access token is created only after a valid OTP and records the password/email-OTP authentication methods.
- First-time or legacy staff with `emailVerified: false` continue through the existing email-verification setup. They receive no application token, and their next login enters the mandatory login MFA challenge. Existing verified staff reuse the same email OTP infrastructure without database migration or duplicate enrollment records.
- Refresh during MFA safely returns to primary login because pending UI state is not persisted and the pending cookie is not accepted by protected API middleware. An expired pending challenge returns the user to the credential form with a recovery message. Direct protected API access remains unavailable without the normal post-MFA token.
- Logout blacklists the normal token and clears both normal and pending-MFA cookies. Starting another login creates another mandatory challenge. Client storage is cleared when credentials enter the MFA-pending state and by the existing logout paths.
- OTP validity remains server-authoritative at five minutes. Resend stays rate-limited, unlocks after five minutes, requires the pending challenge, clears entered digits only after success, preserves them after failure, and now has a synchronous duplicate-click lock.
- OTP values are never written to security/application logs, including email-delivery failure handling. Authentication audit login success remains recorded only after OTP verification; no passwords, codes, or tokens are added to audit details.
- No user, role, permission, OTP, or session schema migration was required. Inventory, sales, purchasing, cash, reports, notifications, and their audit/write paths were not changed.
- Automated verification: client ESLint and production build passed; focused MFA coverage contains 2 suites / 23 tests; full server suite passed (20 suites / 137 tests). The build retains the existing SweetAlert mixed-import and large-chunk warnings.
- Manual scenarios pending: browser-level owner/staff/custom-role login, first and second new-staff login, refresh/back/direct URL during MFA, logout/back/re-login, role and permission changes, password reset then login, disable/re-enable, two independent browser sessions, mail/database/network failure, rate limit, narrow layouts, and 200% zoom.

## Login OTP resend timing verification (2026-09-15)

- Login and email-verification OTPs remain server-authoritative and valid for five minutes (`OTP_EXPIRATION_SECONDS = 300`).
- The separate visible code-expiry countdown was removed. Expired codes are still disabled and show the existing recovery message instructing the user to request a new code.
- Resend Code now unlocks after five minutes instead of 45 seconds, with the remaining time shown beside the disabled action; a successful resend clears the entered code and restarts the five-minute timer, while a failed resend preserves the code and permits retry.
- No authentication records, email delivery, permissions, audit behavior, or server expiry rules changed.
- Manual scenarios pending: verify initial `05:00`, background-tab timing, expiry/recovery, failed and successful resend, keyboard focus, mobile, constrained height, and 200% zoom.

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






## Payments & Cash table and form fixes — 2026-09-17

- Impact: cash ledger presentation, filters, adjustment/opening/reconciliation dialogs and submission guards. Server cash records, accounting, permissions, audit and notifications retain their existing behavior; ledger and exports continue to use server-calculated balances.
- Success: form inputs retain DOM identity and focus while typing; cash submissions use the shared synchronous duplicate-action guard; successful writes retain existing record confirmation and refresh.
- Empty: existing true-empty/filtered-empty states retained; missing daily opening cash is explicitly labeled rather than represented as a zero balance.
- Error/recovery: shared safe error messages; failed adjustment retains inputs and its request key for retry; refresh failure remains visible separately from successful save.
- Processing: submission disables review/back/cancel/close controls; duplicate invocation cannot create another concurrent request.
- Edge cases: blank opening amount rejected, adjustment precision limited to cents, quick amounts capped at the allowed maximum, currency columns aligned, icon controls given explicit dimensions, and modal color variables supplied locally.
- Automated: full client ESLint, production build, and 20 cash accounting/route/opening-controller tests passed. Build reports existing bundle-size and mixed SweetAlert import warnings.
- Manual verification pending: authenticated browser typing/focus, narrow-screen table/modal layout, success/error/offline retry, double click, and production data with missing historical opening records.

### Cash shortcuts and reason picker follow-up
- Impact: presentation and selection only; cash amounts/reason values, API payloads, accounting, audit, and notifications retain existing semantics.
- Quick amounts use a responsive grid and non-wrapping labels; full labels move to another row when space is constrained.
- Reason picker reuses the Payments & Cash filters’ pc-select-field native select: same pill border, spacing, typography, chevron and focus style. Placeholder is disabled; Other still requires remarks and changing direction resets the reason. Native keyboard selection retained.
- Existing success, empty, processing, error and retry behavior retained. Manual desktop/mobile visual and keyboard checks pending.

- Supersedes native Reason select: custom inventory-style popup with pill trigger, rounded yellow selected option and checkmark; selection closes popup. Arrow/Home/End navigation, Escape, outside click and focus-leave dismissal implemented. Same reason values and validation retained. Browser visual/keyboard verification remains pending.

- Amount/Reason alignment: both use the same form-field label metrics, 20px label row, 8px gap, 40px control height and 8px rectangular corners. Reason no longer inherits the filter pill label spacing. Custom menu and cash behavior unchanged; browser visual check pending.

- Root cause of persistent pill shape: index.css button:not(.category-card) sets border-radius:999px !important. Scoped Reason trigger override now uses higher specificity and !important; Amount inner input also overrides global pill radius/min-height inside its rectangular wrapper. Manual computed-style verification pending.

- Reason popup now renders through a body portal above the modal, positioned against its trigger and clamped/flipped to available viewport space. Opening/focusing it does not extend modal scroll content. Outside click, keyboard, resize/scroll positioning and selection retained. Manual browser verification pending.

- Cash amount inputs: scoped #root override defeats dashboard !important inner-input pill border/focus styling in adjustment, opening and reconciliation dialogs. A single rectangular wrapper retains the visible focus ring; browser visual check pending.

## Dashboard quick-action deep links (2026-09-17)

- Impact: Dashboard shortcuts now carry their action through module loading and open the exact destination workflow: Stock Adjustment opens the adjustment modal, Create Purchase Order opens the PO form, Receive Order opens the receiving form, and New Replacement opens the replacement workflow. New Sale continues to open the actionable Point of Sale screen.
- Needs Attention and Operational Status now preserve the selected context: inventory stock-state tabs, purchase-order status tabs or an exact overdue PO, receiving history, replacement status tabs, today's stock movements, and the applicable opening-cash or reconciliation modal. View System Activity now opens Settings directly on its System Activity tab.
- Processing: destination modules wait for their initial workspace request to finish before opening a data-dependent modal; the existing contextual module loader remains visible during that request.
- Success/recovery: the navigation action is consumed once and removed from browser history state after the modal opens, preventing an already-completed shortcut from unexpectedly reopening after refresh or Back navigation. Closing a modal leaves the user on the relevant module tab.
- Empty/edge cases: forms still open when their selectable record list is empty and use their existing empty guidance; Receive Order lets the user choose an eligible Pending or Partial PO. Existing module permissions continue to control whether each Dashboard action is offered.
- Error: existing module load errors and Retry actions remain authoritative; valid loaded content is preserved where partial loading is supported.
- Manual QA: click every Dashboard Quick Action with its permitted role; verify the exact modal/screen opens once, close it, refresh, and confirm it stays closed. Verify Receive Order with no eligible PO and with Pending/Partial POs. Verify direct sidebar navigation does not open a modal.
## Owner module header action sizing (2026-09-18)

- Applicable module-header export actions now match the 42px notification control, use a transparent background and no border at rest, and retain an accessible hover/focus target.
- Header primary actions in Product Catalog, Supply & Procurement, Item Replacements, and Payments & Cash are centered at the account control's 48px height and share the 206px width established by New Replacement. Existing mobile full-width behavior remains unchanged.
- Primary header actions now follow the supplied FinStock treatment: navy gradient pill, circular contextual icon, vertical separator, centered label, bright-blue hover, dark pressed feedback, and a muted but readable disabled state. Labels retain explicit accessible text while decorative plus signs and icons are hidden from assistive technology.
- Export logic, records, permissions, notifications, and module mutations are unchanged. Manual QA remains pending at desktop, tablet, mobile, long translated labels, keyboard focus, and 200% zoom.



## Offline POS for accounts with POS access
- Impact: app-level offline preparation and reconnect/poll/focus sync now run on authenticated non-POS pages for owners/admins and any role with pointOfSale permission. POS retains its interactive sync UI. Queue remains per cashier and existing signed catalogs, server authorization, idempotency, sale/stock/cash/report/audit paths remain authoritative.
- Success: completed offline cash sales remain durable and automatically sync while the app is open and the cashier session is valid. Empty queues are harmless; catalogs prepare before visiting POS and refresh near expiry.
- Error/recovery: failed requests retain the queue; session expiry requires sign-in, business conflicts remain available for review on POS. No background error discards records.
- Processing/edge: local busy guard plus existing device locks prevent concurrent uploads; users without POS permission are excluded, account switches stop follow-up preparation, logout/unmount removes timers. Cash-only/no-discount and catalog authorization window remain in force. First online login/device preparation is required; closed-browser sync is not promised.
- Manual checks pending: staff login then offline POS, reconnect while on another page, expired session, denied access, multiple tabs, reload and interrupted network. Automated permission and offline/reconnect regression tests added.

- Staff JWT compatibility: both supported staff role names (employee/staff) resolve effectiveUserId to ownerId. Previously a staff token could use the cashier ID as business scope and fail offline catalog authorization/product lookup. Actor ID remains the cashier. Middleware regression coverage includes both roles. This affects authenticated business scoping; all server tests required.
- Verification: 27 client offline tests, full client lint/build, and 21 server suites (144 tests) passed. Existing build size/mixed-import warnings remain. Real staff-device reconnection and production sync are not yet verified.

## Login resend cooldown
- Login OTP panel resend cooldown is 30 seconds, including after successful resend. Forgot Password already uses a server-authoritative 30-second cooldown and remains consistent. Five-minute code expiry is unchanged. Existing busy/duplicate guards, errors, input preservation and expired-code recovery retained. No sale or account-permission mutations changed. Manual timer/resend checks pending.

## Technical QA and security assessment — 2026-09-17 (report only)

- Full findings, reproduction steps, write-path impact review, 33-area testing inventory and expanded website security checklist: [technical QA report](FINSTOCK_TECHNICAL_QA_REPORT_2026-09-17.md).
- No application fixes or production data changes. Existing user edits retained. Assessment identified 20 findings (10 High, 10 Medium): 16 isolated real-code reproductions with mocked persistence/network, three source-confirmed defects, and one grouped dependency-audit finding. Reproducing a defect is not an application pass.
- Automated baseline: client lint/build passed; 21 server suites / 144 tests and 27 offline client tests passed. Security/performance demonstration tests do not establish real security/load coverage. Build retains large-chunk and mixed SweetAlert import warnings.
- Success/error/recovery integrity remains open: nontransactional sale fallback can retain a sale after movement failure and report success on retry (DATA-07); settings can partially persist (DATA-06); opening cash and next-day receiving retry behavior require remediation (DATA-05/03).
- Edge/permission checks remain open: stale JWT privileges/sessions, sensitive user/audit serialization, unguarded insights, cross-business offline catalog sharing, stock-edit bypass and mismatched page/API permissions. Report dependencies and pagination can hide valid or older records.
- Success, Empty, Error, Processing, Edge Case and Recovery manual acceptance scenarios are documented in the report and remain pending across modules. Real browser/mobile/keyboard/print checks, replica-set rollback/concurrency, deployed hosting/security, load/stress, backup restoration and UAT were not run. No production security or financial-integrity clearance is implied.


## Shared page caching (2026-09-19)

- Impact: Dashboard, Product Catalog product lists, Inventory Status products/replacement history, Notification Bell and Notifications now use a shared TanStack Query cache. Keys include account/permission scope, resource, and filters. Memory-only retention is five minutes after the last observer leaves; business reads stay fresh for 30 seconds, notifications for 20 seconds. A full reload still fetches authoritative data. Category/supplier wizard choices and other module screens retain their existing loading behavior.
- Refresh: a fresh revisit reuses results; a stale revisit retains cached content while refreshing. Active visible queries poll every 60 seconds, and stale queries refresh on focus/reconnect. Shared product reads deduplicate across Catalog, Inventory Status and Dashboard. Axios remains the only retry layer. Manual retries share an existing in-flight read.
- Write-path impact: existing client API methods -> shared Axios mutation response/error interceptor -> cache invalidation -> active reads refresh; inactive reads become stale. Sale completion/offline sync affects sale, product stock, movement history, cash, replacements, reports, notifications and audit. Receiving affects PO status, receiving records, stock/movements, reports, notifications and audit. Stock, cash, replacement, product, supplier, settings, archive and permission writes conservatively invalidate all business queries. Notification-only writes invalidate notification views. Existing uncached reports/POS still read the server directly; stock/balance validation, server transactions, idempotency, and audit writes are unchanged. Lost mutation responses, server errors and conflicts also invalidate because the outcome may need an authoritative re-read.
- Success: existing record success messages remain; committed product responses patch the current list without replacing unrelated cached records, followed by authoritative list refresh. Cross-tab storage events invalidate corresponding reads. Remote users' changes are detected on the next visible poll/focus/revisit, not in real time.
- Empty: confirmed empty collections are cached as successful data, not mistaken for an uninitialized page. Existing no-record/filter empty states remain. Dashboard missing-source KPIs and operational counts say Unavailable instead of displaying a fabricated zero; an unsuccessful alert check does not claim all caught up.
- Error: recoverable background failures preserve loaded data, show shared error feedback and provide Retry. Independent Dashboard sources preserve successful sections. Permission/session failures hide the affected cached data. The notification bell now also reports refresh failure when it already contains records.
- Processing: first loads retain existing skeletons/SystemState; background loads show InlineLoader without blanking cached content. A cancelled pre-write request cannot replace a newer result. Cache behavior does not introduce new writes or bypass duplicate-mutation controls.
- Edge/recovery: no persistent financial cache; login/logout/session expiry clear memory, keys isolate accounts/permissions and query filters, account changes from another tab remount the app scope. Offline cached views remain visible with GlobalStatus; paused reads resume on reconnect. Browser storage failures do not prevent same-tab invalidation. Product forms and filters remain mounted during refetch; existing numeric calculations and responsive layouts are retained.
- Automated coverage: query-cache tests cover fresh/empty revisits, concurrent deduplication, stale refresh/error retention, full mutation invalidation, notification-only invalidation, delayed-response races, account/filter/permission isolation, cross-tab changes, session clearing, permission masking, and offline/reconnect behavior.
- Manual scenarios pending: deployed Vercel timings; repeat route navigation with Network panel; changes from a second signed-in device; real login/logout/account switch and permission revocation; offline first visit/cached revisit; partial API failure; concurrent sale/receiving while viewing stock; desktop/mobile/keyboard layout. No production performance improvement has been measured yet.

### Inventory Status alert and reorder follow-up

- Impact: Inventory Status and Product Catalog stock labels now use each product's saved reorder level directly instead of forcing a 26-unit minimum. This affects low-stock/out-of-stock counts, alert cards, export reorder values, table/mobile display, detail modal markers and Product Catalog status labels. Product stock, purchase orders, notifications, audit logs and server write paths are unchanged.
- Success: up to six urgent Inventory Status alerts are visible. Open alert toggles that product's highlight for review, Clear selected removes all alert highlights, and Create PO clears the selected product highlight before navigating to purchase-order creation.
- Empty/error/processing: existing empty states, cached refresh loaders, retry messaging and preserved table content remain unchanged.
- Edge/recovery: zero or blank reorder levels are treated as zero rather than replaced with 26; account/cache refresh still re-reads server product data. Alert selection is a local visual aid and resets on reload/navigation.
- Manual checks pending: add/edit products with reorder levels below 26, equal to stock and above stock; verify Inventory Status stats, alert cards, table/mobile rows, export CSV, Product Catalog labels, Open alert highlight toggling, Clear selected and Create PO navigation.

### Generate Insights: Vercel initial request and timeout repair

- Impact: shared `/api/insights/generate` request behavior affects Inventory and Sales Reports, their AI summaries, product narratives and derived exports. Existing server forecast calculations and product merging remain in place. This endpoint reads products and returns a report; it does not mutate stock, sales, purchase orders, cash, notifications or audit records. Existing route/session permissions are unchanged.
- Success: Vercel now makes one initial Gemini request even with zero retries. Local execution permits an initial request plus two retries for transient provider errors. Partial AI item responses retain all input products through existing merging.
- Empty: existing no-insights and no-filter-matches UI remains. An empty fallback response is covered automatically.
- Error/recovery: provider rejection, missing key or timeout returns the labeled local forecast fallback. A subsequent Generate action can try again. Existing transport-error UI remains; preserving a previous report on transport failure is a pre-existing gap (the inventory handler clears forecastData), not verified or changed here.
- Processing: existing contextual generating indicator and disabled button remain. Vercel Gemini timeout defaults to 20 seconds and is capped at 20 seconds even if configured higher, leaving nominal headroom in the configured 30-second function. Database/network time can still exhaust the overall budget. Synchronous duplicate-click locking remains a pre-existing UI gap.
- Edge cases: invalid/nonpositive/nonfinite timeout settings fall back to defaults. Automated tests cover Vercel initial requests for both report types, 120-product retention with partial AI output, quota fallback without retries, bounded timeout, local retry recovery and missing-key/empty fallback.
- Verification: 9 focused server regression tests passed using mocked Gemini responses and fake timers; no real provider requests or production data were used.
- Manual checks pending: redeploy to Vercel with GEMINI_API_KEY configured; confirm live model availability and latency for 120 products; check runtime logs for provider errors; offline/reconnect, session expiry/permissions, repeated clicks, narrow layouts, real report export and recovery after a transport failure. Large-catalog AI batching/selection is not part of this repair; full-catalog narration may still time out and use the labeled fallback.
- Client verification: lint and production build passed; build reported bundle-size and mixed SweetAlert2 import warnings.

### Vercel build dependency installation

- Impact: deployment installation only. The failed deployment for commit 532ac2e ended with `vite: command not found` (exit 127). Vite is a client dev dependency; the client install now explicitly includes dev dependencies so production npm settings cannot omit build tooling. Server runtime installation remains production-only.
- Success/error/recovery: a clean install must provide Vite before running the existing build command; installation/build failures remain deployment failures and can be retried after correction. No runtime UI, calculations, records, permissions, notifications or audit writes change; empty/processing and UI edge states are not affected.
- Verification: pending explicit include-dev install dry-run and client production build. Live redeployment remains untested.
- Verification result: explicit include-dev install dry-run and client production build passed. Earlier client lint and 9 insight regression tests also passed; only deployment configuration changed in this follow-up. Existing bundle-size and mixed-import build warnings remain. Live redeployment is still pending.

### Two-minute Gemini request budget

- Supersedes the earlier 20-second cap: Gemini defaults to 120000ms (Vercel cap 120000ms), the shared API function allows 150 seconds, and the browser insights request defaults to 160000ms. Applies to Inventory and Sales insights; all API routes share the increased function ceiling. Calculations, database records, permissions, notifications and audit writes are unchanged.
- Success/processing: slow AI responses can complete within two minutes while existing generating UI and disabled controls remain active. Existing empty states remain. Errors still use labeled local fallback for provider failures/timeouts; 503 errors are not fixed by a longer timeout. Existing transport-error recovery gaps documented above remain.
- Deployment: update any existing GEMINI_REQUEST_TIMEOUT_MS override to 120000 and VITE_INSIGHTS_TIMEOUT_MS override to 160000, then rebuild/redeploy. Requires a Vercel configuration supporting a 150-second function (Fluid compute supports this). Local .env and cloud secrets are not modified.
- Verification pending: focused regression tests, client lint/build. Live two-minute provider response, deployment duration support, offline/session failure during waiting and narrow-layout/manual recovery remain untested.
- Verification result: 10 focused server tests, client lint, production build and diff whitespace checks passed. Build retains existing bundle-size and mixed-import warnings. Tests use fake timers and mocked Gemini; live deployment was not performed.

### Gemini model availability and bounded retry recovery

- Impact: shared Inventory/Sales insight generation, narratives, summary and exports. Forecast math and full-product merge are unchanged. No stock, sales, purchase, cash, notification, permission or audit records are mutated by this change.
- Defaults: GEMINI_MODEL=gemini-3.5-flash and GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite; environment overrides remain supported. Direct synthetic structured-JSON requests using the local key returned HTTP 200 for both defaults. Model listing alone was insufficient: 2.5 models were listed but generation returned 404; 3.8 returned 503. Production key/model availability may differ.
- Success/recovery: one initial primary request, one primary retry, then one fallback-model attempt on transient 429/500/502/503/504 errors. A 404 or malformed JSON switches to the fallback earlier. Permanent errors such as 403 stop immediately. All attempts and delays share one deadline (120 seconds default, capped on Vercel), with remaining time also passed to the SDK to abort timed-out network requests. A request consuming the full deadline leaves no time for model failover.
- Error: final failures retain the explicitly labeled local forecast and all input products. Retry warnings record only model, attempt and status. Existing generating controls, no-records/no-matches states and report presentation remain unchanged. Transport-error previous-report retention and synchronous duplicate-click protection remain pre-existing gaps documented above.
- Verification: 13 regression tests passed, including 120-product retention, fallback recovery, permanent failures, configured-model 404 recovery and a shared deadline after a slow failed attempt. Client lint/build passed; existing bundle-size and mixed-import warnings remain. Live Vercel redeployment, production-key smoke test, browser offline/session/duplicate-click/narrow-layout scenarios remain pending.
- Full-route live verification: inventory insight handler with 120 synthetic products and local API key returned source=gemini, 120 merged products, elapsed 87762ms. No database user context, real inventory, or customer data was supplied. This validates the actual prompt/schema/SDK path locally; it does not establish production deployment success.

### Bounded AI workload and timeout failover

- Production evidence: deployment dddcbd4 was Ready but the 08:51 September 20 inventory request logged an SDK request abort on gemini-3.5-flash. Previously a single request could consume the whole AI budget without model failover.
- Impact: shared Inventory/Sales insights and exported narratives. All products retain server forecasts and recommendations. AI input now contains only compact fields for the 12 products with highest inventory risk or predicted sales, plus whole-catalog aggregate counts. The visible summary explicitly describes the limited AI narrative coverage. Record writes, stock, cash, notifications, permissions and audit records remain unaffected.
- Success/processing/recovery: each AI attempt is capped at 40 seconds within the existing shared 120-second deadline; timeout/SDK abort now switches to the fallback model. Slow first attempts cannot consume the entire budget. Existing loading controls remain. Permanent errors and exhausted retries retain the labeled local forecast. Existing empty/no-matches UI remains. Existing transport-error retention and duplicate-click gaps remain as previously documented.
- Verification: 15 server regression tests passed, including compact payload size, 120 output rows, remaining-budget enforcement and SDK abort failover. Live synthetic route test and client lint/build results recorded below. Production redeployment and actual production account request remain pending; offline/session expiry, empty UI and constrained-layout manual checks were not run.
- Verification result: client lint/build passed with existing bundle-size/mixed-import warnings. Actual compact-prompt route test with 120 synthetic products recovered from a primary HTTP 503 and returned source=gemini, 120 products, in 45088ms using the local API key. This is not a production-account test.
