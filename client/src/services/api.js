// src/services/api.js
import axios from 'axios';
import { emitNotificationSync } from '../utils/notificationSync';
import { clearBusinessCache, publishBusinessChange } from './queryCache';

const buildApiUrl = (value) => {
  if (!value) return null;

  const trimmed = String(value).trim().replace(/\/$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const isViteDev = import.meta.env.DEV;

// Keep browser API calls same-origin in production so auth and CSRF cookies
// stay attached while Vercel rewrites /api requests to the backend project.
const API_URL = isViteDev
  ? (buildApiUrl(import.meta.env.VITE_API_URL) || '/api')
  : '/api';
const API_TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS) || 30000;
const INSIGHTS_TIMEOUT_MS = Number(import.meta.env.VITE_INSIGHTS_TIMEOUT_MS) || 160000;
// Checkout can include many stock lines and an atomic commit on the API function.
const SALE_TIMEOUT_MS = 160000;

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
  timeout: API_TIMEOUT_MS
});

let csrfToken = null;

const fetchCsrfToken = async () => {
  if (csrfToken) return csrfToken;
  const response = await api.get('/csrf-token');
  csrfToken = response.data?.csrfToken || null;
  return csrfToken;
};

// Attach CSRF token for non-GET requests
api.interceptors.request.use(async (config) => {
  const method = String(config.method || 'get').toLowerCase();
  const url = config.url || '';
  if (/^\/auth\/(login|logout|verify-login-otp)(?:\?|$)/.test(url)) clearBusinessCache();
  const isSafe = method === 'get' || method === 'head' || method === 'options';
  if (!isSafe && !url.includes('/csrf-token')) {
    const token = await fetchCsrfToken();
    if (token) {
      config.headers['x-csrf-token'] = token;
    }
  }
  return config;
});

// A transient read failure (server still warming up its DB connection, a
// dropped connection, one slow/failed round trip) shouldn't surface as an
// error if a couple of quick retries would have succeeded. This only retries
// safe, idempotent GET requests, and only for failures that are plausibly
// temporary — never for 4xx (auth/validation/permission) responses, which are
// real and retrying them would just repeat the same rejection.
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const MAX_GET_RETRIES = 2;
const isRetryableFailure = (error) => {
  const method = String(error.config?.method || 'get').toLowerCase();
  if (method !== 'get') return false;
  if (!error.response) return true; // network error / timeout / no response at all
  return RETRYABLE_STATUS.has(error.response.status);
};
const delay = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Handle response errors
api.interceptors.response.use(
  (response) => {
    const method = String(response.config?.method || 'get').toLowerCase();
    if (!['get', 'head', 'options'].includes(method)) {
      publishBusinessChange(response.config?.url || '');
      emitNotificationSync();
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config || {};
    const isCsrfError = error.response?.status === 403
      && (error.response?.data?.message || '').includes('CSRF');
    if (isCsrfError && !originalRequest._retry) {
      originalRequest._retry = true;
      csrfToken = null;
      await fetchCsrfToken();
      originalRequest.headers = originalRequest.headers || {};
      if (csrfToken) {
        originalRequest.headers['x-csrf-token'] = csrfToken;
      }
      return api(originalRequest);
    }
    if (isRetryableFailure(error)) {
      const attempt = originalRequest._retryCount || 0;
      if (attempt < MAX_GET_RETRIES) {
        originalRequest._retryCount = attempt + 1;
        await delay(400 * 2 ** attempt); // 400ms, then 800ms
        if (import.meta.env.DEV) {
          console.warn(`[api] retrying ${originalRequest.url} (attempt ${attempt + 1}/${MAX_GET_RETRIES}) after`, error.response?.status || error.code || error.message);
        }
        return api(originalRequest);
      }
    }
    const status = error.response?.status;
    const failedMethod = String(originalRequest.method || 'get').toLowerCase();
    if (!['get', 'head', 'options'].includes(failedMethod)
      && (!error.response || status === 409 || status >= 500)) {
      // A lost response may follow a committed write. Re-read authoritative
      // data instead of treating the pre-request cache as freshly confirmed.
      publishBusinessChange(originalRequest.url || '');
    }
    const responseMessage = String(error.response?.data?.message || '');
    const sessionIsInvalid = status === 401
      || (status === 403 && /invalid or expired token|token is no longer valid/i.test(responseMessage));
    if (sessionIsInvalid) {
      clearBusinessCache();
      const requestUrl = error.config?.url || '';
      const isPublicAuthRequest = /\/auth\/(login|register|forgot-password|reset-password|request-|verify-)/.test(requestUrl);
      if (!isPublicAuthRequest) {
        localStorage.removeItem('user');
        sessionStorage.removeItem('user');
        const currentPath = `${window.location.pathname}${window.location.search}`;
        if (currentPath.startsWith('/')) {
          sessionStorage.setItem('finstock:return-to', currentPath);
        }
        if (window.location.pathname.includes('/point-of-sale')) {
          window.dispatchEvent(new Event('finstock:pos-session-expired'));
          return Promise.reject(error);
        }
        if (!window.location.pathname.startsWith('/login')) {
          window.location.assign('/login?reason=session-expired');
        }
      }
    }
    return Promise.reject(error);
  }
);

// Auth API calls
export const authAPI = {
  validateRegistrationInvite: async (token) => (await api.get('/auth/register-invite/validate', { params: { token } })).data,
  register: async (userData) => (await api.post('/auth/register', userData)).data,
  login: async (credentials) => (await api.post('/auth/login', credentials)).data,
  requestEmailOtp: async (email) => (await api.post('/auth/request-email-otp', { email })).data,
  verifyEmailOtp: async (payload) => (await api.post('/auth/verify-email-otp', payload)).data,
  requestLoginOtp: async (email) => (await api.post('/auth/request-login-otp', { email })).data,
  verifyLoginOtp: async (payload) => (await api.post('/auth/verify-login-otp', payload)).data,
  getProfile: async () => (await api.get('/auth/profile')).data,
  getActiveSessions: async () => (await api.get('/auth/sessions')).data,
  signOutSession: async (id) => (await api.delete(`/auth/sessions/${encodeURIComponent(id)}`)).data,
  getTrustedDevices: async () => (await api.get('/auth/trusted-devices')).data,
  removeTrustedDevice: async (id) => (await api.delete(`/auth/trusted-devices/${encodeURIComponent(id)}`)).data,
  updateProfile: async (updates) => (await api.put('/auth/profile', updates)).data,
  changePassword: async (passwordData) => (await api.post('/auth/change-password', passwordData)).data,
  forgotPassword: async (email) => (await api.post('/auth/forgot-password', { email })).data,
  verifyPasswordResetOtp: async (payload) => (await api.post('/auth/verify-otp', payload)).data,
  resetPassword: async (payload) => (await api.post('/auth/reset-password', payload)).data,
  logout: async () => {
    const response = await api.post('/auth/logout');
    localStorage.removeItem('user');
    return response.data;
  },
};

// User Management API calls
export const userAPI = {
  getAll: async () => {
    const response = await api.get('/users');
    return response.data.users || [];
  },
  create: async (payload) => {
    const response = await api.post('/users', payload);
    return response.data.user;
  },
  update: async (id, payload) => {
    const response = await api.put(`/users/${id}`, payload);
    return response.data.user;
  },
  updateStatus: async (id, isActive) => {
    const response = await api.patch(`/users/${id}/status`, { isActive });
    return response.data.user;
  },
  getArchived: async () => {
    const response = await api.get('/users/archived');
    return response.data.users || [];
  },
  archive: async (id) => {
    const response = await api.patch(`/users/${id}/archive`);
    return response.data.user;
  },
  restore: async (id) => {
    const response = await api.patch(`/users/${id}/restore`);
    return response.data.user;
  },
  delete: async (id) => {
    const response = await api.delete(`/users/${id}`);
    return response.data;
  }
};

// ✅ Product API calls
export const productAPI = {
  getCategories: async () => {
    const response = await api.get('/products/categories');
    return response.data.categories || [];
  },
  createCategory: async (categoryData) => {
    const response = await api.post('/products/categories', categoryData);
    return response.data.category;
  },
  updateCategory: async (id, categoryData) => {
    const response = await api.put(`/products/categories/${id}`, categoryData);
    return response.data.category;
  },
  deleteCategory: async (id) => {
    const response = await api.delete(`/products/categories/${id}`);
    return response.data;
  },
  getAll: async () => {
    const response = await api.get('/products');
    return response.data.products || [];
  },
  getArchived: async (params) => {
    const response = await api.get('/products/archived', { params });
    return response.data.products || [];
  },
  getById: async (id) => {
    const response = await api.get(`/products/${id}`);
    return response.data.product;
  },
  create: async (productData) => {
    const response = await api.post('/products', productData);
    return response.data.product;
  },
  update: async (id, productData) => {
    const response = await api.put(`/products/${id}`, productData);
    return response.data.product;
  },
  archive: async (id) => {
    const response = await api.patch(`/products/${id}/archive`);
    return response.data.product;
  },
  restore: async (id) => {
    const response = await api.patch(`/products/${id}/restore`);
    return response.data.product;
  },
};

export default api;

// Stock movement API
export const stockAPI = {
  getAll: async (params) => {
    const response = await api.get('/stock-movements', { params });
    return response.data.movements || [];
  },
  create: async (movement) => {
    const response = await api.post('/stock-movements', movement);
    return response.data.movement;
  },
  getById: async (id) => {
    const response = await api.get(`/stock-movements/${id}`);
    return response.data.movement;
  }
};

// Sales API
export const replacementAPI = {
  findTransactions: async params => (await api.get('/sales/replacements/transactions', { params })).data,
  transactionItems: async id => (await api.get(`/sales/replacements/transactions/${id}`)).data,
  products: async search => (await api.get('/sales/replacements/products', { params: { search } })).data.products,
  list: async params => (await api.get('/sales/replacements', { params })).data,
  get: async id => (await api.get(`/sales/replacements/${id}`)).data.replacement,
  preview: async payload => (await api.post('/sales/replacements/preview', payload)).data.replacement,
  create: async payload => (await api.post('/sales/replacements', payload)).data.replacement,
  action: async (id, action, payload = {}) => (await api.post(`/sales/replacements/${id}/${action}`, payload)).data.replacement
};
export const transactionsAPI = {
  getAll: async () => {
    const { data } = await api.get('/transactions');
    if (!Array.isArray(data.transactions) || data.transactions.some(row =>
      !row.sourceId || !row.kind || (['sale', 'exchange'].includes(row.kind) && !row.source))) {
      throw new Error('Transaction data was incomplete. Please refresh.');
    }
    return data.transactions;
  }
};
export const salesAPI = {
  getInventoryReplacementHistory: async () => (await api.get('/sales/inventory-replacement-history')).data.sales,
  getPurchaseOrderTransactions: async () => (await api.get('/sales/purchase-orders')).data.transactions,
  offlineCatalog: async () => (await api.get('/sales/offline-catalog', { timeout: 10000 })).data,
  getAll: async (params) => {
    const response = await api.get('/sales', { params });
    return response.data.sales || [];
  },
  getForecast: async (params) => {
    const response = await api.get('/sales/forecast', { params });
    return response.data.forecast || null;
  },
  generateForecast: async (payload) => {
    const response = await api.post('/sales/forecast', payload);
    return response.data.forecast || null;
  },
  complete: async (salePayload) => {
    const response = await api.post('/sales/complete', salePayload, { timeout: SALE_TIMEOUT_MS });
    return response.data.sale;
  },
  // Offline sync needs the whole envelope: `duplicate` marks a sale the server
  // already holds for this request id, which is a success, not a failure.
  completeForSync: async (salePayload) => {
    const response = await api.post('/sales/complete', salePayload, { timeout: SALE_TIMEOUT_MS });
    return { sale: response.data.sale, duplicate: Boolean(response.data.duplicate) };
  },
  emailReceipt: async (saleId, payload = {}) => {
    const response = await api.post(`/sales/${saleId}/email-receipt`, payload);
    return response.data;
  }
};

// Reports whether the API answers AND its database can persist a sale. A
// browser that says "online" proves neither, so POS sync asks before sending.
export const systemAPI = {
  health: async () => {
    const response = await api.get('/health', { timeout: 8000, _retryCount: MAX_GET_RETRIES });
    return response.data;
  }
};

// Audit Log API
export const auditLogAPI = {
  getEntries: async (params) => {
    const response = await api.get('/audit-log', { params });
    return response.data;
  },
  getFilterOptions: async () => {
    const response = await api.get('/audit-log/filters');
    return response.data;
  }
};

export const notificationAPI = {
  list: async (params) => (await api.get('/notifications', { params })).data,
  markRead: async (ids) => (await api.patch('/notifications/read', { ids })).data,
  markAllRead: async () => (await api.patch('/notifications/read-all')).data,
  archive: async (id) => (await api.patch(`/notifications/${id}/archive`)).data,
  unarchive: async (id) => (await api.patch(`/notifications/${id}/unarchive`)).data,
  remove: async (id) => (await api.delete(`/notifications/${id}`)).data
};

// Cash API
export const cashAPI = {
  getBalance: async () => {
    const response = await api.get('/cash/balance');
    return response.data.balance || { openingBalance: 0 };
  },
  updateBalance: async (payload) => {
    const response = await api.put('/cash/balance', payload);
    return response.data.balance;
  },
  setOpeningCash: async (payload) => {
    const response = await api.post('/cash/opening', payload);
    return response.data.balance;
  },
  getSummary: async (params) => {
    const response = await api.get('/cash/summary', { params });
    return response.data;
  },
  getAdjustments: async (params) => {
    const response = await api.get('/cash/adjustments', { params });
    return response.data.adjustments || [];
  },
  createAdjustment: async (payload) => {
    const response = await api.post('/cash/adjustments', payload);
    return response.data.adjustment;
  },
  getLinkableTransactions: async (params) => {
    const response = await api.get('/cash/transactions', { params });
    return response.data.transactions || [];
  },
  getReconciliations: async (params) => {
    const response = await api.get('/cash/reconciliations', { params });
    return response.data.reconciliations || [];
  },
  createReconciliation: async (payload) => {
    const response = await api.post('/cash/reconciliations', payload);
    return response.data.reconciliation;
  }
};

// Inventory Reports API
export const inventoryReportAPI = {
  getReport: async (params) => {
    const response = await api.get('/inventory-reports', { params });
    return response.data;
  },
  getForecast: async (params) => {
    const response = await api.get('/inventory-reports/forecast', { params });
    return response.data.forecast || null;
  },
  generateForecast: async (payload) => {
    const response = await api.post('/inventory-reports/forecast', payload);
    return response.data.forecast || null;
  }
};

// Settings API
export const settingsAPI = {
  get: async () => {
    const response = await api.get('/settings');
    return response.data.settings || null;
  },
  receiptHeader: async () => (await api.get('/settings/receipt-header')).data.header || {},
  requestEditOtp: async () => {
    const response = await api.post('/settings/edit-access/request-otp');
    return response.data;
  },
  verifyEditOtp: async (otp) => {
    const response = await api.post('/settings/edit-access/verify-otp', { otp });
    return response.data;
  },
  update: async (payload, editToken) => {
    const response = await api.put('/settings', payload, {
      headers: editToken ? { 'x-settings-edit-token': editToken } : {}
    });
    return response.data.settings;
  }
};

// Supplier API
export const supplierAPI = {
  getAll: async (params) => {
    const response = await api.get('/suppliers', { params });
    return response.data.suppliers || [];
  },
  getArchived: async () => {
    const response = await api.get('/suppliers/archived');
    return response.data.suppliers || [];
  },
  getById: async (id) => {
    const response = await api.get(`/suppliers/${id}`);
    return response.data.supplier;
  },
  create: async (payload) => {
    const response = await api.post('/suppliers', payload);
    return response.data.supplier || response.data;
  },
  update: async (id, payload) => {
    const response = await api.put(`/suppliers/${id}`, payload);
    return response.data.supplier || response.data;
  },
  updateStatus: async (id, status) => {
    const response = await api.patch(`/suppliers/${id}/status`, { status });
    return response.data.supplier || response.data;
  },
  archive: async (id) => {
    const response = await api.patch(`/suppliers/${id}/archive`);
    return response.data.supplier || response.data;
  },
  restore: async (id) => {
    const response = await api.patch(`/suppliers/${id}/restore`);
    return response.data.supplier || response.data;
  }
};

// Procurement API
export const procurementAPI = {
  getSupplierPayments: async (id) => (await api.get(`/procurement/purchase-orders/${id}/payments`)).data,
  paySupplier: async (id, payload) => (await api.post(`/procurement/purchase-orders/${id}/payments`, payload)).data,
  getPurchaseOrders: async () => {
    const response = await api.get('/procurement/purchase-orders');
    return response.data.purchaseOrders || [];
  },
  getArchivedPurchaseOrders: async () => {
    const response = await api.get('/procurement/purchase-orders/archived');
    return response.data.purchaseOrders || [];
  },
  restorePurchaseOrder: async (id) => {
    const response = await api.patch(`/procurement/purchase-orders/${id}/restore`);
    return response.data.purchaseOrder;
  },
  createPurchaseOrder: async (payload) => {
    const response = await api.post('/procurement/purchase-orders', payload);
    return response.data.purchaseOrder;
  },
  updatePurchaseOrder: async (id, payload) => {
    const response = await api.patch(`/procurement/purchase-orders/${id}`, payload);
    return response.data.purchaseOrder || response.data;
  },
  deletePurchaseOrder: async (id) => {
    const response = await api.delete(`/procurement/purchase-orders/${id}`);
    return response.data;
  },
  getReceivings: async () => {
    const response = await api.get('/procurement/receivings');
    return response.data.receivings || [];
  },
  createReceiving: async (payload) => {
    const response = await api.post('/procurement/receivings', payload);
    return response.data;
  }
};

// AI Insights API Integration
export const insightsAPI = {
  generate: async (payload) => {
    const response = await api.post('/insights/generate', payload, { timeout: INSIGHTS_TIMEOUT_MS });
    return response.data;
  }
};

export const archiveAPI = {
  delete: async (type, id) => (await api.delete(`/settings/archive/${type}/${id}`)).data
};

// A backup or a restore reads the whole database, so these calls wait longer than the default.
const BACKUP_TIMEOUT_MS = 170000;
export const backupAPI = {
  list: async () => (await api.get('/backups')).data,
  create: async (payload) => (await api.post('/backups', payload, { timeout: BACKUP_TIMEOUT_MS })).data,
  restoreCopy: async (id, payload) => (await api.post(`/backups/${id}/restore-copy`, payload, { timeout: BACKUP_TIMEOUT_MS })).data,
  removeCopy: async (payload) => (await api.post('/backups/copies/remove', payload, { timeout: BACKUP_TIMEOUT_MS })).data
};
