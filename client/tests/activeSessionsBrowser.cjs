const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const user = { id: '507f1f77bcf86cd799439011', role: 'employee', accountType: 'staff', fullName: 'QA Staff', permissions: { settingsAccountsSecurity: true } };
      await page.addInitScript(user => localStorage.setItem('user', JSON.stringify(user)), user);
      let fail = false, removals = 0;
      let sessions = [{ id: '507f1f77bcf86cd799439012', label: 'Chrome on Windows', deviceDetails: 'Mozilla/5.0 Chrome/120 Windows', current: true, lastActiveAt: new Date().toISOString(), ipAddress: '127.0.0.1', location: 'Unknown' }, { id: '507f1f77bcf86cd799439013', label: 'Edge on Windows', current: false, lastActiveAt: new Date().toISOString() }];
      const errors = [];page.on('pageerror', e => errors.push(e.message));
      await page.route(/\/api\//, async route => {
        const endpoint = new URL(route.request().url()).pathname.replace(/^.*\/api/, '');
        let body = {}, status = 200;
        if (endpoint === '/auth/profile') body = { user };
        else if (endpoint === '/auth/sessions') { status = fail ? 503 : 200; body = fail ? { message: 'Cannot load sessions. Retry.' } : { sessions }; }
        else if (endpoint.startsWith('/auth/sessions/')) { removals++; const id = endpoint.split('/').pop(); sessions = sessions.filter(row => row.id !== id); body = { id, signedOutCurrent: id === 'all' }; }
        else if (endpoint === '/auth/trusted-devices') body = { devices: [] };
        else if (endpoint === '/csrf-token') body = { csrfToken: 'test' };
        else if (endpoint === '/notifications') body = { notifications: [], unreadCount: 0, counts: {} };
        await route.fulfill({ status, json: body });
      });
      await page.goto((process.env.FINSTOCK_TEST_URL || 'http://127.0.0.1:5173') + '/owner/settings?tab=account');
      const panel = page.locator('.active-sessions');
      await panel.getByText('Current session', { exact: true }).waitFor();
      assert.equal(await panel.locator('.active-session-card').count(), 2);
      fail = true; await panel.getByRole('button', { name: 'Refresh sessions', exact: true }).click();
      await panel.locator('.system-state--error').waitFor();assert.equal(await panel.locator('.active-session-card').count(), 2);
      fail = false; await panel.getByRole('button', { name: 'Refresh and retry', exact: true }).click();
      await panel.locator('.system-state--error').waitFor({ state: 'hidden' });
      await panel.getByRole('button', { name: 'Sign out', exact: true }).click();
      assert.equal(removals, 0);await panel.getByRole('button', { name: 'Confirm sign out', exact: true }).click();
      await panel.getByText('The selected session has been signed out.', { exact: true }).waitFor();
      assert.equal(removals, 1);assert.equal(await panel.locator('.active-session-card').count(), 1);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await panel.getByRole('button', { name: 'Sign out all sessions', exact: true }).click();
      await panel.getByRole('button', { name: 'Confirm sign out', exact: true }).click();
      await page.waitForURL('**/login');
      assert.deepEqual(errors, []);console.log('PASS active sessions UI', width);await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
