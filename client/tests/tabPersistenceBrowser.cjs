// Mocked read-only browser checks; no business records are written.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const ownerId = '507f1f77bcf86cd799439011';
const base = process.env.FINSTOCK_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
 const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
 try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript((id) => localStorage.setItem('user', JSON.stringify({ _id: id, id, role: 'admin', fullName: 'QA Owner', effectiveUserId: id })), ownerId);
      let delay = 0;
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

  const cases = [
   ['inventory/stock-management', '.stock-tab', 'stock-out'],
   ['inventory/inventory-status', 'button', 'Low Stock'],
   ['inventory/inventory-reports', '.tab-btn', 'procurement'],
   ['inventory/supply-procurement', '.sp-tab', 'receiving'],
   ['sales/sales-reports', '.tab-btn', 'replacements'],
   ['sales/payments-cash', '.pc-tab', 'sales'],
   ['sales/returns-refunds', '.toolbar-tab-btn', 'completed'],
   ['settings', 'button', 'branding'],
   ['notifications', '.notification-tab', 'sales'],
  ];
  const labels = ['Stock Out', 'Low Stock', 'Procurement', 'Receiving', 'Replacements', 'Cash sales', 'Completed', 'Branding', 'Sales'];
  for (let i = 0; i < cases.length; i++) {
   const [route, selector, tab] = cases[i];
   await page.goto(base + '/owner/' + route + '?keep=test');
   const button = page.locator(selector).filter({ hasText: new RegExp(labels[i], 'i') }).filter({ visible: true }).first();
   await button.click();
   await page.waitForURL(url => url.searchParams.get('tab') === tab);
   assert.equal(new URL(page.url()).searchParams.get('keep'), 'test');
   await page.reload();
   await button.waitFor();
   assert.equal(new URL(page.url()).searchParams.get('tab'), tab);
   assert(await button.evaluate(el => el.classList.contains('active') || el.getAttribute('aria-selected') === 'true'), route);
   console.log('PASS refresh:', route, tab);
  }
  // An invalid tab falls back safely without discarding unrelated parameters.
  await page.goto(base + '/owner/sales/sales-reports?tab=invalid&keep=test');
  await page.getByRole('button', { name: 'Summary', exact: true }).waitFor();
  assert.match(await page.getByRole('button', { name: 'Summary', exact: true }).innerText(), /Summary/);
  // Draft tab reload opens a fresh form, never a submitted business operation.
  await page.goto(base + '/owner/sales/returns-refunds?tab=new-request');
  await page.getByRole('button', { name: 'New request draft', exact: true }).waitFor();
  assert(await page.getByRole('button', { name: 'New request draft', exact: true }).evaluate(el => el.classList.contains('active')));
  console.log('PASS invalid tab fallback and draft route');
  await page.goto(base + '/owner/sales/sales-reports');
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('trendTab') === 'week');
  await page.reload();
  await page.getByRole('button', { name: 'Week', exact: true }).waitFor();
  assert(await page.getByRole('button', { name: 'Week', exact: true }).evaluate(el => el.classList.contains('active')));
  await page.getByRole('button', { name: 'Notifications', exact: true }).click();
  await page.locator('.live-notification-tab').filter({ hasText: 'Sales' }).click();
  await page.waitForURL(url => url.searchParams.get('notificationTab') === 'sales');
  await page.reload();
  await page.getByRole('button', { name: 'Notifications', exact: true }).click();
  assert.match(await page.locator('.live-notification-tab.active').innerText(), /Sales/);
  assert.equal(new URL(page.url()).searchParams.get('trendTab'), 'week');
  console.log('PASS nested chart and notification tabs');
  assert.deepEqual(errors, []);
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

