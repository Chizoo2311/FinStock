import { salesAPI, systemAPI } from './api';
import { getErrorMessage } from '../utils/errorMessages';
import { roundCurrency } from '../utils/salePricing';

const DB_NAME = 'finstock-offline-pos';
const STORE = 'cashier';
// Queues remain per cashier; catalogs are shared only within a known business.
const businessScopes = new Map();
const catalogKey = (businessId) => `__finstock-business-catalog__:${businessId}`;

// Durable queue states. PENDING/SYNCED keep their historic values so queues
// written by earlier builds keep working; legacy 'review' migrates to ATTENTION.
export const SYNC_STATE = {
  PENDING: 'pending',
  SYNCING: 'syncing',
  SYNCED: 'synced',
  RETRY: 'retry',
  AUTH: 'auth',
  ATTENTION: 'attention'
};

// A sale claimed by a worker that died (tab closed, crash) must not stay locked.
const SYNCING_RECLAIM_MS = 2 * 60 * 1000;
const BACKOFF_MS = [5000, 15000, 60000, 180000, 300000];
const backoffFor = (retryCount) => BACKOFF_MS[Math.min(retryCount, BACKOFF_MS.length - 1)];

// Development-only queue tracing. It records what the queue did, never what a
// sale or a session contains: no tokens, no catalog signature, no card or
// customer data - only the device reference, a state and a count.
const trace = (event, fields = {}) => {
  if (!import.meta.env?.DEV) return;
  console.info(`[offline-pos] ${event}`, fields);
};

export const canUseOfflinePos = (user) => Boolean(user && (
  ['admin', 'owner'].includes(String(user.role || '').toLowerCase())
  || user.permissions?.pointOfSale
));

export const offlineScope = (user) => {
  const scope = String(user?._id || user?.id || user?.email || '');
  const businessId = String(user?.effectiveUserId || user?.ownerId || (['admin', 'owner'].includes(String(user?.role || '').toLowerCase()) ? scope : ''));
  if (scope && businessId) businessScopes.set(scope, businessId);
  return scope;
};
let connection;
const database = () => {
  connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { connection = null; reject(new Error('Device storage is unavailable. Keep this order and retry.')); };
  });
  return connection;
};

// Normalizes records written by older builds and releases sales left mid-flight
// by a worker that never came back, so nothing can sit in SYNCING forever.
const restore = (value, now = Date.now()) => {
  for (const sale of value.sales || []) {
    if (sale.status === 'review') sale.status = SYNC_STATE.ATTENTION;
    if (sale.status === SYNC_STATE.SYNCING
      && now - Number(sale.lastAttemptAt || 0) > SYNCING_RECLAIM_MS) {
      sale.status = SYNC_STATE.RETRY;
      sale.error = sale.error || 'The previous sync attempt was interrupted. It will retry automatically.';
    }
    sale.retryCount = Number(sale.retryCount || 0);
  }
  return value;
};

const traceRestored = (value) => {
  const queued = (value.sales || []).filter((sale) => sale.status !== SYNC_STATE.SYNCED);
  if (queued.length) trace('queue restored', { queued: queued.length, states: queued.map((sale) => sale.status) });
  return value;
};

const readRecord = async (key) => {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(new Error('Saved sales could not be read. Retry before accepting payment.'));
  });
};

export const readPos = async (scope) => {
  const value = (await readRecord(scope)) || { catalog: null, sales: [] };
  value.sales ||= [];
  const businessId = businessScopes.get(scope) || value.businessId;
  if (!businessId || value.catalog?.businessId !== businessId) value.catalog = null;
  if (!value.catalog && businessId) {
    const shared = await readRecord(catalogKey(businessId));
    if (shared?.catalog?.businessId === businessId) value.catalog = shared.catalog;
  }
  return traceRestored(restore(value));
};
const writePos = async (scope, value) => {
  const db = await database();
  value.revision = (value.revision || 0) + 1;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, scope);
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(new Error('Sale was not confirmed in device storage. Keep the order and retry; do not accept another payment.'));
  }).catch(() => { throw new Error('Sale was not confirmed in device storage. Keep the order and retry; do not accept another payment.'); });
  window.dispatchEvent(new Event('finstock:offline-pos'));
};
const exclusive = (action) => {
  if (!navigator.locks) throw new Error('Offline POS requires a browser with secure device locking. Use current Chrome or Edge over HTTPS.');
  return navigator.locks.request('finstock-offline-pos', action);
};

// Applies one change to the newest stored state, so a slow network round trip
// can never overwrite sales saved while it was in flight.
const amend = (scope, clientRequestId, apply) => exclusive(async () => {
  const state = await readPos(scope);
  const saved = state.sales.find((sale) => sale.payload.clientRequestId === clientRequestId);
  if (!saved) throw new Error('The local sale is missing. Stop and request device recovery.');
  apply(saved);
  await writePos(scope, state);
  return state;
});

export const pendingSales = (state) => (state.sales || []).filter((sale) => sale.status !== SYNC_STATE.SYNCED);
export const availableProducts = (state) => (state.catalog?.products || []).map((product) => ({
  ...product,
  stock: Math.max(0, Number(product.stock || 0) - state.sales
    .filter((sale) => sale.catalogIssuedAt === state.catalog.issuedAt)
    .reduce((sum, sale) => sum + sale.payload.items.filter((item) => item.productId === product._id)
      .reduce((quantity, item) => quantity + item.quantity, 0), 0))
}));

export const preparePos = async (scope) => {
  const initial = await readPos(scope);
  // Keep the original stock snapshot until every sale against it is confirmed.
  if (pendingSales(initial).length || !navigator.onLine) return initial;
  const catalog = await salesAPI.offlineCatalog();
  if (!Array.isArray(catalog.products) || !catalog.token || !catalog.businessId) throw new Error('Offline catalog was incomplete. Retry preparation.');
  if (businessScopes.has(scope) && businessScopes.get(scope) !== catalog.businessId) throw new Error('The business session changed. Sign in again before preparing offline sales.');
  return exclusive(async () => {
    const state = await readPos(scope);
    if (!pendingSales(state).length && (state.revision || 0) === (initial.revision || 0)) {
      state.catalog = catalog;
      state.businessId = catalog.businessId;
      await writePos(scope, state);
      await writePos(catalogKey(catalog.businessId), { catalog, sales: [] });
      navigator.storage?.persist?.().catch(() => {});
    }
    return state;
  });
};

export const saveOfflineSale = (scope, payload, receipt) => exclusive(async () => {
  if (!scope) throw new Error('Sign in before accepting a sale.');
  const state = await readPos(scope);
  const existing = state.sales.find((sale) => sale.payload.clientRequestId === payload.clientRequestId);
  if (existing) return existing.receipt;
  const now = Date.now();
  if (!payload.items?.length || !Number.isFinite(receipt.total) || receipt.total < 0) {
    throw new Error('The order total or items are invalid. Review the cart before accepting payment.');
  }
  if (!state.catalog || now < state.catalog.issuedAt || now > state.catalog.validUntil) {
    throw new Error('Offline access has expired or is not prepared. Connect and refresh the catalog before accepting payment.');
  }
  if (payload.discountValue || payload.discountEvents?.length) throw new Error('Offline discounts are unavailable. Remove the discount before accepting payment.');
  const products = availableProducts(state);
  for (const item of payload.items) {
    const product = products.find((entry) => entry._id === item.productId);
    const receiptItem = receipt.items.find((entry) => entry.product === item.productId);
    if (!product || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 || product.stock < item.quantity
      || Number(product.price) !== Number(receiptItem?.price)) {
      throw new Error('The cart no longer matches available device stock or prices. Refresh products and review the order.');
    }
  }
  const occurredAt = new Date(now).toISOString();
  const savedReceipt = { ...receipt, _id: payload.clientRequestId, clientRequestId: payload.clientRequestId, createdAt: occurredAt, pendingSync: true };
  state.sales.push({
    status: SYNC_STATE.PENDING, catalogIssuedAt: state.catalog.issuedAt, receipt: savedReceipt,
    queuedAt: occurredAt, retryCount: 0, lastAttemptAt: 0, nextAttemptAt: 0, error: '', errorCode: '',
    payload: { ...payload, paymentMethod: 'Cash', offlineTotal: receipt.total, offlineCatalog: state.catalog.token, offlineOccurredAt: occurredAt }
  });
  await writePos(scope, state);
  trace('offline sale queued', { reference: payload.clientRequestId, items: payload.items.length });
  return savedReceipt;
});

// A business rejection is final until someone changes something on the server;
// retrying it on a timer only hides the sale that needs a person. Transport and
// server-side faults are the ones worth retrying.
const classifyFailure = (failure) => {
  const status = Number(failure?.response?.status || 0);
  const code = String(failure?.response?.data?.code || '');
  if (!failure?.response) {
    return { status: SYNC_STATE.RETRY, code: code || 'network', message: getErrorMessage(failure, 'FinStock could not be reached. The sale is saved here and will retry automatically.') };
  }
  if (status === 401 || (status === 403 && /token|session/i.test(String(failure.response?.data?.message || '')))) {
    return { status: SYNC_STATE.AUTH, code: 'auth', message: 'Your session expired before this sale could sync. Log in again to finish syncing it.' };
  }
  if (status === 429 || status >= 500) {
    return { status: SYNC_STATE.RETRY, code: code || `server_${status}`, message: getErrorMessage(failure, 'FinStock server is still unavailable. We will retry automatically.') };
  }
  const conflicts = failure.response?.data?.conflicts;
  if (Array.isArray(conflicts) && conflicts.length) {
    const names = conflicts.map((entry) => entry.name).filter(Boolean);
    return {
      status: SYNC_STATE.ATTENTION,
      code: code || 'stock_conflict',
      message: `Stock changed for ${names.length || conflicts.length} product${(names.length || conflicts.length) === 1 ? '' : 's'} while this sale was offline${names.length ? `: ${names.join(', ')}` : ''}. The local sale is preserved — resolve the stock, then retry.`
    };
  }
  return {
    status: SYNC_STATE.ATTENTION,
    code: code || `rejected_${status}`,
    message: getErrorMessage(failure, 'This sale needs attention before it can sync. Your local copy has been preserved.')
  };
};

// The server is the authority on whether the sale exists. Anything it confirms
// is committed must leave the queue; only an unconfirmable answer may retry.
const reviewConfirmation = (confirmation, entry) => {
  const sale = confirmation?.sale;
  if (!sale?._id || sale.clientRequestId !== entry.payload.clientRequestId
    || !Array.isArray(sale.items) || !sale.items.length
    || !Number.isFinite(Number(sale.total))
    || !Number.isFinite(new Date(sale.createdAt).getTime())) {
    return { committed: false };
  }
  // Currency is compared at two decimals: a float artifact in either total is
  // not a reason to strand a sale the server already recorded.
  if (roundCurrency(sale.total) !== roundCurrency(entry.receipt.total)) {
    return {
      committed: true,
      status: SYNC_STATE.ATTENTION,
      code: 'total_mismatch',
      message: `This sale synced as ${roundCurrency(sale.total).toFixed(2)} but the device receipt shows ${roundCurrency(entry.receipt.total).toFixed(2)}. Check it in Transactions; it was not sent twice.`
    };
  }
  return { committed: true, status: SYNC_STATE.SYNCED, code: '', message: '' };
};

export const isSyncable = (sale, now = Date.now()) => {
  if (sale.status === SYNC_STATE.SYNCED || sale.status === SYNC_STATE.ATTENTION) return false;
  if (sale.status === SYNC_STATE.SYNCING) return false;
  return Number(sale.nextAttemptAt || 0) <= now;
};

// Confirms FinStock itself answers and can persist, rather than trusting the
// browser's network flag, which says nothing about the API or its database.
export const verifyServerReachable = async () => {
  if (!navigator.onLine) return { reachable: false, databaseReady: false, reason: 'offline' };
  try {
    const health = await systemAPI.health();
    const databaseReady = health?.database === 'connected';
    return { reachable: databaseReady, databaseReady, reason: databaseReady ? '' : 'database' };
  } catch (error) {
    // The health route answers 503 with database: 'disconnected' when the API
    // is up but cannot persist anything — sending a sale then would lose it.
    if (error.response?.data?.database === 'disconnected') {
      return { reachable: false, databaseReady: false, reason: 'database' };
    }
    return { reachable: false, databaseReady: false, reason: error.response ? 'server' : 'unreachable' };
  }
};

export const syncPos = (scope, { force = false } = {}) => {
  if (!navigator.locks) throw new Error('Secure device locking is unavailable.');
  // One worker per device: auto-sync, the timer and "Sync now" queue behind
  // this lock instead of uploading the same sale twice.
  return navigator.locks.request('finstock-offline-pos-sync', async () => {
    const report = { attempted: 0, synced: 0, retry: 0, attention: 0, auth: 0, serverReachable: false, databaseReady: false, reason: '' };
    const health = await verifyServerReachable();
    report.serverReachable = health.reachable;
    report.databaseReady = health.databaseReady;
    report.reason = health.reason;
    // Without a confirmed, writable server there is nothing to learn from
    // sending: leave every sale exactly as it is and keep its retry budget.
    if (!health.reachable) {
      trace('sync skipped', { reason: health.reason });
      return { state: await readPos(scope), report };
    }

    const queued = pendingSales(await readPos(scope));
    for (const candidate of queued) {
      const now = Date.now();
      if (force && (candidate.status === SYNC_STATE.RETRY || candidate.status === SYNC_STATE.AUTH)) {
        candidate.nextAttemptAt = 0;
      }
      if (!isSyncable(candidate, now)) continue;
      const clientRequestId = candidate.payload.clientRequestId;

      let entry;
      await amend(scope, clientRequestId, (sale) => {
        sale.status = SYNC_STATE.SYNCING;
        sale.lastAttemptAt = now;
        entry = sale;
      });
      if (!entry) continue;
      report.attempted += 1;
      trace('sync started', { reference: clientRequestId, attempt: Number(entry.retryCount || 0) + 1 });

      let confirmation;
      let failure;
      try {
        confirmation = await salesAPI.completeForSync(entry.payload);
      } catch (error) {
        failure = error;
      }

      const outcome = failure ? classifyFailure(failure) : reviewConfirmation(confirmation, entry);
      await amend(scope, clientRequestId, (sale) => {
        if (!failure && outcome.committed) {
          sale.status = outcome.status;
          sale.error = outcome.message;
          sale.errorCode = outcome.code;
          sale.retryCount = 0;
          sale.nextAttemptAt = 0;
          sale.serverSaleId = String(confirmation.sale._id);
          // The official server record replaces the provisional local one, so
          // reprints and Transactions show the same reference.
          sale.receipt = { ...confirmation.sale, clientRequestId, pendingSync: false };
          return;
        }
        const classified = failure ? outcome : {
          status: SYNC_STATE.RETRY,
          code: 'unconfirmed',
          message: 'FinStock did not confirm this sale. The local copy is preserved and will retry; it cannot create a duplicate.'
        };
        sale.status = classified.status;
        sale.error = classified.message;
        sale.errorCode = classified.code;
        if (classified.status === SYNC_STATE.ATTENTION) {
          sale.nextAttemptAt = 0;
        } else {
          sale.retryCount = Number(sale.retryCount || 0) + 1;
          sale.nextAttemptAt = Date.now() + backoffFor(sale.retryCount - 1);
        }
      });

      if (!failure && outcome.committed) {
        report.synced += 1;
        trace(outcome.status === SYNC_STATE.SYNCED ? 'sync succeeded' : 'sync needs review', { reference: clientRequestId, state: outcome.status });
      } else if (outcome.status === SYNC_STATE.AUTH) {
        report.auth += 1;
        trace('sync auth required', { reference: clientRequestId });
      } else if (outcome.status === SYNC_STATE.ATTENTION) {
        report.attention += 1;
        trace('sync conflict', { reference: clientRequestId, code: outcome.code });
      } else {
        report.retry += 1;
        trace('sync retry scheduled', { reference: clientRequestId, code: outcome.code });
      }

      // An expired session rejects every remaining sale for the same reason;
      // stop rather than burning each one's retry budget.
      if (outcome.status === SYNC_STATE.AUTH) break;
    }
    return { state: await readPos(scope), report };
  });
};

// Manual per-sale retry: clears the stored failure so the next run treats the
// sale as fresh. Used after someone resolves a conflict on the server.
export const retryOfflineSale = (scope, clientRequestId) => amend(scope, clientRequestId, (sale) => {
  if (sale.status === SYNC_STATE.SYNCED) return;
  sale.status = SYNC_STATE.PENDING;
  sale.error = '';
  sale.errorCode = '';
  sale.retryCount = 0;
  sale.nextAttemptAt = 0;
});

// Deliberate, last-resort removal of a paid sale that can never sync. Only a
// sale already parked in ATTENTION qualifies, so nothing still in flight or
// still retrying can be dropped.
export const discardOfflineSale = (scope, clientRequestId) => exclusive(async () => {
  const state = await readPos(scope);
  const saved = state.sales.find((sale) => sale.payload.clientRequestId === clientRequestId);
  if (!saved) throw new Error('That local sale is no longer on this device.');
  if (saved.status !== SYNC_STATE.ATTENTION) {
    throw new Error('Only a sale that needs attention can be discarded. Retry the sync first.');
  }
  state.sales = state.sales.filter((sale) => sale.payload.clientRequestId !== clientRequestId);
  await writePos(scope, state);
  return state;
});

export const summarizeSync = (state, { connected = true, syncing = false, report = null } = {}) => {
  const queue = pendingSales(state);
  const total = roundCurrency(queue.reduce((sum, sale) => sum + Number(sale.receipt?.total || 0), 0));
  const attention = queue.filter((sale) => sale.status === SYNC_STATE.ATTENTION);
  const auth = queue.filter((sale) => sale.status === SYNC_STATE.AUTH);
  const retrying = queue.filter((sale) => sale.status === SYNC_STATE.RETRY);
  const label = `${queue.length} sale${queue.length === 1 ? '' : 's'}`;

  if (!connected) {
    return { tone: 'offline', title: 'Offline', detail: queue.length ? `${label} saved on this device · ₱${total.toFixed(2)}` : 'Sales will be saved locally.', queue, count: queue.length, total };
  }
  if (!queue.length) {
    return { tone: 'success', title: 'All offline sales synced', detail: 'No pending offline sales.', queue, count: 0, total };
  }
  if (syncing) {
    return { tone: 'processing', title: `Syncing ${label}...`, detail: `₱${total.toFixed(2)}`, queue, count: queue.length, total };
  }
  if (auth.length) {
    return { tone: 'auth', title: 'Sign in to finish syncing', detail: `Your session expired. Log in again to sync ${label} · ₱${total.toFixed(2)}`, queue, count: queue.length, total };
  }
  if (attention.length) {
    return { tone: 'attention', title: `${attention.length} sale${attention.length === 1 ? '' : 's'} need${attention.length === 1 ? 's' : ''} attention`, detail: attention[0].error || 'Open sync details to resolve.', queue, count: queue.length, total };
  }
  if (report && !report.serverReachable) {
    return {
      tone: 'error',
      title: report.reason === 'database' ? 'FinStock database is unavailable' : 'FinStock server is unreachable',
      detail: `${label} waiting · ₱${total.toFixed(2)}. We will retry automatically.`,
      queue, count: queue.length, total
    };
  }
  if (retrying.length) {
    return { tone: 'error', title: 'Unable to reach FinStock', detail: `${label} waiting · ₱${total.toFixed(2)}. Retrying automatically.`, queue, count: queue.length, total };
  }
  return { tone: 'pending', title: `${label} waiting to sync`, detail: `₱${total.toFixed(2)}`, queue, count: queue.length, total };
};
