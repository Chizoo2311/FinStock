// Mocked reads only; no business records are created by this regression suite.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const path = require('node:path');
const base = process.env.FINSTOCK_TEST_URL || 'http://127.0.0.1:5173';
const ownerId = '507f1f77bcf86cd799439011';
const routes = [
  '/owner/dashboard', '/owner/inventory/product-catalog', '/owner/inventory/stock-management',
  '/owner/inventory/inventory-status', '/owner/inventory/supply-procurement', '/owner/inventory/inventory-reports',
  '/owner/sales/transactions', '/owner/sales/returns-refunds', '/owner/sales/payments-cash',
  '/owner/sales/sales-reports', '/owner/user-management', '/owner/settings',
  '/owner/settings?tab=activity', '/owner/settings?tab=archive', '/owner/notifications'
];
const navigate = async (page, route) => {
  await page.evaluate((url) => { history.pushState({}, '', url); window.dispatchEvent(new PopStateEvent('popstate')); }, route);
  await page.waitForTimeout(120);
};
const settle = async (page) => {
  await page.evaluate(async () => {
    const { queryClient } = await import('/src/services/queryCache.js');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const deadline = Date.now() + 20000;
    while (queryClient.isFetching()) {
      if (Date.now() > deadline) throw new Error('Queries did not settle');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
  await page.waitForTimeout(120);
};
const invalidate = (page, resource) => page.evaluate(async (name) => {
  const { queryClient } = await import('/src/services/queryCache.js');
  void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[2] === name });
}, resource);

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript((id) => localStorage.setItem('user', JSON.stringify({ _id: id, id, role: 'admin', fullName: 'QA Owner', effectiveUserId: id })), ownerId);
      let delay = 20;
      let failStock = 0;
      let failEndpoint = '';
      let stockReads = 0;
      let stockQuantity = 2;
      const now = new Date().toISOString();
      const product = { _id: '507f1f77bcf86cd799439012', name: 'Cached Product', sku: 'CACHE-001', category: 'Tiles', stock: 10, cost: 5, price: 10, status: 'In Stock' };
      const cash = { timeZone: 'Asia/Manila', currentPosition: { hasOpeningCash: true, openingBalance: { amount: 1000, effectiveDate: now.slice(0, 10) }, currentCashBalance: 1000 }, periodSummary: { cashSales: 0, adjustmentsIn: 0, adjustmentsOut: 0, totalCashOut: 0, netCashMovement: 0 }, cashLedger: [], salesActivity: [], adjustmentHistory: [] };
      await page.route(/\/api\//, async (route) => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let body = {};
        let status = 200;
        if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/auth/profile') body = { user: { _id: ownerId, role: 'admin', fullName: 'QA Owner' } };
        else if (endpoint === '/settings') body = { settings: { company: { businessName: 'Cached Store' }, branding: {} } };
        else if (endpoint === '/products') body = { products: [product] };
        else if (endpoint === '/products/categories') body = { categories: [{ _id: 'category-1', name: 'Tiles' }] };
        else if (endpoint.endsWith('/archived')) body = { products: [], suppliers: [], users: [], purchaseOrders: [] };
        else if (endpoint === '/suppliers') body = { suppliers: [{ _id: 'supplier-1', company: 'Cached Supplier', status: 'Active', categories: ['Tiles'] }] };
        else if (endpoint === '/procurement/purchase-orders') body = { purchaseOrders: [] };
        else if (endpoint === '/procurement/receivings') body = { receivings: [] };
        else if (endpoint === '/stock-movements') {
          stockReads++;
          status = failStock || 200;
          body = status === 200 ? { movements: [{ _id: 'movement-1', type: 'Stock In', product, quantity: stockQuantity, date: now, currentStock: 10, reason: 'Cached stock receipt' }] } : { message: 'Stock data unavailable. Retry.' };
        } else if (endpoint === '/sales' || endpoint === '/sales/inventory-replacement-history') body = { sales: [] };
        else if (endpoint === '/sales/purchase-orders' || endpoint === '/transactions') body = { transactions: [] };
        else if (endpoint === '/sales/replacements') body = { replacements: [], stats: {}, total: 0, page: 1, limit: 100 };
        else if (endpoint === '/sales/offline-catalog') body = { token: 'test', businessId: ownerId, issuedAt: Date.now(), validUntil: Date.now() + 86400000, products: [product] };
        else if (endpoint === '/cash/summary') body = cash;
        else if (endpoint === '/cash/balance') body = { balance: { openingBalance: 1000 } };
        else if (endpoint === '/cash/adjustments') body = { adjustments: [] };
        else if (endpoint === '/cash/reconciliations') body = { reconciliations: [] };
        else if (endpoint === '/users') body = { users: [] };
        else if (endpoint === '/audit-log') body = { entries: [], total: 0 };
        else if (endpoint === '/audit-log/filters') body = { entities: [], actions: [], actors: [] };
        else if (endpoint === '/inventory-reports') body = { summary: { totalInventoryValue: 50, totalSkus: 1, lowStockItems: 0, categories: 1 }, insights: [], insightItems: [], lowStockItems: [], supplierData: [], categoryValueData: [], stockDistribution: [], movementHistory: [] };
        else if (endpoint === '/notifications') body = { notifications: [], counts: { all: 0, inventory: 0, sales: 0, system: 0, archived: 0 }, unreadCount: 0, total: 0 };
        else if (endpoint === '/health') body = { database: 'connected', status: 'ok' };
        if (endpoint === failEndpoint) { status = 400; body = { message: 'Report refresh unavailable. Retry.' }; }
        await new Promise((resolve) => setTimeout(resolve, delay));
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
      });
      await page.goto(base + routes[0], { waitUntil: 'domcontentloaded', timeout: 90000 });
      for (const route of routes) {
        await navigate(page, route);
        await settle(page);
        assert.deepEqual(errors, [], route);
        assert.equal(await page.locator('.module-loader').count(), 0, `initial load completed: ${route}`);
      }
      // Slow every subsequent response. Returning to cached screens must not wait for HTTP.
      delay = 1600;
      for (const route of routes) {
        await navigate(page, route);
        assert.deepEqual(errors, [], route);
        assert.equal(await page.locator('.module-loader').count(), 0, `cached revisit: ${route}`);
      }
      await navigate(page, '/owner/inventory/stock-management');
      await invalidate(page, 'stock-movements-view');
      await page.waitForTimeout(100);
      assert.equal(await page.locator('.module-loader').count(), 0, 'stale cached data remains visible during refresh');
      await page.getByText('Cached Product', { exact: true }).first().waitFor();
      await settle(page);
      failStock = 400;
      await invalidate(page, 'stock-movements-view');
      await settle(page);
      await page.getByRole('alert').filter({ hasText: 'Stock data unavailable' }).waitFor();
      assert(await page.getByText('Cached Product', { exact: true }).count(), 'recoverable error retains data');
      failStock = 0;
      delay = 20;
      const readsBeforeRetry = stockReads;
      await page.getByRole('button', { name: 'Retry', exact: true }).first().click();
      await settle(page);
      assert(stockReads > readsBeforeRetry);
      stockQuantity = 7;
      await page.evaluate(async () => (await import('/src/services/queryCache.js')).publishBusinessChange('/stock-movements'));
      await settle(page);
      const cachedQuantity = await page.evaluate(async () => {
        const { queryClient, businessQueryOptions } = await import('/src/services/queryCache.js');
        return queryClient.getQueryData(businessQueryOptions('stock-movements-view', {}).queryKey)[0].quantity;
      });
      assert.equal(cachedQuantity, 7, 'mutation invalidation refreshes stock');
      failStock = 403;
      await invalidate(page, 'stock-movements-view');
      await settle(page);
      assert.equal(await page.getByText('Cached Product', { exact: true }).count(), 0, 'permission error hides cached rows');
      failStock = 0;
      await navigate(page, '/owner/inventory/inventory-reports');
      await settle(page);
      failEndpoint = '/inventory-reports';
      await invalidate(page, 'inventory-report');
      await settle(page);
      await page.getByText('Inventory report may be out of date', { exact: true }).waitFor();
      assert(await page.locator('.tab-content .ir-kpi-grid').count(), 'inventory report retains its totals after refresh failure');
      failEndpoint = '';
      await navigate(page, '/owner/sales/sales-reports');
      await settle(page);
      await page.getByRole('button', { name: 'Cash & Reconciliation', exact: true }).click();
      failEndpoint = '/cash/summary';
      await invalidate(page, 'cash-summary');
      await settle(page);
      await page.getByText('Cash totals may be out of date', { exact: true }).waitFor();
      assert(await page.locator('.cash-reconciliation-kpis').count(), 'cash report retains its totals after refresh failure');
      failEndpoint = '';
      await navigate(page, '/owner/settings?tab=account');
      await settle(page);
      const name = page.locator('.settings-hub-panel input').first();
      await name.fill('Unsaved display name');
      await invalidate(page, 'profile');
      await settle(page);
      assert.equal(await name.inputValue(), 'Unsaved display name', 'background refresh preserves the profile draft');
      await page.screenshot({ path: path.join(process.env.TEMP, `page-cache-${viewport.width}.png`), fullPage: true });
      await navigate(page, '/owner/sales/point-of-sale');
      await page.getByText('Cached Product', { exact: true }).first().waitFor();
      await navigate(page, '/owner/settings');
      delay = 1600;
      await navigate(page, '/owner/sales/point-of-sale');
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.module-loader').count(), 0, 'POS reuses its prepared device catalog');
      await page.getByText('Cached Product', { exact: true }).first().waitFor();
      assert.deepEqual(errors, []);
      console.log(`PASS ${viewport.width}px: ${routes.length} cached pages, stale refresh, retry, invalidation, permissions, draft protection, POS reuse`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
