// Mocked HTTP UI checks; backend transaction behavior is covered separately.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const path = require('node:path');
const base = process.env.FINSTOCK_TEST_URL || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const user = { id: '507f1f77bcf86cd799439011', _id: '507f1f77bcf86cd799439011', role: 'employee', accountType: 'staff', fullName: 'QA Staff', email: 'qa@example.com', permissions: { settingsAccountsSecurity: true } };
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      let failVerify = true, failList = false, failRemove = true;
      let devices = [{ id: '507f1f77bcf86cd799439012', label: 'Chrome on Windows', current: true, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() }];
      const verificationRequests = [];
      await page.route(/\/api\//, async (route) => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let status = 200, body = {};
        if (endpoint === '/csrf-token') body = { csrfToken: 'qa-csrf' };
        else if (endpoint === '/auth/login') body = { requiresMfa: true, email: 'qa@example.com', expiresAt: new Date(Date.now() + 300000).toISOString() };
        else if (endpoint === '/auth/verify-login-otp') {
          verificationRequests.push(route.request().postDataJSON());
          await new Promise((resolve) => setTimeout(resolve, 350));
          status = failVerify ? 503 : 200;
          body = failVerify ? { message: 'Verification could not be confirmed. Retry with the same code and device choice.' } : { user, trustedUntil: devices[0].expiresAt };
        } else if (endpoint === '/auth/sessions') body = { sessions: [] };
        else if (endpoint === '/auth/profile') body = { user };
        else if (endpoint === '/auth/trusted-devices') {
          status = failList ? 503 : 200;
          body = failList ? { message: 'Trusted devices could not be loaded. Retry.' } : { devices };
        } else if (endpoint.startsWith('/auth/trusted-devices/')) {
          status = failRemove ? 503 : 200;
          body = failRemove ? { message: 'Device removal could not be confirmed. Refresh and retry.' } : { id: devices[0].id };
          if (!failRemove) devices = [];
        } else if (endpoint === '/notifications') body = { notifications: [], unreadCount: 0, counts: {} };
        await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.goto(`${base}/login`);
      await page.getByLabel('Email Address', { exact: true }).fill('qa@example.com');
      await page.getByLabel('Password', { exact: true }).fill('Qa!Password123');
      await page.locator('.login-policy-checkmark').click();
      await page.getByRole('button', { name: 'Log In', exact: true }).click();
      const trust = page.getByRole('checkbox', { name: 'Trust this device for 30 days' });
      await trust.waitFor();
      assert.equal(await trust.isChecked(), false);
      await trust.check();
      const codeInputs = page.locator('.login-otp-panel input:not([type="checkbox"])');
      for (let index = 0; index < 6; index++) await codeInputs.nth(index).fill(String(index + 1));
      await page.getByRole('button', { name: 'Log In', exact: true }).click();
      await page.getByRole('button', { name: 'Verifying...', exact: true }).waitFor();
      assert.equal(await trust.isDisabled(), true);
      await page.locator('.login-otp-message.is-error').waitFor();
      assert.equal(await trust.isChecked(), true);
      assert.equal(await codeInputs.first().inputValue(), '1');
      assert.equal(verificationRequests.length, 1);
      assert.equal(verificationRequests[0].trustDevice, true);
      await page.screenshot({ path: path.join(process.env.TEMP, `finstock-trust-login-${width}.png`), fullPage: true });
      failVerify = false;
      await page.getByRole('button', { name: 'Log In', exact: true }).click();
      await page.waitForURL(/\/owner\//);
      assert.equal(verificationRequests[1].requestKey, verificationRequests[0].requestKey);
      await page.goto(`${base}/owner/settings?tab=account`);
      await page.getByText('Chrome on Windows (this browser)', { exact: true }).waitFor();
      const panel = page.locator('.trusted-devices');
      failList = true;
      await panel.getByRole('button', { name: 'Refresh devices', exact: true }).click();
      await panel.locator('.system-state--error').waitFor();
      assert.equal(await panel.getByText('Chrome on Windows (this browser)', { exact: true }).isVisible(), true);
      failList = false;
      await panel.getByRole('button', { name: 'Refresh and retry', exact: true }).click();
      await panel.locator('.system-state--error').waitFor({ state: 'hidden' });
      await panel.getByRole('button', { name: 'Remove trust', exact: true }).click();
      await panel.locator('.system-state--error').waitFor();
      assert.equal(await panel.locator('li').count(), 1);
      await page.screenshot({ path: path.join(process.env.TEMP, `finstock-trust-settings-${width}.png`), fullPage: true });
      const bounds = await panel.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
      failRemove = false;
      await panel.getByRole('button', { name: 'Remove trust', exact: true }).click();
      await panel.getByText('No trusted devices', { exact: true }).waitFor();
      assert.equal(await panel.locator('li').count(), 0);
      assert.equal(await panel.locator('.system-state--success').isVisible(), true);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`Trusted-device verification/retry/list/removal passed at ${width}px`);
    }
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
