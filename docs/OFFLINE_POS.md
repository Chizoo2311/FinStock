# Offline cash POS

## Local sync troubleshooting

Wi-Fi availability does not establish database transaction readiness. A standalone MongoDB server can serve products and report health `connected` while rejecting sale transactions. The POS now displays safe server error messages for 503 responses instead of replacing them with a generic network error; pending request IDs remain unchanged for retry.

For the inspected local Windows MongoDB 8.2 service, `server/scripts/enable-local-replica-set.ps1` is an Administrator-only setup script. It checks the known config/data paths, backs up the config, keeps the existing data directory and loopback binding, enables `finstock-rs`, restarts the service and initializes a single local member. It does not delete business records. This is local development setup, not production high availability. See the [MongoDB standalone conversion procedure](https://www.mongodb.com/docs/manual/tutorial/convert-standalone-to-replica-set/).

After the database becomes primary, return to the same browser origin/profile and retry sync. Do not create replacement sales or clear site data. Actual delivery of existing queued sales must be confirmed on the cashier browser.

Local runtime verification (2026-09-10): the existing MongoDB Windows service was converted in place to `finstock-rs`; primary readiness and a read-only transaction passed. The two previously pending cash sales (PHP 312.48 and PHP 480.48) subsequently appeared in the server database under their original request IDs. No replacement transactions were submitted by the repair script.

Scope: one cashier device, cash payments, regular prices. Existing online discounts remain available after pending device sales are synced. No offline discounts or payment-provider verification.

## Prepare the device

1. Deploy the client production build and updated server together. The database must support MongoDB transactions and the existing unique `(userId, clientRequestId)` sale index. No partial-write fallback is used.
2. Open the deployed HTTPS app (or localhost production preview), sign in as the cashier, and open Point of Sale while connected. Use the same browser profile/account for recovery. Keep the login available if restarting the browser while offline is required.
3. Let the production app finish loading online, then verify offline reload with a test sale on the cashier device. The status notice is hidden during normal online use. App caching is production-only; the Vite development server does not provide offline reload.
4. The server authorizes a catalog for 24 hours. This is an initial policy default. After expiry, new device sales require a refreshed catalog. Previously saved sales may still sync later using their original sale time and signed prices.
5. Verify the disconnected/reconnected scenarios below on the actual cashier device before accepting live payments. Do not clear site data or use private browsing for unsynced sales. Device loss/browser storage deletion cannot be recovered from the server before sync.

## Write path and accounting

Regular cash checkout validates the device catalog, local available stock, quantities, and prices, then commits the receipt and immutable request payload together in IndexedDB. Only after that commit does the cart clear and a cash-received/pending-sync receipt appear. Web Locks serialize device writes across tabs; a separate sync lock prevents duplicate senders without blocking local checkout on network waits. Catalog refresh checks the storage revision so a delayed response cannot overwrite newer sales/stock. Storage failure retains the cart and request key.

The sync request uses the normal authenticated sale endpoint with the same permanent request ID. The server verifies the catalog signature, tenant/cashier, authorized sale-time window, cash-only/no-discount rule, original prices and paid total, then re-reads current products and stock. The existing transaction commits product deductions, Sale, StockMovement, and critical sale/discount audit entries; offline sales additionally flag an existing same-day cash reconciliation as requiring review. Duplicate delivery retrieves the original Sale. Existing post-commit inventory/sale notifications and sales-cache invalidation remain in use.

`Sale.createdAt` and `offlineOccurredAt` preserve the device sale time; `syncedAt` records server arrival. Central sales reports, cash ledger, forecasting inputs and replacement windows consequently use the sale day, not the sync day. StockMovement date reflects the server stock mutation; its Sale reference provides the original sale time. Pending sales and their cash total are displayed separately on the cashier device and are excluded from central reports until committed. Receiving/procurement are not changed; their stock writes can produce a real sync conflict and must be reviewed.

Catalog stock is frozen while any device sale is unresolved. Locally recorded quantities are deducted from that snapshot, including acknowledged sales against that same snapshot, until all sales sync and a new server catalog replaces it. Product price changes do not silently reprice paid sales. Device time must be correct; signed time-window checks bound backdating but cannot establish a trusted clock on a disconnected browser.

The queue is retained after logout, auth expiry, sync rejection and browser restart. Reopen POS with the same account and expand View pending sales or View sync details to reopen pending receipts. Confirmed sales are available in Transactions. The notice disappears when online with no pending sales or errors. Auto-sync runs on POS opening, reconnect and every 30 seconds while POS is open; Sync now retries manually. Closing the app pauses sync. Failed/ambiguous server confirmation never removes a queued sale. The queue stops at a rejected sale to preserve ordering; the owner should inspect the receipt and actual inventory/account permissions, resolve the cause and retry. Authorization or unrecoverable product conflicts require support review; there is no automatic cancellation or silent stock override for paid sales.

Finalized cash count snapshots remain intact. Late offline sales mark them Needs review and show the additional total; compare the updated ledger before making any separate correction. Sync device sales before finalizing a cash count. The server cannot know about sales still isolated on an offline device.

## Verification

Automated: `npm run test:offline` in client; `npm test` in server; client lint and production build. Eight queue tests cover serialized duplicate clicks, stock deduction, account isolation, lost-response retry, rejected-sale retention, offline delivery suppression, checkout during slow sync, expired catalogs, aborted storage commits and partial responses. Server tests cover signed price retention, actor/company binding, invalid/expired sale-time windows, modified tokens, payment restrictions and paid-total consistency, plus existing sale retry tests.

Manual scenarios pending on actual browser/device and transaction-enabled database:

- Prepare online, disconnect, reload, make two cash sales, restart browser, reopen receipts and reconnect. Assert one Sale, stock deduction and movement/audit per request ID.
- Drop the response after the server commits; retry and verify no duplicate records or cash amounts.
- Deny IndexedDB/quota/persistence, fill storage, and fail the acknowledgment write. Preserve cart or pending sale as appropriate; never show a confirmed local save before transaction completion.
- Expire/revoke login, reconnect with a cart open, then sign in with the same account. Verify pending receipts survive and new payments are blocked after known auth rejection.
- Use two tabs simultaneously against the last local item; only one checkout may save.
- Change/archive stock online during an interruption; verify Needs review, receipt recovery and no partial server writes.
- Change prices online, then sync an already paid sale; verify signed original price, exact tender/change and original sale date in cash/sales reports and replacement eligibility.
- Sync across midnight and after a finalized cash count. Review the old business day's ledger/count warning and current stock history.
- Interrupt app-cache installation/update, simulate first visit offline, and test browser restart after an update. Do not claim offline reload readiness before a worker controls the page.
- Verify narrow layouts, keyboard/modal navigation, receipt printer output, more than 100 saved receipts and a large catalog.

No live company transactions or physical printer tests were performed during implementation.
