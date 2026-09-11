# MongoDB must run as a replica set

## Why

FinStock wraps every write that touches money or stock in a MongoDB
transaction, so a failure part-way through can never leave inventory or cash
half-updated. These flows all use `session.withTransaction(...)`:

| Flow | Controller |
| --- | --- |
| Create purchase order | `server/controllers/procurementController.js` |
| Receive stock against a PO | `server/controllers/procurementController.js` |
| Record / void / refund a sale | `server/controllers/salesController.js` |
| Stock movements and adjustments | `server/controllers/stockMovementController.js` |
| Item replacements | `server/controllers/replacementController.js` |

MongoDB only allows multi-document transactions on a **replica set** or a
sharded cluster. On a standalone `mongod` the driver throws:

```
Transaction numbers are only allowed on a replica set member or mongos
```

Each controller catches that specific error and refuses the write with HTTP
503 rather than writing partial data — for example:

> Purchase order creation is temporarily unavailable because safe transaction
> processing is not ready. No purchase order was created. Try again later.

**That message means the database is a standalone, not that the app is
broken.** Nothing was written, so there is nothing to clean up.

MongoDB Atlas clusters (`mongodb+srv://…`) are always replica sets, so
deployed environments are unaffected. This only bites a local `mongod`
installed with the default configuration.

## Fix: convert the local server to a single-node replica set

A single-node replica set is the supported way to get transactions on a
development machine. It preserves the existing data and is reversible.

Run these in an **Administrator** PowerShell. Adjust the version in the path
if yours differs.

1. Add the replication block to `mongod.cfg`:

   ```powershell
   $cfg = "C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg"
   Copy-Item $cfg "$cfg.bak"
   Add-Content $cfg "`nreplication:`n  replSetName: rs0"
   ```

2. Restart the service:

   ```powershell
   Restart-Service MongoDB
   ```

3. Initiate the replica set **once**:

   ```powershell
   mongosh --eval "rs.initiate()"
   ```

   If `mongosh` is not installed, download the MongoDB Shell, or run the
   equivalent from the repo:

   ```powershell
   node server/scripts/init-replica-set.js
   ```

4. Confirm it worked. The prompt in `mongosh` changes to `rs0 [primary]`, and:

   ```powershell
   node server/scripts/check-transactions.js
   ```

   should print `transactions: SUPPORTED`.

`MONGODB_URI` does not have to change — the driver discovers the replica set
from a single seed host. Pinning it is still clearer:

```
MONGODB_URI=mongodb://127.0.0.1:27017/finstock?replicaSet=rs0
```

## Verifying

The server now checks this at startup. If the database is a standalone you
will see an error in the log the moment the API boots, instead of finding out
when someone tries to create a purchase order.

## Reverting

Remove the `replication:` block from `mongod.cfg` (or restore `mongod.cfg.bak`)
and restart the service. Transactions — and therefore purchase orders,
receiving, sales, stock movements and replacements — stop working again.
