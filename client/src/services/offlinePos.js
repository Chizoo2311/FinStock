import { salesAPI } from './api';
import { getErrorMessage } from '../utils/errorMessages';

const DB_NAME = 'finstock-offline-pos';
const STORE = 'cashier';
export const offlineScope = (user) => String(user?._id || user?.id || user?.email || '');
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
export const readPos = async (scope) => {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(scope);
    request.onsuccess = () => resolve(request.result || { catalog: null, sales: [] });
    request.onerror = () => reject(new Error('Saved sales could not be read. Retry before accepting payment.'));
  });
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
export const pendingSales = (state) => state.sales.filter((sale) => sale.status !== 'synced');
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
  if (!Array.isArray(catalog.products) || !catalog.token) throw new Error('Offline catalog was incomplete. Retry preparation.');
  return exclusive(async () => {
    const state = await readPos(scope);
    if (!pendingSales(state).length && (state.revision || 0) === (initial.revision || 0)) {
      state.catalog = catalog;
      await writePos(scope, state);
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
    status: 'pending', catalogIssuedAt: state.catalog.issuedAt, receipt: savedReceipt,
    payload: { ...payload, paymentMethod: 'Cash', offlineTotal: receipt.total, offlineCatalog: state.catalog.token, offlineOccurredAt: occurredAt }
  });
  await writePos(scope, state);
  return savedReceipt;
});

export const syncPos = (scope) => {
  if (!navigator.locks) throw new Error('Secure device locking is unavailable.');
  return navigator.locks.request('finstock-offline-pos-sync', async () => {
    while (navigator.onLine) {
      const entry = pendingSales(await readPos(scope))[0];
      if (!entry) break;
      let receipt;
      let failure;
      try {
        receipt = await salesAPI.complete(entry.payload);
        if (!receipt?._id || receipt.clientRequestId !== entry.payload.clientRequestId
          || !Array.isArray(receipt.items) || !receipt.items.length
          || !Number.isFinite(receipt.total) || receipt.total !== entry.receipt.total
          || !Number.isFinite(new Date(receipt.createdAt).getTime())) {
          throw new Error('Server confirmation was incomplete. Retry sync.');
        }
      } catch (error) {
        failure = error;
      }
      // Network waits never block a local checkout. Merge the acknowledgment into
      // the latest state so sales saved during delivery cannot be overwritten.
      await exclusive(async () => {
        const state = await readPos(scope);
        const saved = state.sales.find((sale) => sale.payload.clientRequestId === entry.payload.clientRequestId);
        if (!saved) throw new Error('The local sale is missing. Stop and request device recovery.');
        if (!failure) {
          saved.status = 'synced';
          saved.receipt = { ...receipt, clientRequestId: entry.payload.clientRequestId };
          saved.error = '';
        } else {
          const status = failure.response?.status;
          saved.status = status >= 400 && status < 500 && status !== 429 ? 'review' : 'pending';
          saved.error = status === 401 ? 'Sign in again to sync this sale.'
            : saved.status === 'review' ? `Needs review (${status}): server rejected stock, authorization, or sale details. No new server sale was confirmed. Ask the owner to resolve the issue, then retry.`
              : getErrorMessage(failure, 'Server confirmation unavailable. The local sale is preserved; retry sync.');
        }
        await writePos(scope, state);
      });
      if (failure) break;
    }
    return readPos(scope);
  });
};
