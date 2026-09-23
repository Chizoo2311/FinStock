import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { IDBFactory, IDBDatabase } from 'fake-indexeddb';

const confirmation = (clientRequestId = 'sale-test') => ({
  _id: 'original-sale', clientRequestId, total: 11.2,
  items: [{ product: 'p1', quantity: 1, price: 10 }], createdAt: new Date().toISOString()
});

const setup = async () => {
  const locks = new Map();
  const navigator = { onLine: true, locks: { request: (key, action) => {
    const result = (locks.get(key) || Promise.resolve()).then(action); locks.set(key, result.catch(() => {})); return result;
  } } };
  const health = { database: 'connected' };
  const api = {
    offlineCatalog: async () => ({ businessId: 'business-a', products: [{ _id: 'p1', price: 10, stock: 3 }], token: 'signed', issuedAt: Date.now() - 1000, validUntil: Date.now() + 86400000 }),
    complete: async (payload) => confirmation(payload.clientRequestId),
    completeForSync: async (payload) => ({ sale: await api.complete(payload), duplicate: false })
  };
  const system = { health: async () => { if (!navigator.onLine) throw new Error('offline'); return health; } };
  const context = vm.createContext({ indexedDB: new IDBFactory(), navigator, window: new EventTarget(), Event, console });
  const load = async (relative) => new vm.SourceTextModule(
    await readFile(new URL(relative, import.meta.url), 'utf8'), { context }
  );
  const module = await load('../src/services/offlinePos.js');
  await module.link(async (specifier) => {
    if (specifier.includes('errorMessages')) return load('../src/utils/errorMessages.js');
    if (specifier.includes('salePricing')) return load('../src/utils/salePricing.js');
    return new vm.SyntheticModule(['salesAPI', 'systemAPI'], function () {
      this.setExport('salesAPI', api);
      this.setExport('systemAPI', system);
    }, { context });
  });
  await module.evaluate();
  const pos = module.namespace;
  await pos.preparePos('cashier');
  const payload = { clientRequestId: 'sale-test', items: [{ productId: 'p1', quantity: 1 }] };
  const receipt = { total: 11.2, items: [{ product: 'p1', price: 10 }] };
  // Clears the persisted backoff so a test can drive consecutive attempts.
  const syncNow = (scope = 'cashier') => pos.syncPos(scope, { force: true });
  return { pos, api, system, health, navigator, payload, receipt, syncNow };
};

test('concurrent duplicate checkout persists only one sale and one stock deduction', async () => {
  const { pos, payload, receipt } = await setup();
  await Promise.all([pos.saveOfflineSale('cashier', payload, receipt), pos.saveOfflineSale('cashier', payload, receipt)]);
  const reopened = await pos.readPos('cashier');
  assert.equal(reopened.sales.length, 1);
  assert.equal(pos.availableProducts(reopened)[0].stock, 2);
  assert.equal(reopened.sales[0].receipt.pendingSync, true);
  assert.equal((await pos.readPos('different-cashier')).sales.length, 0);
});
test('lost server response retries the original key and preserves local receipt', async () => {
  const { pos, api, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  const delivered = [];
  api.complete = async (sale) => { delivered.push(sale.clientRequestId); throw new Error('response lost after commit'); };
  await pos.syncPos('cashier');
  const afterLoss = await pos.readPos('cashier');
  assert.equal(pos.pendingSales(afterLoss).length, 1);
  assert.equal(afterLoss.sales[0].status, pos.SYNC_STATE.RETRY);
  // A transport failure is retryable, and the backoff holds the next attempt.
  assert.ok(afterLoss.sales[0].nextAttemptAt > Date.now());
  await pos.syncPos('cashier');
  assert.deepEqual(delivered, ['sale-test'], 'backoff must suppress an immediate repeat attempt');
  api.complete = async (sale) => { delivered.push(sale.clientRequestId); return confirmation(sale.clientRequestId); };
  await syncNow();
  assert.deepEqual(delivered, ['sale-test', 'sale-test']);
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});
test('stock conflict parks the paid sale and still syncs the rest of the queue', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'second' }, receipt);
  const attempted = [];
  api.complete = async (sale) => {
    attempted.push(sale.clientRequestId);
    if (sale.clientRequestId === 'sale-test') {
      throw { response: { status: 409, data: { code: 'SALE_STOCK_CONFLICT', conflicts: [{ productId: 'p1', name: 'Tile', requested: 1, available: 0 }] } } };
    }
    return confirmation(sale.clientRequestId);
  };
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.deepEqual(attempted, ['sale-test', 'second'], 'a blocked sale must not block the queue');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.ATTENTION);
  assert.equal(state.sales[0].errorCode, 'SALE_STOCK_CONFLICT');
  assert.match(state.sales[0].error, /Stock changed for 1 product .*Tile/);
  assert.equal(state.sales[1].status, pos.SYNC_STATE.SYNCED);
  // The paid sale is still held locally, so its stock stays reserved.
  assert.equal(pos.availableProducts(state)[0].stock, 1);
});
test('offline sync does not deliver and invalid cart is not recorded', async () => {
  const { pos, api, navigator, payload, receipt } = await setup();
  await assert.rejects(pos.saveOfflineSale('cashier', { ...payload, items: [{ productId: 'p1', quantity: 4 }] }, receipt));
  await assert.rejects(pos.saveOfflineSale('cashier', { ...payload, discountValue: 1 }, receipt));
  assert.equal((await pos.readPos('cashier')).sales.length, 0);
  await pos.saveOfflineSale('cashier', payload, receipt);
  navigator.onLine = false;
  api.complete = async () => assert.fail('must not deliver offline');
  await pos.syncPos('cashier');
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 1);
});

test('a slow sync does not block checkout or overwrite the newly saved sale', async () => {
  const { pos, api, navigator, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let release;
  let started;
  const sending = new Promise((resolve) => { started = resolve; });
  api.complete = async () => { started(); return new Promise((resolve) => { release = resolve; }); };
  const syncing = pos.syncPos('cashier');
  await sending;
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'during-sync' }, receipt);
  navigator.onLine = false;
  release(confirmation());
  await syncing;
  const state = await pos.readPos('cashier');
  assert.equal(state.sales.length, 2);
  assert.equal(state.sales[0].status, 'synced');
  assert.equal(state.sales[1].status, 'pending');
  assert.equal(pos.availableProducts(state)[0].stock, 1);
});

test('expired catalog blocks new payments while preserving existing records', async () => {
  const { pos, api, payload, receipt } = await setup();
  api.offlineCatalog = async () => ({ businessId: 'business-a', products: [{ _id: 'p1', price: 10, stock: 3 }], token: 'signed', issuedAt: Date.now() - 86400000, validUntil: Date.now() - 1 });
  await pos.preparePos('cashier');
  await assert.rejects(pos.saveOfflineSale('cashier', payload, receipt), /expired/);
  assert.equal((await pos.readPos('cashier')).sales.length, 0);
});

test('aborted storage commit never reports a saved sale', async () => {
  const { pos, payload, receipt } = await setup();
  const transaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...args) {
    const tx = transaction.apply(this, args);
    if (args[1] === 'readwrite') queueMicrotask(() => tx.abort());
    return tx;
  };
  try { await assert.rejects(pos.saveOfflineSale('cashier', payload, receipt), /not confirmed/); }
  finally { IDBDatabase.prototype.transaction = transaction; }
  assert.equal((await pos.readPos('cashier')).sales.length, 0);
  await pos.saveOfflineSale('cashier', payload, receipt);
  assert.equal((await pos.readPos('cashier')).sales.length, 1);
});

test('a partial server response retains the local paid receipt for recovery', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  api.complete = async () => ({ _id: 'original-sale' });
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.RETRY);
  assert.equal(state.sales[0].errorCode, 'unconfirmed');
  assert.equal(state.sales[0].receipt.total, 11.2);
  assert.equal(state.sales[0].receipt.pendingSync, true);
});

test('database transaction configuration failures are shown without losing queued sales', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  const message = 'The server database is not configured for safe sale transactions. No sale was recorded. Ask the administrator to enable replica-set transactions, then retry sync.';
  api.complete = async () => { throw { response: { status: 503, data: { message } } }; };
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.RETRY);
  assert.equal(state.sales[0].error, message);
  assert.equal(state.sales[0].payload.clientRequestId, payload.clientRequestId);
});


test('REPORTED BUG: a committed sale clears the queue even when totals differ by a float artifact', async () => {
  const { pos, api, navigator, payload, receipt, syncNow } = await setup();
  navigator.onLine = false;
  await pos.saveOfflineSale('cashier', payload, receipt);
  navigator.onLine = true;

  let calls = 0;
  api.complete = async (sale) => {
    calls++;
    return { ...confirmation(sale.clientRequestId), total: 11.200000000000001 };
  };
  await pos.syncPos('cashier');

  const state = await pos.readPos('cashier');
  assert.equal(calls, 1);
  assert.equal(pos.pendingSales(state).length, 0, 'the sale is on the server, so the queue must clear');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.SYNCED);
  assert.equal(state.sales[0].serverSaleId, 'original-sale');
  assert.equal(state.sales[0].receipt.pendingSync, false);
  await syncNow();
  assert.equal(calls, 1, 'a synced sale is never sent again');
});

test('a genuine total mismatch is flagged for a person and never resent', async () => {
  const { pos, api, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let calls = 0;
  api.complete = async (sale) => { calls++; return { ...confirmation(sale.clientRequestId), total: 99.5 }; };
  await pos.syncPos('cashier');
  await syncNow();
  const state = await pos.readPos('cashier');
  assert.equal(calls, 1);
  assert.equal(state.sales[0].status, pos.SYNC_STATE.ATTENTION);
  assert.equal(state.sales[0].errorCode, 'total_mismatch');
  assert.match(state.sales[0].error, /not sent twice/);
});

test('a duplicate response from an earlier lost reply counts as synced', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  api.completeForSync = async (sale) => ({ sale: confirmation(sale.clientRequestId), duplicate: true });
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(pos.pendingSales(state).length, 0);
  assert.equal(state.sales[0].status, pos.SYNC_STATE.SYNCED);
});

test('sync is not attempted while the API is unreachable, and retry budgets are untouched', async () => {
  const { pos, api, system, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let calls = 0;
  api.complete = async () => { calls++; return confirmation(payload.clientRequestId); };
  system.health = async () => { throw new Error('server down'); };
  const { report } = await pos.syncPos('cashier');
  assert.equal(calls, 0, 'nothing is sent until the server answers');
  assert.equal(report.serverReachable, false);
  const state = await pos.readPos('cashier');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.PENDING);
  assert.equal(state.sales[0].retryCount, 0);
});

test('an API that is up but cannot persist does not mark anything synced', async () => {
  const { pos, api, health, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let calls = 0;
  api.complete = async () => { calls++; return confirmation(payload.clientRequestId); };
  health.database = 'disconnected';
  const { report } = await pos.syncPos('cashier');
  assert.equal(calls, 0);
  assert.equal(report.reason, 'database');
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 1);
  health.database = 'connected';
  await pos.syncPos('cashier');
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});

test('an expired session parks the queue for re-login without losing sales', async () => {
  const { pos, api, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'second' }, receipt);
  let calls = 0;
  api.complete = async () => { calls++; throw { response: { status: 401, data: { message: 'Invalid or expired token' } } }; };
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(calls, 1, 'one 401 is enough to know the whole queue is blocked');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.AUTH);
  assert.match(state.sales[0].error, /session expired/i);
  assert.equal(state.sales[1].status, pos.SYNC_STATE.PENDING);
  assert.equal(pos.pendingSales(state).length, 2);
  api.complete = async (sale) => confirmation(sale.clientRequestId);
  await syncNow();
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});

test('a business conflict is never retried on a timer, but a manual retry works', async () => {
  const { pos, api, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let calls = 0;
  api.complete = async () => { calls++; throw { response: { status: 409, data: { code: 'SALE_STOCK_CONFLICT', message: 'Insufficient stock for Tile' } } }; };
  for (let attempt = 0; attempt < 4; attempt++) await pos.syncPos('cashier');
  await syncNow();
  assert.equal(calls, 1, 'an action-required failure must not be retried automatically');

  api.complete = async (sale) => confirmation(sale.clientRequestId);
  await pos.retryOfflineSale('cashier', payload.clientRequestId);
  const requeued = await pos.readPos('cashier');
  assert.equal(requeued.sales[0].status, pos.SYNC_STATE.PENDING);
  await pos.syncPos('cashier');
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});

test('only a sale needing attention can be discarded, and never silently', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  await assert.rejects(pos.discardOfflineSale('cashier', payload.clientRequestId), /needs attention/);
  api.complete = async () => { throw { response: { status: 409, data: { message: 'Product removed' } } }; };
  await pos.syncPos('cashier');
  await pos.discardOfflineSale('cashier', payload.clientRequestId);
  assert.equal((await pos.readPos('cashier')).sales.length, 0);
});

test('sync summary reports the FinStock UI states', async () => {
  const { pos, api, payload, receipt } = await setup();
  assert.equal(pos.summarizeSync(await pos.readPos('cashier'), { connected: true }).tone, 'success');
  await pos.saveOfflineSale('cashier', payload, receipt);
  const queued = await pos.readPos('cashier');
  assert.equal(pos.summarizeSync(queued, { connected: false }).tone, 'offline');
  assert.equal(pos.summarizeSync(queued, { connected: true }).tone, 'pending');
  assert.equal(pos.summarizeSync(queued, { connected: true, syncing: true }).tone, 'processing');
  assert.match(pos.summarizeSync(queued, { connected: true }).detail, /11\.20/);

  api.complete = async () => { throw { response: { status: 409, data: { message: 'Product removed' } } }; };
  await pos.syncPos('cashier');
  const blocked = pos.summarizeSync(await pos.readPos('cashier'), { connected: true });
  assert.equal(blocked.tone, 'attention');
  assert.match(blocked.title, /1 sale needs attention/);
});


test('END TO END: the reported reconnection case', async () => {
  const { pos, api, system, navigator, receipt, syncNow } = await setup();

  // 1-3. Online, then the connection drops and the POS is offline.
  navigator.onLine = false;
  const sent = [];
  api.complete = async (sale) => { sent.push(sale.clientRequestId); return confirmation(sale.clientRequestId); };

  // 4-6. A valid cash sale is completed and its receipt is produced locally.
  const saved = await pos.saveOfflineSale('cashier',
    { clientRequestId: 'sale-504', items: [{ productId: 'p1', quantity: 1 }] },
    { ...receipt, total: 11.2 });
  assert.equal(saved.pendingSync, true);
  // The device reference exists internally for idempotency, and the receipt
  // carries no server reference yet.
  assert.equal(saved.clientRequestId, 'sale-504');

  // 7. The queue shows one pending sale while offline, and nothing is sent.
  let state = await pos.readPos('cashier');
  assert.equal(pos.pendingSales(state).length, 1);
  const offlineSummary = pos.summarizeSync(state, { connected: false });
  assert.equal(offlineSummary.tone, 'offline');
  await pos.syncPos('cashier');
  assert.deepEqual(sent, [], 'nothing may be sent while offline');

  // A reload while offline must not lose the sale.
  state = await pos.readPos('cashier');
  assert.equal(pos.pendingSales(state).length, 1);
  assert.equal(state.sales[0].status, pos.SYNC_STATE.PENDING);

  // 8-11. The connection returns; the queue syncs on its own.
  navigator.onLine = true;
  const { report } = await pos.syncPos('cashier');
  assert.equal(report.serverReachable, true);
  assert.equal(report.synced, 1);
  assert.deepEqual(sent, ['sale-504']);

  // 12-13. Pending count is zero and the banner reports success.
  state = await pos.readPos('cashier');
  assert.equal(pos.pendingSales(state).length, 0);
  const after = pos.summarizeSync(state, { connected: true });
  assert.equal(after.tone, 'success');
  assert.equal(after.title, 'All offline sales synced');
  assert.equal(after.detail, 'No pending offline sales.');

  // 14. Exactly one transaction: further syncs never resend it.
  await syncNow();
  await syncNow();
  assert.deepEqual(sent, ['sale-504'], 'a synced sale is never sent twice');

  // The stored receipt is now the official server record, so a reprint shows
  // the server reference rather than the device reference.
  assert.equal(state.sales[0].receipt.pendingSync, false);
  assert.equal(state.sales[0].receipt._id, 'original-sale');
  assert.equal(state.sales[0].serverSaleId, 'original-sale');
  assert.equal(state.sales[0].receipt.total, 11.2);

  // Manual "Sync now" on an empty queue is a no-op that still probes health.
  let probes = 0;
  system.health = async () => { probes++; return { database: 'connected' }; };
  const manual = await syncNow();
  assert.equal(probes, 1);
  assert.equal(manual.report.attempted, 0);
});

test('multiple queued sales each reach an independent final status', async () => {
  const { pos, api, navigator, payload, receipt } = await setup();
  navigator.onLine = false;
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'TX-A' }, receipt);
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'TX-B' }, receipt);
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'TX-C' }, receipt);
  navigator.onLine = true;

  api.complete = async (sale) => {
    if (sale.clientRequestId === 'TX-B') {
      throw { response: { status: 409, data: { code: 'SALE_STOCK_CONFLICT', conflicts: [{ productId: 'p1', name: 'Tile' }] } } };
    }
    return confirmation(sale.clientRequestId);
  };
  await pos.syncPos('cashier');

  const byId = Object.fromEntries((await pos.readPos('cashier')).sales.map((sale) => [sale.payload.clientRequestId, sale.status]));
  assert.deepEqual(byId, {
    'TX-A': pos.SYNC_STATE.SYNCED,
    'TX-B': pos.SYNC_STATE.ATTENTION,
    'TX-C': pos.SYNC_STATE.SYNCED
  });
  const summary = pos.summarizeSync(await pos.readPos('cashier'), { connected: true });
  assert.match(summary.title, /1 sale needs attention/);
  assert.equal(summary.count, 1);
});

test('a network drop mid-sync returns the sale to a retryable state', async () => {
  const { pos, api, navigator, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  api.complete = async () => { navigator.onLine = false; throw new Error('Network Error'); };
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(state.sales[0].status, pos.SYNC_STATE.RETRY);
  assert.equal(state.sales[0].retryCount, 1);
  assert.equal(pos.pendingSales(state).length, 1);

  navigator.onLine = true;
  api.complete = async (sale) => confirmation(sale.clientRequestId);
  await syncNow();
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});

test('concurrent sync triggers upload a sale only once', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  let inFlight = 0;
  const sent = [];
  api.complete = async (sale) => {
    inFlight += 1;
    assert.equal(inFlight, 1, 'two workers must never send at the same time');
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    inFlight -= 1;
    sent.push(sale.clientRequestId);
    return confirmation(sale.clientRequestId);
  };
  // Reconnect, the poll and a manual click all firing together.
  await Promise.all([pos.syncPos('cashier'), pos.syncPos('cashier'), pos.syncPos('cashier', { force: true })]);
  assert.deepEqual(sent, ['sale-test']);
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});

test('backoff grows with consecutive transport failures', async () => {
  const { pos, api, payload, receipt, syncNow } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  api.complete = async () => { throw new Error('Network Error'); };
  const delays = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = Date.now();
    await syncNow();
    const sale = (await pos.readPos('cashier')).sales[0];
    delays.push(sale.nextAttemptAt - before);
    assert.equal(sale.retryCount, attempt + 1);
  }
  assert.ok(delays[1] > delays[0], `expected growing backoff, got ${delays.join(', ')}`);
  assert.ok(delays[2] > delays[1], `expected growing backoff, got ${delays.join(', ')}`);
});


test('a prepared catalog can be shared by verified same-business cashiers', async () => {
  const { pos, api, navigator, receipt } = await setup();
  // The owner prepared this device (setup() already called preparePos).
  const prepared = await pos.readPos('cashier');
  assert.ok(prepared.catalog, 'the preparing account has a catalog');

  // A different cashier signs in on the same device, and the connection is down
  // before they ever fetched a catalog of their own.
  navigator.onLine = false;
  pos.offlineScope({ id: 'cashier-2', ownerId: 'business-a' });
  const second = await pos.readPos('cashier-2');
  assert.ok(second.catalog, 'the device catalog is inherited');
  assert.equal(second.sales.length, 0, 'sale queues stay per cashier');

  const saved = await pos.saveOfflineSale('cashier-2',
    { clientRequestId: 'second-cashier-sale', items: [{ productId: 'p1', quantity: 1 }] },
    receipt);
  assert.equal(saved.pendingSync, true);

  // Each cashier still owns only their own queue.
  assert.equal(pos.pendingSales(await pos.readPos('cashier-2')).length, 1);
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);

  // And that sale syncs like any other once the connection returns.
  navigator.onLine = true;
  const sent = [];
  api.complete = async (sale) => { sent.push(sale.clientRequestId); return { ...confirmation(sale.clientRequestId), total: 11.2 }; };
  await pos.syncPos('cashier-2');
  assert.deepEqual(sent, ['second-cashier-sale']);
  assert.equal(pos.pendingSales(await pos.readPos('cashier-2')).length, 0);
});

test('the inherited catalog is the one the device was prepared with', async () => {
  const { pos } = await setup();
  const prepared = await pos.readPos('cashier');
  pos.offlineScope({ id: 'another-account', ownerId: 'business-a' });
  const inherited = await pos.readPos('another-account');
  assert.equal(inherited.catalog.token, prepared.catalog.token);
  assert.equal(inherited.catalog.issuedAt, prepared.catalog.issuedAt);
});

test('another business and an unknown account cannot inherit a prepared catalog', async () => {
  const { pos, payload, receipt } = await setup();
  pos.offlineScope({ id: 'other-business-cashier', ownerId: 'business-b' });
  for (const scope of ['other-business-cashier', 'unknown-cashier']) {
    assert.equal((await pos.readPos(scope)).catalog, null);
    await assert.rejects(pos.saveOfflineSale(scope, payload, receipt), /not prepared/);
  }
  assert.ok((await pos.readPos('cashier')).catalog);
});


test('offline access follows POS permission for every staff role', async () => {
  const { pos } = await setup();
  for (const role of ['employee', 'cashier', 'manager', 'custom-role']) {
    assert.equal(pos.canUseOfflinePos({ role, permissions: { pointOfSale: true } }), true);
    assert.equal(pos.canUseOfflinePos({ role, permissions: { transactions: true } }), false);
  }
  assert.equal(pos.canUseOfflinePos({ role: 'owner' }), true);
  assert.equal(pos.canUseOfflinePos({ role: 'admin' }), true);
  assert.equal(pos.canUseOfflinePos(null), false);
});

test('staff prepared online can complete offline and sync on reconnect without owner queue access', async () => {
  const { pos, navigator, payload, receipt, api } = await setup();
  await pos.preparePos('staff-with-pos');
  navigator.onLine = false;
  await pos.saveOfflineSale('staff-with-pos', payload, receipt);
  assert.equal((await pos.readPos('cashier')).sales.length, 0);
  assert.equal((await pos.syncPos('staff-with-pos')).report.attempted, 0);
  navigator.onLine = true;
  let sent = 0;
  api.complete = async (sale) => { sent++; return confirmation(sale.clientRequestId); };
  await pos.syncPos('staff-with-pos', { force: true });
  await pos.syncPos('staff-with-pos', { force: true });
  assert.equal(sent, 1);
  assert.equal(pos.pendingSales(await pos.readPos('staff-with-pos')).length, 0);
});
