// Browser UI checks with mocked APIs. Database behavior is tested separately.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.env.FINSTOCK_TEST_URL || 'http://127.0.0.1:5174';
const ownerId = '507f1f77bcf86cd799439011';
const poId = '507f1f77bcf86cd799439012';
const output = path.join(process.env.TEMP, 'finstock-functional-browser');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(({ ownerId }) => localStorage.setItem('user', JSON.stringify({ id: ownerId, _id: ownerId, role: 'admin', fullName: 'QA Owner', businessName: 'QA Store' })), { ownerId });
      let paid = 0;
      let archived = false;
      const paymentKeys = [];
      let failReplacements = true;
      let salesReads = 0;
      const order = { _id: poId, poNumber: 'PO-QA-2026', supplier: 'QA Supplier', supplierId: '507f1f77bcf86cd799439013', status: 'Pending', total: 100, items: 4, itemDetails: [{ productId: '507f1f77bcf86cd799439014', productName: 'QA Product', sku: 'QA-001', quantity: 4, unitCost: 25 }], createdAt: new Date().toISOString() };
      await page.route(/\/api\//, async route => {
        const request = route.request();
        const url = new URL(request.url());
        const endpoint = url.pathname.replace(/^.*\/api/, '');
        let body = {};
        let status = 200;
        if (endpoint.startsWith('/inventory-reports')) { status = 503; body = { message: 'Report temporarily unavailable' }; }
        else if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/auth/profile') body = { user: { _id: ownerId, role: 'admin', fullName: 'QA Owner', businessName: 'QA Store' } };
        else if (endpoint.endsWith('/payments') && endpoint.includes('/purchase-orders/')) {
          if (request.method() === 'POST') {
            const payload = request.postDataJSON();
            paymentKeys.push(payload.clientRequestId);
            if (paymentKeys.length === 1) { status = 500; body = { message: 'Payment confirmation unavailable' }; }
            else { paid = payload.amount; body = { payment: { _id: 'payment-1', amount: paid } }; }
          } else body = { amountPaid: paid, remainingBalance: 100 - paid, paymentStatus: paid ? 'Paid' : 'Unpaid', canPay: true, payments: paid ? [{ _id: 'payment-1', amount: paid, recordedBy: 'QA Owner', createdAt: new Date().toISOString() }] : [] };
        } else if (endpoint === '/procurement/purchase-orders') body = { purchaseOrders: archived ? [] : [{ ...order, amountPaid: paid, paymentStatus: paid ? 'Paid' : 'Unpaid', paymentArrangement: 'Pay Upon Receiving' }] };
        else if (endpoint === '/procurement/purchase-orders/archived') body = { purchaseOrders: [{ ...order, archived: true, amountPaid: paid, paymentStatus: paid ? 'Paid' : 'Unpaid' }] };
        else if (endpoint === '/procurement/receivings') body = { receivings: [] };
        else if (endpoint === '/suppliers') body = { suppliers: [{ _id: order.supplierId, company: 'QA Supplier', status: 'Active' }] };
        else if (endpoint === '/products') body = { products: [{ _id: order.itemDetails[0].productId, name: 'QA Product', stock: 10, cost: 25, price: 30, category: 'Tools', sku: 'QA-001', suppliers: [{ supplierId: order.supplierId, name: 'QA Supplier', cost: 25 }] }] };
        else if (endpoint === '/sales') { salesReads++; body = { sales: [] }; }
        else if (endpoint === '/transactions') body = { transactions: [
          { _id: `purchase-order:${poId}`, sourceId: poId, purchaseOrderId: poId, code: order.poNumber, customer: order.supplier, total: 100, status: paid ? 'Paid' : 'Unpaid', createdAt: order.createdAt, recordedBy: 'QA Owner', kind: 'purchase-order' },
          ...(paid ? [{ _id: 'supplier-payment:payment-1', sourceId: 'payment-1', purchaseOrderId: poId, code: order.poNumber, customer: order.supplier, total: -paid, status: 'Paid', createdAt: order.createdAt, recordedBy: 'QA Owner', kind: 'supplier-payment' }] : [])
        ] };
        else if (endpoint === '/sales/purchase-orders') body = { transactions: [
          { _id: poId, purchaseOrderId: poId, poNumber: order.poNumber, supplier: order.supplier, total: 100, paymentStatus: paid ? 'Paid' : 'Unpaid', createdAt: order.createdAt, recordedBy: 'QA Owner', kind: 'purchase-order', cashOut: 0 },
          ...(paid ? [{ _id: 'payment-1', purchaseOrderId: poId, poNumber: order.poNumber, supplier: order.supplier, total: paid, paymentStatus: 'Paid', createdAt: order.createdAt, recordedBy: 'QA Owner', kind: 'supplier-payment', typeLabel: 'Purchase Order', cashOut: paid }] : [])
        ] };
        else if (endpoint === '/sales/replacements') {
          if (failReplacements) { status = 403; body = { message: 'Source temporarily unavailable' }; }
          else body = { replacements: [], total: 0, page: 1, limit: 100 };
        } else if (endpoint === '/cash/balance') body = { balance: { openingBalance: 1000 } };
        else if (endpoint === '/cash/adjustments') body = { adjustments: [] };
        else if (endpoint === '/cash/summary') body = { timeZone: 'Asia/Manila', currentPosition: { hasOpeningCash: true, openingBalance: { amount: 1000, effectiveDate: new Date().toISOString().slice(0, 10) }, currentCashBalance: 1000 - paid, totalCashOut: paid }, periodSummary: { cashSales: 0, adjustmentsIn: 0, adjustmentsOut: 0, supplierCashOut: paid, totalCashOut: paid, netCashMovement: -paid }, cashLedger: paid ? [{ dateTime: order.createdAt, reference: order.poNumber, type: 'Purchase Order', description: 'Purchase Order payment - QA Supplier', cashIn: 0, cashOut: paid, runningBalance: 1000 - paid, recordedBy: 'QA Owner', sourceType: 'supplier_payment', sourceId: poId }] : [] };
        else if (endpoint === '/settings') body = { settings: { company: { businessName: 'QA Store' }, branding: {} } };
        else if (endpoint === '/notifications') body = { notifications: [], counts: { all: 0, unread: 0 }, unreadCount: 0 };
        else if (endpoint.includes('health')) body = { database: 'connected', status: 'ok' };
        await route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,x-csrf-token' }, body: JSON.stringify(body) });
      });
      await page.goto(`${base}/owner/inventory/inventory-reports`);
      const picker = page.getByRole('combobox', { name: 'Inventory report period' });
      await picker.waitFor();
      assert.equal(await page.locator('.inventory-reports-container').getByText('Report period', { exact: true }).count(), 0);
      await page.locator('.inventory-report-header-actions').getByRole('combobox', { name: 'Inventory report period' }).waitFor();
      await picker.click();
      await page.getByRole('option', { name: 'Last 7 Days', exact: true }).click();
      await picker.getByText('Last 7 Days').waitFor();
      await picker.click();
      await page.getByRole('option', { name: 'Custom', exact: true }).click();
      await page.locator('.inventory-report-header-actions input[type=date]').first().fill('2026-09-01');
      await page.locator('.inventory-report-header-actions input[type=date]').last().fill('2026-09-30');
      await page.getByRole('button', { name: 'Apply dates', exact: true }).click();
      await page.getByText('2026-09-01 to 2026-09-30', { exact: true }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await picker.click();
      await page.getByRole('option', { name: 'All Time', exact: true }).click();
      const inventoryWidth = (await picker.boundingBox()).width;
      assert(inventoryWidth < 170, `Compact All Time filter: ${inventoryWidth}px`);
      await page.goto(`${base}/owner/sales/sales-reports`);
      const salesPicker = page.getByRole('combobox', { name: 'Sales report period' });
      await salesPicker.waitFor();
      assert.equal((await salesPicker.boundingBox()).width, inventoryWidth);
      await salesPicker.click();
      await page.getByRole('option', { name: 'Last 7 Days', exact: true }).click();
      await salesPicker.getByText('Last 7 Days').waitFor();
      await salesPicker.press('ArrowDown');
      await page.getByRole('listbox', { name: 'Sales report period' }).waitFor();
      await salesPicker.press('Escape');
      assert.equal(await salesPicker.getAttribute('aria-expanded'), 'false');
      await page.goto(`${base}/owner/notifications`);
      await page.locator('.notifications-filter-card').waitFor();
      assert(await page.locator('.notifications-filter-card').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
      console.log(`${viewport.width}px: inventory header presets/custom dates and notification card bounds passed`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });



