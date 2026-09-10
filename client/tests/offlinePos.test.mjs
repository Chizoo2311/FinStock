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
  const api = {
    offlineCatalog: async () => ({ products: [{ _id: 'p1', price: 10, stock: 3 }], token: 'signed', issuedAt: Date.now() - 1000, validUntil: Date.now() + 86400000 }),
    complete: async (payload) => confirmation(payload.clientRequestId)
  };
  const context = vm.createContext({ indexedDB: new IDBFactory(), navigator, window: new EventTarget(), Event });
  const module = new vm.SourceTextModule(await readFile(new URL('../src/services/offlinePos.js', import.meta.url), 'utf8'), { context });
  await module.link(async (specifier) => specifier.includes('errorMessages')
    ? new vm.SourceTextModule(await readFile(new URL('../src/utils/errorMessages.js', import.meta.url), 'utf8'), { context })
    : new vm.SyntheticModule(['salesAPI'], function () { this.setExport('salesAPI', api); }, { context }));
  await module.evaluate();
  const pos = module.namespace;
  await pos.preparePos('cashier');
  const payload = { clientRequestId: 'sale-test', items: [{ productId: 'p1', quantity: 1 }] };
  const receipt = { total: 11.2, items: [{ product: 'p1', price: 10 }] };
  return { pos, api, navigator, payload, receipt };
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
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  const delivered = [];
  api.complete = async (sale) => { delivered.push(sale.clientRequestId); throw new Error('response lost after commit'); };
  await pos.syncPos('cashier');
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 1);
  api.complete = async (sale) => { delivered.push(sale.clientRequestId); return confirmation(sale.clientRequestId); };
  await pos.syncPos('cashier');
  assert.deepEqual(delivered, ['sale-test', 'sale-test']);
  assert.equal(pos.pendingSales(await pos.readPos('cashier')).length, 0);
});
test('stock conflict retains paid sale and does not silently skip later sales', async () => {
  const { pos, api, payload, receipt } = await setup();
  await pos.saveOfflineSale('cashier', payload, receipt);
  await pos.saveOfflineSale('cashier', { ...payload, clientRequestId: 'second' }, receipt);
  let calls = 0;
  api.complete = async () => { calls++; throw { response: { status: 409 } }; };
  await pos.syncPos('cashier');
  const state = await pos.readPos('cashier');
  assert.equal(calls, 1);
  assert.equal(state.sales[0].status, 'review');
  assert.equal(state.sales[1].status, 'pending');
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
  api.offlineCatalog = async () => ({ products: [{ _id: 'p1', price: 10, stock: 3 }], token: 'signed', issuedAt: Date.now() - 86400000, validUntil: Date.now() - 1 });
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
  assert.equal(state.sales[0].status, 'pending');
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
  assert.equal(state.sales[0].status, 'pending');
  assert.equal(state.sales[0].error, message);
  assert.equal(state.sales[0].payload.clientRequestId, payload.clientRequestId);
});
