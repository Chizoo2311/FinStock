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
      page.on('pageerror', (error) => { errors.push(error.message); console.error(error.message); });
      await page.addInitScript((id) => localStorage.setItem('user', JSON.stringify({ _id: id, id, role: 'admin', fullName: 'QA Owner', effectiveUserId: id })), ownerId);
      let delay = 300;
      let failStock = 0;
      let failEndpoint = '';
      let stockReads = 0;
      let stockQuantity = 2;
      const now = '2024-01-02T12:00:00.000Z';
      const product = { _id: '507f1f77bcf86cd799439012', name: 'Cached Product', sku: 'CACHE-001', category: 'Tiles', stock: 10, cost: 5, price: 10, status: 'In Stock' };
      const cash = { timeZone: 'Asia/Manila', currentPosition: { hasOpeningCash: true, openingBalance: { amount: 1000, effectiveDate: now.slice(0, 10) }, currentCashBalance: 1000 }, periodSummary: { cashSales: 0, adjustmentsIn: 0, adjustmentsOut: 0, totalCashOut: 0, netCashMovement: 0 }, cashLedger: [{ id: 'cash-old', dateTime: now, reference: 'OLD-CASH', type: 'Cash sale', description: 'Historic cash sale', cashIn: 10, cashOut: 0, runningBalance: 1000 }], salesActivity: [], adjustmentHistory: [] };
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
        } else if (endpoint === '/sales' || endpoint === '/sales/inventory-replacement-history') body = { sales: [{ _id: 'sale-old', transactionNumber: 'TXN-OLD', createdAt: now, customerName: 'Old Customer', total: 10, subtotal: 10, status: 'Completed', items: [] }] };
        else if (endpoint === '/sales/purchase-orders') body = { transactions: [] };
        else if (endpoint === '/sales/replacements') body = { replacements: [{ _id: 'replacement-old', code: 'REP-OLD', createdAt: now, status: 'Completed', items: [], priceDifference: 0, originalSale: { transactionNumber: 'TXN-OLD', customerLabel: 'Old Customer' } }], stats: {}, total: 1, page: 1, limit: 100 };
        else if (endpoint === '/sales/offline-catalog') body = { token: 'test', businessId: ownerId, issuedAt: Date.now(), validUntil: Date.now() + 86400000, products: [product] };
        else if (endpoint === '/cash/summary') body = cash;
        else if (endpoint === '/cash/balance') body = { balance: { openingBalance: 1000 } };
        else if (endpoint === '/cash/adjustments') body = { adjustments: [] };
        else if (endpoint === '/cash/reconciliations') body = { reconciliations: [] };
        else if (endpoint === '/users') body = { users: [] };
        else if (endpoint === '/audit-log') body = { entries: [], total: 0 };
        else if (endpoint === '/audit-log/filters') body = { entities: [], actions: [], actors: [] };
        else if (endpoint === '/insights/generate') body = { items: [{ productName: 'Cached Product', sku: 'CACHE-001', category: 'Tiles', demandLevel: 'High', probability: 97, currentStock: 10, reorderLevel: 26, recommendation: 'Order additional units for the next delivery.' }] };
        else if (endpoint === '/inventory-reports') body = { summary: { totalInventoryValue: 50, totalSkus: 1, lowStockItems: 0, categories: 1 }, insights: [], insightItems: [{ productId: product._id, name: product.name, sku: product.sku, category: 'Tiles', currentQty: 10, reorderLevel: 26, cost: 5 }], lowStockItems: [], supplierData: [], categoryValueData: [], stockDistribution: [], stockStatusByCategory: [{ category: 'Tiles', products: 1, sufficient: 0, low: 1, out: 0, replaced: 0 }], procurementData: { procurementSpend: 12345, purchaseOrdersCount: 2, delayedOrdersCount: 1, avgLeadTime: 2, receivedLeadTimeCount: 1, supplierPerformance: [{ supplier: 'Cached Supplier', orders: 2, spend: 12345, received: 1, delayed: 1, avgLeadTime: 2, performance: 'Good' }], spendingOverTime: [] }, movementHistory: [{ id: 'movement-old', date: now, product: product.name, code: product.sku, type: 'Stock In', quantity: 2 }] };
        else if (endpoint === '/notifications') body = { notifications: [], counts: { all: 0, inventory: 0, sales: 0, system: 0, archived: 0 }, unreadCount: 0, total: 0 };
        else if (endpoint === '/health') body = { database: 'connected', status: 'ok' };
        if (endpoint === failEndpoint) { status = 400; body = { message: 'Report refresh unavailable. Retry.' }; }
        await new Promise((resolve) => setTimeout(resolve, delay));
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
      });
      await page.goto(base + '/owner/inventory/stock-management');
      await page.locator('.module-loader').waitFor();
      assert.equal(await page.getByText('No stock movements yet', { exact: true }).count(), 0);
      await settle(page);
      assert(await page.getByText('Cached Product', { exact: true }).first().isVisible());
      await page.getByRole('button', { name: 'All Dates', exact: true }).click();
      await page.getByRole('button', { name: 'Today', exact: true }).click();
      await page.getByText('No stock movements match this view', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click();
      await page.getByText('Cached Product', { exact: true }).first().waitFor();
      failStock = 400;
      await page.reload();
      await settle(page);
      await page.getByText('Stock management data could not be loaded', { exact: true }).waitFor();
      assert.equal(await page.getByText('No stock movements yet', { exact: true }).count(), 0);
      failStock = 0;
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await settle(page);
      await page.getByText('Cached Product', { exact: true }).first().waitFor();
      for (const [route, marker] of [
        ['/owner/sales/transactions', 'Old Customer'],
        ['/owner/sales/returns-refunds', 'REP-OLD'],
        ['/owner/sales/payments-cash', 'OLD-CASH']
      ]) {
        await navigate(page, route);
        await settle(page);
        assert(await page.getByText(marker, { exact: true }).first().isVisible(), route);
      }
      await navigate(page, '/owner/sales/sales-reports');
      await settle(page);
      assert(await page.getByRole('button', { name: 'All Time', exact: true }).isVisible());
      await navigate(page, '/owner/inventory/inventory-reports');
      await settle(page);
      assert.equal(await page.getByLabel('Inventory report period').inputValue(), 'All Time');
      const checkAlignment = async () => {
        const mismatches = await page.locator('.inventory-reports-container table').evaluateAll((tables) => tables.flatMap((table) => {
          const headers = [...table.querySelectorAll('th')];
          return [...table.querySelectorAll('tbody tr:not(.table-state-row)')].flatMap((row) => [...row.querySelectorAll('td')].flatMap((cell, index) => {
            const header = headers[index];
            if (!header) return [];
            const expected = header.classList.contains('report-number') ? 'right' : header.classList.contains('report-action') ? 'center' : 'left';
            return getComputedStyle(cell).textAlign === expected && getComputedStyle(header).textAlign === expected ? [] : [header.textContent + ': ' + getComputedStyle(cell).textAlign];
          }));
        }));
        assert.deepEqual(mismatches, []);
      };
      for (const tab of ['Summary', 'Stock Status', 'Stock Movement', 'Procurement', 'Inventory Value']) {
        await page.locator('.report-tabs').getByRole('button', { name: tab, exact: true }).click();
        await checkAlignment();
        assert.deepEqual(errors, [], tab);
      }
      await page.locator('.report-tabs').getByRole('button', { name: 'Stock Status', exact: true }).click();
      const generate = page.getByRole('button', { name: /Generate Insights/ }).first();
      if (await generate.count()) {
        await generate.click();
        await page.locator('.sales-insight-table tbody tr').first().waitFor();
        await checkAlignment();
        assert.equal(await page.locator('.sales-insight-row-action').first().evaluate((node) => getComputedStyle(node).textAlign), 'left');
      }
      await page.screenshot({ path: path.join(process.env.TEMP, `finstock-defaults-alignment-${viewport.width}.png`), fullPage: true });
      assert.deepEqual(errors, []);
      console.log(`Historical default records, loading/error/retry and report alignment passed at ${viewport.width}px`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
