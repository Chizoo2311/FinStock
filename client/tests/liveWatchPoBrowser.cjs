const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 950 } });
      const user = { id: '507f1f77bcf86cd799439011', role: 'admin', fullName: 'QA Owner' };
      const supplier = { _id: '507f1f77bcf86cd799439013', company: 'QA Supplier', status: 'Active', categories: ['Tiles'] };
      const product = { _id: '507f1f77bcf86cd799439012', name: 'Watch Tile', sku: 'WATCH-01', stock: 0, reorderLevel: 10, category: 'Tiles', cost: 20, price: 30, suppliers: [{ supplierId: supplier._id, name: supplier.company, cost: 25 }] };
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      let attempts = 0, firstKey;
      await page.addInitScript((value) => localStorage.setItem('user', JSON.stringify(value)), user);
      await page.route(/\/api\//, async (route) => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let body = {}, status = 200;
        if (endpoint === '/auth/profile') body = { user };
        else if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/products') body = { products: [product] };
        else if (endpoint === '/products/categories') body = { categories: [] };
        else if (endpoint === '/suppliers') body = { suppliers: [supplier] };
        else if (endpoint === '/sales/inventory-replacement-history') body = { sales: [] };
        else if (endpoint === '/procurement/purchase-orders' && route.request().method() === 'POST') {
          const payload = route.request().postDataJSON();
          attempts++;
          assert.equal(payload.supplierId, supplier._id);
          assert.equal(payload.itemDetails[0].productId, product._id);
          assert.equal(payload.itemDetails[0].quantity, 12);
          assert.equal(payload.itemDetails[0].unitCost, 27);
          if (attempts === 1) { firstKey = payload.clientRequestId; status = 503; body = { message: 'Purchase order could not be confirmed. Retry with the same details.' }; }
          else { assert.equal(payload.clientRequestId, firstKey); body = { purchaseOrder: { _id: '507f1f77bcf86cd799439015', poNumber: 'PO-LONG-REFERENCE-123456789', ...payload } }; }
        } else if (endpoint.includes('/purchase-orders')) body = { purchaseOrders: [] };
        else if (endpoint.includes('/receivings')) body = { receivings: [] };
        else if (endpoint === '/notifications') body = { notifications: [], unreadCount: 0, counts: {} };
        else if (endpoint === '/settings') body = { settings: { company: {}, branding: {} } };
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto('http://127.0.0.1:5173/owner/inventory/inventory-status');
      await page.getByRole('button', { name: 'Create PO', exact: true }).first().click();
      const form = page.getByRole('region', { name: 'Create Purchase Order' });
      await form.waitFor();
      assert(await form.getByText('QA Supplier', { exact: true }).first().isVisible());
      assert.equal(await form.getByLabel('Quantity for Watch Tile').inputValue(), '10');
      await form.getByLabel('Quantity for Watch Tile').fill('12');
      await page.getByRole('button', { name: 'Supplier Management', exact: true }).click();
      assert.equal(await form.isVisible(), false);
      await page.getByRole('button', { name: 'Purchase Orders', exact: true }).click();
      assert.equal(await form.getByLabel('Quantity for Watch Tile').inputValue(), '12');
      await form.getByRole('button', { name: /Next/ }).click();
      assert.equal(await form.getByLabel('Unit cost for Watch Tile').inputValue(), '25');
      await form.getByLabel('Unit cost for Watch Tile').fill('27');
      await form.getByLabel('Expected delivery date').fill('2027-01-01');
      const bounds = await form.boundingBox();
      assert(bounds.width <= width && bounds.x >= 0);
      assert.equal(await page.locator('.create-po-overlay').evaluate((el) => getComputedStyle(el).position), 'static');
      await page.screenshot({ path: path.join(process.env.TEMP, `live-watch-po-${width}.png`), fullPage: true });
      await form.getByRole('button', { name: 'Create Purchase Order', exact: true }).click();
      // Confirmation dialogs remain part of the existing consequential write flow.
      const failed = page.waitForResponse(response => response.url().includes('/procurement/purchase-orders') && response.status() === 503);
      await page.locator('.swal2-confirm').click();
      await failed;
      assert.equal(await form.getByLabel('Quantity for Watch Tile').inputValue(), '12');
      assert.equal(await form.getByLabel('Unit cost for Watch Tile').inputValue(), '27');
      await form.getByRole('button', { name: 'Create Purchase Order', exact: true }).click();
      await page.locator('.swal2-confirm').click();
      await page.getByText('Purchase order created successfully.', { exact: true }).waitFor();
      assert.equal(attempts, 2);
      assert(firstKey);
      assert.deepEqual(errors, []);
      console.log(`Live Watch prefill, editable draft, navigation and recovery passed at ${width}px`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
