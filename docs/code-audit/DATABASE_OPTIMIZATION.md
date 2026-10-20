# Database optimization

Method: Mongoose model definitions compared with the indexes that actually exist in the local development database (read-only), throwaway databases for every write test, synthetic history for timing. The live Atlas database was not read or changed.

## Verified in place

- Multi-record business writes (sales, stock movements, receiving, purchase orders, cash, replacements, products with opening stock) run inside MongoDB transactions; the server refuses them when transactions are unavailable instead of writing partially.
- Concurrent stock updates: 5 cashiers selling the last unit at once → 1 sale; 12 simultaneous sales of 5 from 50 units → exactly 10; 5 simultaneous stock-outs of 3 from 11 → 3 succeed, stock 2. Stock always equals the sum of its movement history.
- Retry safety: unique request-id indexes on sales, stock movements, replacements, purchase orders, receiving, cash openings, reconciliations, supplier payments (cash adjustments fixed, see D-02).
- Connection reuse: one cached connection per serverless instance (`server/app.js`, used by `server/api/index.js`); a failed connection is retried on the next request and answered with a safe 503 meanwhile.

## Findings

| ID | Severity | Where | Description | Why it matters | Recommendation | Risk | Tests | Status |
|---|---|---|---|---|---|---|---|---|
| D-01 | MEDIUM | `products` indexes | SKU unique across all businesses (`sku_1`). | See BACKEND_OPTIMIZATION.md B-05. | `unique_sku_per_business { userId, sku }`; migrate with `node scripts/migrate-sku-per-business.js` (check), then `--apply` after a backup. | Low. | `skuPerBusiness.test.js`. | FIXED in code; Atlas NEEDS MANUAL VERIFICATION |
| D-02 | MEDIUM | `cashadjustments` indexes | Unique + sparse compound index that cannot work as intended. | See B-04. | Partial index `unique_cash_adjustment_request`; migrate with `node scripts/migrate-cash-adjustment-index.js`, then `--apply` after a backup. | Low. | `cashAdjustmentIndex.test.js`. | FIXED in code; Atlas NEEDS MANUAL VERIFICATION |
| D-03 | HIGH | `sales`, `stockmovements` reads | Whole-history reads by Sales Reports and Stock Management (36 MB / 19 MB at 30,000 / 60,000 records). | See B-01, B-02. | Period-bounded or paged reads. The existing indexes `{ userId, createdAt }` on sales and `{ userId, date }` on movements already support them (the bounded dashboard query took 62 ms). | Medium. | Report comparison. | Sales Reports part mostly FIXED (see BACKEND_OPTIMIZATION.md B-01); Stock Management OPEN. |
| D-04 | LOW | `products` indexes in the development database | Old indexes not declared by the model: `name_1`, `category_1` (and `sku_1`, `sku_1_userId_1`, handled by D-01). `users`: `businessName_1`, `isActive_1`. | Unused indexes slow every write a little and take space. | Check on Atlas with `db.products.aggregate([{ $indexStats: {} }])`; drop only those with no use, after a backup and with approval. | Low. | — | NEEDS MANUAL VERIFICATION |
| D-05 | LOW | `products.productId` (unique) | A legacy identifier kept so an old unique index does not break inserts. | Extra field and index. | Keep; it is documented in the model. Revisit if the old index is confirmed absent on Atlas. | Low. | — | VERIFIED (keep) |
| D-06 | INFORMATIONAL | Collections without a model in the development database | Listed in UNUSED_CODE_REPORT.md U-32. | Clutter; possibly old data worth keeping. | Owner decision. Never dropped by this audit. | — | — | NEEDS MANUAL VERIFICATION |
| D-07 | LOW | `stockmovements` | No `createdAt`/`updatedAt` (only `date`, the business date of the movement). A backdated receiving therefore has no record of when it was entered, except in the audit log. | Traceability. | Add `timestamps: true` to the schema (new records only; no migration). | Low. | Movement tests. | OPEN |
| D-08 | LOW | `sales` documents | Each sale is about 1.2 KB in the list response, including presentation fields added per request (`replacementPolicy`, recorded cashier names). | Contributes to B-01. | Return only the fields a list needs; load full details when a receipt is opened. | Low to medium (receipt dialogs). | Receipt and export checks. | OPEN |

## How to run the two migrations on Atlas

1. Settings → Backups → Back up now.
2. In `server`, with the same connection string as Vercel's `MONGODB_URI`:
   - `node scripts/migrate-sku-per-business.js --uri "<connection string with database name>"`
   - `node scripts/migrate-cash-adjustment-index.js --uri "<connection string with database name>"`
   Both only report; nothing changes.
3. If both say ready, run each again with `--apply` at the end. They create the new index first and only then remove the old one. If either lists duplicates, stop and fix those records first.

Note: once the new code is deployed, Mongoose creates the new indexes by itself on start when the data allows it; the scripts then only remove the old ones.
