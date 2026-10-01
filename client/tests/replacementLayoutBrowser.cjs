const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      const user = { id: '507f1f77bcf86cd799439011', role: 'admin', fullName: 'QA Owner' };
      const sale = { _id: '507f1f77bcf86cd799439012', transactionNumber: 'TXN-QA-001', createdAt: new Date().toISOString(), status: 'Completed', total: 200, customerLabel: 'QA Customer', items: [], policy: { eligible: true } };
      await page.addInitScript(user => localStorage.setItem('user', JSON.stringify(user)), user);
      await page.route(/\/api\//, async route => {
        const endpoint = new URL(route.request().url()).pathname;
        let body = {};
        if (endpoint.endsWith('/auth/profile')) body = { user };
        else if (endpoint.endsWith('/csrf-token')) body = { csrfToken: 'test' };
        else if (endpoint.endsWith('/replacements/transactions')) {
          const query = new URL(route.request().url()).searchParams;
          const search = query.get('search') || '';
          const sales = Array.from({ length: 5 }, (_, i) => ({ ...sale, _id: `507f1f77bcf86cd79943901${i + 2}`, transactionNumber: `TXN-QA-00${i + 1}` }))
            .filter(row => row.transactionNumber.toLowerCase().includes(search.toLowerCase()));
          body = { sales, total: sales.length };
        }
        else if (endpoint.includes('/replacements/transactions/')) body = { sale, items: [{ originalLineIndex: 0, name: 'QA Tile', productName: 'QA Tile', sku: 'QA-TILE', price: 200, quantityPurchased: 1, quantityPreviouslyReplaced: 0, remainingReplaceableQuantity: 1 }] };
        else if (endpoint.endsWith('/replacements/products')) body = { products: [] };
        else if (endpoint.endsWith('/replacements')) body = { replacements: [], total: 0 };
        else if (endpoint.endsWith('/settings')) body = { settings: { company: {}, branding: {} } };
        else if (endpoint.endsWith('/notifications')) body = { notifications: [], counts: {}, unreadCount: 0 };
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto('http://127.0.0.1:5173/owner/sales/returns-refunds');
      await page.getByRole('button', { name: /New Replacement/ }).first().click();
      const modal = page.locator('.ir-workflow-modal');
      await modal.getByText('TXN-QA-001', { exact: true }).first().waitFor();
      const bounds = await modal.boundingBox();
      assert(bounds.width <= viewport.width && bounds.x >= 0);
      assert(bounds.y > 0, 'workflow stays below the module navigation');
      assert.equal(await modal.getAttribute('aria-modal'), null);
      await page.getByRole('button', { name: 'New request draft', exact: true }).waitFor();
      await page.screenshot({ path: path.join(process.env.TEMP, `replacement-embedded-${viewport.width}.png`), fullPage: true });
      const searchInput = modal.getByPlaceholder('Transaction ID or customer name...');
      for (const search of ['t', 'tx', '001', '00', '']) {
        const response = page.waitForResponse(response => {
          const url = new URL(response.url());
          return url.pathname.endsWith('/replacements/transactions') && (url.searchParams.get('search') || '') === search;
        });
        await searchInput.fill(search);
        const result = await response;
        assert.equal(new URL(result.url()).searchParams.get('page'), '1');
        const rows = modal.locator('.ir-data-table tbody tr');
        await page.waitForFunction(expected => document.querySelectorAll('.ir-data-table tbody tr input[type=radio]').length === expected, search === '001' ? 1 : 5);
        assert.equal(await rows.count(), search === '001' ? 1 : 5);
      }
      await modal.getByRole('button', { name: 'Next', exact: true }).click();
      await modal.locator('.ir-items-table').waitFor();
      assert.equal(await modal.getByText('2. Select Affected Items', { exact: true }).count(), 0);
      assert.equal(await modal.locator('.ir-next-hint, .ir-info-note, .ir-side-info').count(), 0);
      assert.equal(await modal.locator('.ir-workflow-state[role=alert]').count(), 0);
      await modal.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByText('Select at least one affected item', { exact: true }).waitFor();
      assert.equal(await modal.locator('.ir-workflow-state[role=alert]').count(), 0);
      await page.locator('.swal2-confirm').click();
      await modal.locator('.ir-items-table input[type=checkbox]').check();
      await modal.getByRole('button', { name: 'Next', exact: true }).click();
      await modal.getByText('Replacement Reason', { exact: false }).first().waitFor();
      await modal.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByText('Choose a replacement reason for QA Tile.', { exact: true }).waitFor();
      assert.equal(await modal.locator('.ir-workflow-state').count(), 0);
      await page.locator('.swal2-confirm').click();
      assert.equal(await modal.locator('.ir-info-note').count(), 0);
      await page.getByRole('button', { name: 'All Replacements', exact: true }).click();
      assert.equal(await modal.isVisible(), false);
      await page.getByRole('button', { name: 'New request draft', exact: true }).click();
      await modal.getByText('Replacement Reason', { exact: false }).first().waitFor();
      await modal.getByRole('button', { name: 'Close', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      console.log(`${viewport.width}px: embedded layout, transaction workspace, validation, draft tab preservation and close passed`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
