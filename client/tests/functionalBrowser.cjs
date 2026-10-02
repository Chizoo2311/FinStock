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
      const context = await browser.newContext({ viewport });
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
        if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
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
      await page.goto(`${base}/owner/inventory/supply-procurement?purchaseOrder=${poId}`);
      await page.getByRole('heading', { name: 'Purchase Order Payment', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Record Payment', exact: true }).click();
      await page.locator('.swal2-confirm').click();
      await page.getByRole('button', { name: 'Retry Payment Confirmation', exact: true }).waitFor();
      await page.reload();
      await page.getByRole('button', { name: 'Retry Payment Confirmation', exact: true }).click();
      await page.locator('.sv-detail-record-row').filter({ hasText: 'Payment Status' }).filter({ hasText: 'Paid' }).waitFor();
      assert.equal(paymentKeys.length, 2);
      assert.equal(paymentKeys[0], paymentKeys[1]);
      await page.locator('.Toastify__toast').waitFor({ state: 'detached' });
      const paymentOverflow = await page.locator('.po-detail-modal').evaluate(el => el.scrollWidth > el.clientWidth + 1);
      assert.equal(paymentOverflow, false, 'payment modal must fit its width');
      await page.screenshot({ path: path.join(output, `payments-${viewport.width}.png`), fullPage: true });
      assert.equal(paid, 100, 'full PO amount only');
      await page.goto(`${base}/owner/sales/transactions`);
      await page.getByText('Purchase Order', { exact: true }).first().waitFor();
      assert.equal(await page.getByText('Purchase Order', { exact: true }).count(), 2, 'PO and payment rows use the standardized Purchase Order label');
      assert.equal(await page.locator('tbody tr').count(), 2, 'PO and actual payment have distinct traceability rows');
      await page.screenshot({ path: path.join(output, `po-transactions-${viewport.width}.png`), fullPage: true });
      await page.locator('tbody tr').filter({ hasText: 'Purchase Order' }).filter({ hasText: 'Paid' }).nth(1).getByRole('button').click();
      await page.getByRole('heading', { name: 'Purchase Order Payment', exact: true }).waitFor();
      assert.ok(page.url().includes(`purchaseOrder=${poId}`), 'payment opens exact PO');
      await page.getByRole('button', { name: 'Receive Remaining Items', exact: true }).click();
      await page.getByText('Payment Status: Paid', { exact: true }).waitFor();
      assert.equal(await page.getByLabel(/Record Full Payment/).count(), 0);
      await page.screenshot({ path: path.join(output, `paid-receiving-${viewport.width}.png`), fullPage: true });
      paid = 0;
      await page.goto(`${base}/owner/inventory/supply-procurement?purchaseOrder=${poId}`);
      await page.getByRole('heading', { name: 'Purchase Order Payment', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Receive Remaining Items', exact: true }).click();
      assert.equal(await page.getByLabel(/Record Full Payment/).isChecked(), true);
      assert.equal(await page.getByLabel(/Record Full Payment/).isDisabled(), true);
      await page.screenshot({ path: path.join(output, `unpaid-receiving-${viewport.width}.png`), fullPage: true });
      await page.goto(`${base}/owner/inventory/supply-procurement`);
      await page.getByRole('button', { name: 'Purchase Orders', exact: true }).click();
      await page.getByRole('button', { name: /Create PO/ }).click();
      await page.getByRole('button', { name: /Select supplier/ }).click();
      await page.locator('.po-supplier-dropdown button').filter({ hasText: 'QA Supplier' }).click();
      await page.getByLabel('Select QA Product', { exact: true }).check();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      const arrangement = page.getByLabel('Payment Arrangement');
      await arrangement.selectOption('Pay Now');
      assert.equal(await arrangement.inputValue(), 'Pay Now');
      await arrangement.selectOption('Pay Upon Receiving');
      await page.screenshot({ path: path.join(output, `create-po-payment-${viewport.width}.png`), fullPage: true });
      paid = 100;
      await page.goto(`${base}/owner/sales/payments-cash`);
      await page.getByText('Purchase Order payment - QA Supplier', { exact: true }).waitFor();
      await page.screenshot({ path: path.join(output, `po-cash-ledger-${viewport.width}.png`), fullPage: true });
      await page.getByRole('button', { name: 'View source record', exact: true }).first().click();
      await page.getByRole('heading', { name: 'Purchase Order Payment', exact: true }).waitFor();
      assert.ok(page.url().includes(`purchaseOrder=${poId}`));
      archived = true;
      await page.reload();
      await page.getByRole('heading', { name: 'Purchase Order Payment', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Receive Remaining Items', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Record Payment', exact: true }).count(), 0);
      archived = false;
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
