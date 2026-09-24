// Mocked HTTP responses exercise the product wizard without creating business records.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const ownerId = '507f1f77bcf86cd799439011';
const supplierId = '507f1f77bcf86cd799439013';
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      await page.addInitScript((id) => localStorage.setItem('user', JSON.stringify({ id, _id: id, role: 'admin', fullName: 'QA Owner' })), ownerId);
      let supplierRequests = 0;
      let productRequests = 0;
      let productPayload;
      let createdSupplier;
      await page.route(/\/api\//, async (route) => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let body = {};
        let status = 200;
        if (endpoint === '/auth/profile') body = { user: { _id: ownerId, role: 'admin', fullName: 'QA Owner' } };
        else if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/products/categories') body = { categories: [
          { _id: '507f1f77bcf86cd799439031', name: 'Paint Supplies', type: 'Default' },
          { _id: '507f1f77bcf86cd799439032', name: 'Tiles', type: 'Tile' }
        ] };
        else if (endpoint === '/products') {
          if (route.request().method() === 'POST') {
            productRequests++;
            productPayload = route.request().postDataJSON();
            if (productRequests === 1) {
              status = 400;
              body = { message: 'Validation error', errors: { fieldErrors: { productImages: ['Product image must be 5MB or less.'] } } };
            } else { status = 201; body = { product: { ...productPayload, _id: '507f1f77bcf86cd799439014' } }; }
          } else body = { products: [] };
        }
        else if (endpoint === '/suppliers') {
          if (route.request().method() === 'POST') {
            supplierRequests++;
            if (supplierRequests === 1) { status = 400; body = { message: 'Please check supplier details.' }; }
            else { createdSupplier = { ...route.request().postDataJSON(), _id: supplierId }; body = { supplier: createdSupplier }; status = 201; }
          } else body = { suppliers: [
            ...(createdSupplier ? [createdSupplier] : []),
            { _id: '507f1f77bcf86cd799439021', company: 'Matching Supplier', status: 'Active', categories: [' tiles '] },
            { _id: '507f1f77bcf86cd799439022', company: 'Unrelated Supplier', status: 'Active', categories: ['Fixtures'] },
            { _id: '507f1f77bcf86cd799439023', company: 'Uncategorized Supplier', status: 'Active', categories: [] }
          ] };
        } else if (endpoint === '/settings') body = { settings: { company: {}, branding: {} } };
        else if (endpoint === '/notifications') body = { notifications: [], counts: { all: 0, unread: 0 }, unreadCount: 0 };
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto('http://127.0.0.1:5173/owner/inventory/product-catalog');
      await page.getByRole('button', { name: /Add Product|Add New Product/ }).first().click();
      const wizard = page.locator('.pc-modal-wide');
      await wizard.locator('.category-card').filter({ hasText: 'Tiles' }).first().click();
      await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.getByPlaceholder('Enter product name').fill('QA Product');
      await wizard.getByPlaceholder('e.g., TILE-CER-001').fill('QA-PRODUCT');
      await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.getByPlaceholder('0.00').nth(0).fill('10');
      await wizard.getByPlaceholder('0.00').nth(1).fill('20');
      await wizard.getByPlaceholder('0', { exact: true }).fill('5');
      await wizard.getByPlaceholder('10', { exact: true }).fill('2');
      await wizard.getByPlaceholder('50', { exact: true }).fill('10');
      await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.locator('.supplier-select-trigger').click();
      assert.equal(await wizard.locator('.supplier-option').count(), 1);
      assert.match(await wizard.locator('.supplier-option').innerText(), /Matching Supplier/);
      assert.equal(await wizard.locator('.supplier-dropdown .supplier-add-action').count(), 0);
      await wizard.locator('.supplier-select-trigger').click();
      await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.getByText('No suppliers assigned', { exact: true }).waitFor();
      await wizard.getByRole('button', { name: 'Previous', exact: true }).click();
      await wizard.getByRole('button', { name: 'Add supplier', exact: true }).click();
      const modal = page.getByRole('dialog', { name: 'Add New Supplier' });
      await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
      await wizard.getByRole('button', { name: 'Add supplier', exact: true }).click();
      await modal.getByPlaceholder('Enter company name').fill('QA Supply');
      await modal.getByPlaceholder('Enter contact name').fill('QA Person');
      await modal.getByPlaceholder('9XXXXXXXXX').fill('9171234567');
      await modal.getByPlaceholder('email@company.com').fill('qa@example.com');
      await modal.getByText('Fill in the details to register a new supplier').waitFor();
      assert.equal(await modal.locator('.sa-category-chip').filter({ hasText: /^Paint Supplies$/ }).count(), 1);
      assert.equal(await modal.locator('.sa-category-chip').filter({ hasText: /^Tiles$/ }).locator('input').isChecked(), true);
      await modal.getByRole('button', { name: 'Add Supplier', exact: true }).click();
      await modal.getByText('Please check supplier details.').waitFor();
      assert.equal(await modal.getByPlaceholder('Enter company name').inputValue(), 'QA Supply');
      const bounds = await modal.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width);
      assert(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2) < 2);
      await page.screenshot({ path: require('node:path').join(process.env.TEMP, `catalog-supplier-${viewport.width}.png`) });
      await modal.getByRole('button', { name: 'Add Supplier', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      await wizard.locator('.supplier-card').filter({ hasText: 'QA Supply' }).waitFor();
      assert.equal(supplierRequests, 2);
      assert(page.url().endsWith('/owner/inventory/product-catalog'));
      for (let step = 0; step < 3; step++) await wizard.getByRole('button', { name: 'Previous', exact: true }).click();
      await wizard.locator('.category-card').filter({ hasText: 'Doors' }).first().click();
      for (let step = 0; step < 3; step++) await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      assert.equal(await wizard.locator('.supplier-card').count(), 0);
      await wizard.locator('.supplier-select-trigger').click();
      await wizard.getByText('No suppliers for this category', { exact: true }).waitFor();
      assert.equal(await wizard.locator('.supplier-option').count(), 0);
      await wizard.locator('.supplier-select-trigger').click();
      for (let step = 0; step < 3; step++) await wizard.getByRole('button', { name: 'Previous', exact: true }).click();
      await wizard.locator('.category-card').filter({ hasText: 'Tiles' }).first().click();
      for (let step = 0; step < 3; step++) await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.locator('.supplier-select-trigger').click();
      await wizard.locator('.supplier-option').filter({ hasText: 'QA Supply' }).click();
      await wizard.locator('.supplier-select-trigger').click();
      await wizard.getByRole('button', { name: 'Previous', exact: true }).click();
      await wizard.getByRole('button', { name: 'Previous', exact: true }).click();
      assert.equal(await wizard.getByPlaceholder('Enter product name').inputValue(), 'QA Product');
      assert.equal(await wizard.getByPlaceholder('e.g., TILE-CER-001').inputValue(), 'QA-PRODUCT');
      for (let step = 0; step < 3; step++) await wizard.getByRole('button', { name: 'Next', exact: true }).click();
      await wizard.getByRole('button', { name: 'Add Product', exact: true }).click();
      await page.locator('.swal2-confirm').click();
      await wizard.getByText('Product image must be 5MB or less.').waitFor();
      assert.equal(productPayload.suppliers[0].supplierId, supplierId);
      assert.equal(productPayload.suppliers[0].cost, 10);
      assert.equal(productPayload.name, 'QA Product');
      await wizard.getByRole('button', { name: 'Add Product', exact: true }).click();
      await page.locator('.swal2-confirm').click();
      await wizard.waitFor({ state: 'hidden' });
      assert.equal(productRequests, 2);
      await page.goto('http://127.0.0.1:5173/owner/inventory/supply-procurement');
      await page.getByRole('button', { name: /Add Supplier/ }).first().click();
      const procurementModal = page.getByRole('dialog', { name: 'Add New Supplier' });
      assert.equal(await procurementModal.locator('.sa-category-chip').filter({ hasText: /^Paint Supplies$/ }).count(), 1);
      assert.equal(await procurementModal.locator('.sa-category-chip').filter({ hasText: /^Tiles$/ }).count(), 1);
      await procurementModal.getByPlaceholder('Enter company name').fill('QA Supply Two');
      await procurementModal.getByPlaceholder('Enter contact name').fill('QA Person');
      await procurementModal.getByPlaceholder('9XXXXXXXXX').fill('9181234567');
      await procurementModal.getByPlaceholder('email@company.com').fill('qa2@example.com');
      await procurementModal.locator('.sa-category-chip').filter({ hasText: /^Tiles$/ }).click();
      await procurementModal.locator('.sa-category-chip').filter({ hasText: /^Paint Supplies$/ }).click();
      await procurementModal.getByRole('button', { name: 'Add Supplier', exact: true }).click();
      const createdSupplierResponse = page.waitForResponse((response) => response.url().endsWith('/suppliers') && response.request().method() === 'POST');
      await page.locator('.swal2-confirm').click();
      const supplierResponse = await createdSupplierResponse;
      assert(supplierResponse.request().postDataJSON().categories.includes('Paint Supplies'));
      await procurementModal.waitFor({ state: 'hidden' });
      assert.equal(supplierRequests, 3);
      console.log(`${viewport.width}px: inline supplier creation, error/retry, cancellation and product draft retention passed`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
