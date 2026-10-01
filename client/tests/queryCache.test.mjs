import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { QueryObserver, onlineManager } from '@tanstack/react-query';
import {
  queryClient, businessQueryOptions, clearBusinessCache, invalidateBusinessCache,
  publishBusinessChange, handleCacheStorage, CACHE_SYNC_KEY, readableQueryData,
} from '../src/services/queryCache.js';

// Browser retention timers should not keep the Node test process alive.
queryClient.setDefaultOptions({ queries: { ...queryClient.getDefaultOptions().queries, gcTime: Infinity } });

const stored = new Map();
globalThis.localStorage = { getItem: (key) => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) };
globalThis.sessionStorage = { getItem: () => null };
const signIn = (id = 'owner-1', permissions = {}) => stored.set('user', JSON.stringify({ _id: id, role: 'owner', permissions }));
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
afterEach(() => { queryClient.clear(); stored.clear(); });

test('profile is reused between pages and refreshed after an account mutation', async () => {
  signIn();
  let calls = 0;
  const options = businessQueryOptions('profile', {}, async () => ({ user: { name: `Name ${++calls}` } }), { staleTime: 60_000 });
  await queryClient.fetchQuery(options);
  assert.equal((await queryClient.fetchQuery(options)).user.name, 'Name 1');
  invalidateBusinessCache('/auth/profile');
  assert.equal((await queryClient.fetchQuery(options)).user.name, 'Name 2');
  signIn('owner-2');
  assert.equal(queryClient.getQueryData(businessQueryOptions('profile', {}, () => {}).queryKey), undefined);
});

test('fresh revisit reuses results, including a confirmed empty collection', async () => {
  signIn();
  let calls = 0;
  const options = businessQueryOptions('products', {}, async () => { calls++; return []; });
  assert.deepEqual(await queryClient.fetchQuery(options), []);
  assert.deepEqual(await queryClient.fetchQuery(options), []);
  assert.equal(calls, 1);
});

test('concurrent screens deduplicate a shared product read', async () => {
  signIn();
  const pending = deferred();
  let calls = 0;
  const options = businessQueryOptions('products', {}, () => { calls++; return pending.promise; });
  const first = queryClient.fetchQuery(options);
  const second = queryClient.fetchQuery(options);
  pending.resolve([{ _id: 'p1', stock: 5 }]);
  assert.deepEqual(await first, await second);
  assert.equal(calls, 1);
});

test('stale revisit shows cached data while refreshing and preserves it after failure', async () => {
  signIn();
  const options = businessQueryOptions('products', {}, async () => [{ stock: 5 }]);
  await queryClient.fetchQuery(options);
  const pending = deferred();
  const observer = new QueryObserver(queryClient, { ...options, staleTime: 0, queryFn: () => pending.promise });
  const unsubscribe = observer.subscribe(() => {});
  assert.deepEqual(observer.getCurrentResult().data, [{ stock: 5 }]);
  assert.equal(observer.getCurrentResult().isFetching, true);
  pending.resolve([{ stock: 4 }]);
  await observer.refetch({ cancelRefetch: false });
  observer.setOptions({ ...options, queryFn: async () => { throw new Error('unavailable'); } });
  const failed = await observer.refetch();
  assert.equal(failed.isError, true);
  assert.deepEqual(failed.data, [{ stock: 4 }]);
  unsubscribe();
});

test('a business mutation invalidates every connected cached read', async () => {
  signIn();
  const resources = ['products', 'sales', 'purchaseOrders', 'receivings', 'cashSummary', 'replacements', 'stockMovements', 'audit', 'notifications',
    'suppliers', 'product-categories', 'product-category-options', 'archived-purchase-orders', 'purchase-activity',
    'stock-movements-view', 'supplier-payments', 'inventory-report', 'cash-summary', 'cash-reconciliations',
    'cash-balance', 'cash-adjustments', 'all-replacements', 'users-view', 'settings', 'profile', 'audit-history',
    'audit-entries', 'audit-options', 'archive-view'];
  const options = resources.map((resource) => businessQueryOptions(resource, {}, async () => []));
  await Promise.all(options.map((option) => queryClient.fetchQuery(option)));
  publishBusinessChange('/sales/complete');
  for (const option of options) assert.equal(queryClient.getQueryState(option.queryKey).isInvalidated, true);
  assert.equal(JSON.parse(stored.get(CACHE_SYNC_KEY)).url, '/sales/complete');
});

test('notification mutations do not refetch unrelated financial data', async () => {
  signIn();
  const products = businessQueryOptions('products', {}, async () => []);
  const notifications = businessQueryOptions('notifications', { page: 2 }, async () => []);
  await Promise.all([queryClient.fetchQuery(products), queryClient.fetchQuery(notifications)]);
  invalidateBusinessCache('/notifications/read');
  assert.equal(queryClient.getQueryState(products.queryKey).isInvalidated, false);
  assert.equal(queryClient.getQueryState(notifications.queryKey).isInvalidated, true);
});

test('late pre-mutation responses cannot replace the refreshed stock', async () => {
  signIn();
  const pending = deferred();
  let calls = 0;
  const options = businessQueryOptions('products', {}, () => ++calls === 1 ? pending.promise : Promise.resolve([{ stock: 3 }]));
  const observer = new QueryObserver(queryClient, options);
  const unsubscribe = observer.subscribe(() => {});
  invalidateBusinessCache('/procurement/receivings');
  await observer.refetch({ cancelRefetch: false });
  pending.resolve([{ stock: 10 }]);
  await pending.promise;
  await Promise.resolve();
  assert.deepEqual(queryClient.getQueryData(options.queryKey), [{ stock: 3 }]);
  unsubscribe();
});

test('filters, accounts and permissions cannot reuse another scope', async () => {
  signIn();
  const first = businessQueryOptions('sales', { page: 1 }, async () => ['private']);
  await queryClient.fetchQuery(first);
  assert.equal(queryClient.getQueryData(businessQueryOptions('sales', { page: 2 }, () => []).queryKey), undefined);
  signIn('owner-2');
  assert.equal(queryClient.getQueryData(businessQueryOptions('sales', { page: 1 }, () => []).queryKey), undefined);
  signIn('owner-1', { transactions: false });
  assert.equal(queryClient.getQueryData(businessQueryOptions('sales', { page: 1 }, () => []).queryKey), undefined);
});

test('cross-tab mutation invalidates data and account removal clears it', async () => {
  signIn();
  const options = businessQueryOptions('products', {}, async () => [1]);
  await queryClient.fetchQuery(options);
  handleCacheStorage({ key: CACHE_SYNC_KEY, newValue: JSON.stringify({ url: '/stock-movements' }) });
  assert.equal(queryClient.getQueryState(options.queryKey).isInvalidated, true);
  handleCacheStorage({ key: 'user', newValue: null });
  assert.equal(queryClient.getQueryData(options.queryKey), undefined);
});

test('cash periods and supplier payment records retain separate cached results', async () => {
  signIn();
  for (const [resource, firstParams, secondParams] of [
    ['cash-summary', { preset: 'today' }, { preset: 'yesterday' }],
    ['supplier-payments', { orderId: 'po-1' }, { orderId: 'po-2' }],
    ['audit-entries', { q: 'sale' }, { q: 'stock' }],
  ]) {
    const first = businessQueryOptions(resource, firstParams, async () => ({ value: 100 }));
    const second = businessQueryOptions(resource, secondParams, async () => ({ value: 200 }));
    await queryClient.fetchQuery(first);
    assert.equal(queryClient.getQueryData(second.queryKey), undefined);
    await queryClient.fetchQuery(second);
    assert.deepEqual(queryClient.getQueryData(first.queryKey), { value: 100 });
    assert.deepEqual(queryClient.getQueryData(second.queryKey), { value: 200 });
  }
});

test('session clearing prevents an in-flight response from repopulating cache', async () => {
  signIn();
  const pending = deferred();
  const options = businessQueryOptions('products', {}, () => pending.promise);
  const request = queryClient.fetchQuery(options).catch(() => undefined);
  clearBusinessCache();
  pending.resolve(['private']);
  await request;
  assert.equal(queryClient.getQueryData(options.queryKey), undefined);
});

test('permission and session failures hide cached data; recoverable failures retain it', () => {
  for (const status of [401, 403]) assert.equal(readableQueryData({ data: ['private'], error: { response: { status } } }), undefined);
  assert.deepEqual(readableQueryData({ data: [1], error: { response: { status: 503 } } }), [1]);
});

test('offline refresh retains cache, pauses the read, and resumes on reconnect', async () => {
  signIn();
  queryClient.mount();
  try {
    const options = businessQueryOptions('products', {}, async () => [{ stock: 4 }]);
    await queryClient.fetchQuery(options);
    onlineManager.setOnline(false);
    const refreshed = queryClient.fetchQuery({ ...options, staleTime: 0, queryFn: async () => [{ stock: 2 }] });
    assert.deepEqual(queryClient.getQueryData(options.queryKey), [{ stock: 4 }]);
    assert.equal(queryClient.getQueryState(options.queryKey).fetchStatus, 'paused');
    onlineManager.setOnline(true);
    assert.deepEqual(await refreshed, [{ stock: 2 }]);
  } finally {
    onlineManager.setOnline(true);
    queryClient.unmount();
  }
});
