const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const user = { _id: '507f1f77bcf86cd799439012', ownerId: '507f1f77bcf86cd799439011', role: 'employee', permissions: { inventoryStatus: true }, fullName: 'Inventory Staff' };
      await page.addInitScript((value) => localStorage.setItem('user', JSON.stringify(value)), user);
      let fail = false;
      let salesReads = 0;
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(/\/api\//, async (route) => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let status = 200;
        let body = {};
        if (endpoint === '/auth/profile') body = { user };
        else if (endpoint === '/products') body = { products: [{ _id: 'p1', name: 'Staff Inventory Product', sku: 'STAFF-1', stock: 10, reorderLevel: 2, price: 10 }] };
        else if (endpoint === '/sales/inventory-replacement-history') {
          status = fail ? 400 : 200;
          body = fail ? { message: 'History refresh unavailable. Retry.' } : { sales: [] };
        } else if (endpoint === '/sales') { salesReads++; status = 403; }
        else if (endpoint === '/notifications') body = { notifications: [], counts: {}, unreadCount: 0 };
        else if (endpoint === '/settings') { status = 403; body = { message: 'Access denied' }; }
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto('http://127.0.0.1:5173/owner/inventory/inventory-status');
      await page.getByText('Staff Inventory Product', { exact: true }).first().waitFor();
      assert.equal(salesReads, 0);
      assert.equal(await page.locator('.Toastify__toast--error').count(), 0);
      fail = true;
      await page.evaluate(async () => {
        const { queryClient } = await import('/src/services/queryCache.js');
        await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'inventory-replacement-history' });
      });
      const toast = page.locator('.Toastify__toast--error');
      await toast.waitFor();
      assert.equal(await toast.count(), 1);
      assert.equal(await page.locator('.inventory-status-container .system-state--error').count(), 0);
      assert(await page.getByText('Staff Inventory Product', { exact: true }).first().isVisible());
      await page.waitForTimeout(700);
      const bounds = await toast.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'toast fits the viewport');
      await page.screenshot({ path: path.join(process.env.TEMP, `inventory-toast-${width}.png`) });
      fail = false;
      await toast.getByRole('button', { name: 'Retry', exact: true }).click();
      await toast.waitFor({ state: 'detached' });
      assert.deepEqual(errors, []);
      console.log(`${width}px: inventory-only access, toast error, preserved stock and retry passed`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
