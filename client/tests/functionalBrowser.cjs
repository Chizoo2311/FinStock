// Browser UI checks with mocked APIs. Database behavior is tested separately.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = 'http://127.0.0.1:5174';
const ownerId = '507f1f77bcf86cd799439011';
const poId = '507f1f77bcf86cd799439012';
const output = path.join(process.env.TEMP, 'finstock-functional-browser');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(({ ownerId }) => localStorage.setItem('user', JSON.stringify({ id: ownerId, _id: ownerId, role: 'admin', fullName: 'QA Owner', businessName: 'QA Store' })), { ownerId });
      let paid = 0;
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
        if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/auth/profile') body = { user: { _id: ownerId, role: 'admin', fullName: 'QA Owner', businessName: 'QA Store' } };
        else if (endpoint.endsWith('/payments') && endpoint.includes('/purchase-orders/')) {
          if (request.method() === 'POST') {
            const payload = request.postDataJSON();
            paymentKeys.push(payload.clientRequestId);
            if (paymentKeys.length === 1) { status = 500; body = { message: 'Payment confirmation unavailable' }; }
            else { paid = payload.amount; body = { payment: { _id: 'payment-1', amount: paid } }; }
          } else body = { amountPaid: paid, remainingBalance: 100 - paid, paymentStatus: paid ? 'Partially Paid' : 'Unpaid', canPay: true, payments: paid ? [{ _id: 'payment-1', amount: paid, recordedBy: 'QA Owner', createdAt: new Date().toISOString() }] : [] };
        } else if (endpoint === '/procurement/purchase-orders') body = { purchaseOrders: [{ ...order, amountPaid: paid }] };
        else if (endpoint === '/procurement/receivings') body = { receivings: [] };
        else if (endpoint === '/suppliers') body = { suppliers: [{ _id: order.supplierId, company: 'QA Supplier', status: 'Active' }] };
        else if (endpoint === '/products') body = { products: [{ _id: order.itemDetails[0].productId, name: 'QA Product', stock: 10, price: 30, category: 'Tools', sku: 'QA-001' }] };
        else if (endpoint === '/sales') { salesReads++; body = { sales: [] }; }
        else if (endpoint === '/sales/replacements') {
          if (failReplacements) { status = 403; body = { message: 'Source temporarily unavailable' }; }
          else body = { replacements: [], total: 0, page: 1, limit: 100 };
        } else if (endpoint === '/cash/balance') body = { balance: { openingBalance: 1000 } };
        else if (endpoint === '/cash/adjustments') body = { adjustments: [] };
        else if (endpoint === '/cash/summary') body = { currentPosition: { currentCashBalance: 1000 }, periodSummary: { cashSales: 0, adjustmentsIn: 0, adjustmentsOut: 0, netCashMovement: 0 } };
        else if (endpoint === '/settings') body = { settings: { company: { businessName: 'QA Store' }, branding: {} } };
        else if (endpoint === '/notifications') body = { notifications: [], counts: { all: 0, unread: 0 }, unreadCount: 0 };
        else if (endpoint.includes('health')) body = { database: 'connected', status: 'ok' };
        await route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,x-csrf-token' }, body: JSON.stringify(body) });
      });
      await page.goto(`${base}/owner/inventory/supply-procurement?purchaseOrder=${poId}`);
      await page.getByRole('heading', { name: 'Supplier Payments', exact: true }).waitFor();
      await page.getByLabel('Cash payment (PHP)').fill('10');
      await page.getByRole('button', { name: 'Record Cash Payment', exact: true }).click();
      await page.getByRole('button', { name: 'Record Payment', exact: true }).click();
      await page.getByRole('button', { name: 'Retry Payment Confirmation', exact: true }).waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Retry Payment Confirmation', exact: true }).click();
      await page.getByText(/Partially Paid \| Paid:/).waitFor();
      assert.equal(paymentKeys.length, 2);
      assert.equal(paymentKeys[0], paymentKeys[1]);
      await page.locator('.Toastify__toast').waitFor({ state: 'detached' });
      const paymentOverflow = await page.locator('.po-detail-modal').evaluate(el => el.scrollWidth > el.clientWidth + 1);
      assert.equal(paymentOverflow, false, 'payment modal must fit its width');
      await page.screenshot({ path: path.join(output, `payments-${viewport.width}.png`), fullPage: true });
      await page.goto(`${base}/owner/sales/sales-reports`);
      await page.getByText('Report is incomplete', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Performance & Trend', exact: true }).click();
      assert.equal(await page.getByText('This section is unavailable', { exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Replacements', exact: true }).click();
      await page.getByText('This section is unavailable', { exact: true }).waitFor();
      const priorReads = salesReads;
      failReplacements = false;
      await page.getByRole('button', { name: 'Retry unavailable sources', exact: true }).click();
      await page.getByText('Report is incomplete', { exact: true }).waitFor({ state: 'detached' });
      assert.equal(salesReads, priorReads, 'retry must not reload successful sales');
      await page.screenshot({ path: path.join(output, `reports-${viewport.width}.png`), fullPage: true });
      assert.deepEqual(errors, [], 'browser runtime errors');
      console.log(JSON.stringify({ viewport, paymentReplay: 'passed', partialReportRecovery: 'passed', runtimeErrors: errors }));
      await context.close();
    }
  } finally { await browser.close(); }
  console.log(`Screenshots: ${output}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
