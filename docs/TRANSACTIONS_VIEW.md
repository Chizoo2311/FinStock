# Transactions live view

`transactions` is a read-only MongoDB view in the same database as `sales`, `purchaseorders`, `supplierpayments`, and `replacements`. Atlas and Compass show the same view when connected to that database. Refresh their namespace list after setup. It contains one row for each sale, PO, supplier payment, and completed replacement/exchange. Pending/cancelled replacements are excluded. Cash adjustments and other operational records are not added because the Transactions page did not list them.

Rows contain a type-prefixed unique id, source id/collection, owner id, reference, date, amount, status, and display fields. Supplier payments are negative amounts; exchanges use the signed recorded settlement, with the historical price difference as fallback. PO values are commitments, not sales revenue. Original sale details remain in sales for receipts and inventory workflows.

The server creates/verifies the view on connection on a best-effort basis. GET `/api/transactions` executes the same pipeline against source collections without requiring view creation/modification permissions. Existing history appears without a copy/backfill. Source updates/deletions affect the next query. Client reads refresh through the shared cache (mutation invalidation, focus/reconnect and periodic refresh); an open Compass/Atlas result needs Refresh. The endpoint applies owner and staff visibility; a direct database user can see records allowed by that database credential, so filter `userId` to compare one business with its page. Search/date filters only change presentation.

## Setup

Run `node scripts/setup-transactions-view.js` from server, using its configured MONGODB_URI. The database user needs view creation permissions. Runtime setup never replaces a physical collection. If the namespace is an unused empty collection, `node scripts/setup-transactions-view.js --archive-empty` preserves it under a timestamped backup name before creating the view; non-empty collections require manual review. No source documents or indexes are removed. Repeated setup does not duplicate data.

No create/update/delete routes exist for transactions. Use the original workflows to modify business records. A view cannot undo stock or cash effects. Documentation: https://www.mongodb.com/docs/manual/core/views/

## Validation

`npm test -- --runInBand __tests__/transactionsView.test.js __tests__/transactionsEndpoint.test.js` runs unit/API tests. Set TEST_TRANSACTIONS_MONGO_URI to run real-Mongo tests too: they use and remove only a uniquely named `finstock_transactions_test_` database, never the source database. Tests cover signed amounts, eligibility, automatic source updates/deletions, read-only behavior, idempotent setup, namespace preservation, tenant/staff scope, failures, recovery, and receipt detail.
