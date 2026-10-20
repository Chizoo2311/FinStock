// Geometry regression across module styles; no live data or business writes.
const { chromium } = require(require('node:path').join(process.env.TEMP, 'finstock-qa-tools/node_modules/playwright'));
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = path.resolve(__dirname, '../src');
const fixtures = [
  ['um-modal-overlay', 'um-modal'], ['um-modal-overlay', 'um-modal-confirm'],
  ['um-modal-overlay', 'sa-modal'], ['pc-modal-overlay', 'pc-modal-wide'],
  ['user-mgmt-modal-overlay', 'user-mgmt-modal'],
  ['inventory-status-modal-overlay', 'inventory-status-modal-container is-vd-modal'],
  ['insight-modal-overlay', 'insight-modal'], ['sales-date-modal-overlay', 'sales-date-modal'],
  ['pc-modal-backdrop', 'pcm-modal'], ['pc-modal-backdrop', 'pc-simple-modal'],
  ['audit-modal-backdrop', 'audit-modal'], ['settings-details-backdrop', 'settings-details-modal'],
  ['rr-modal-overlay', 'rr-modal'], ['modal-overlay', 'modal-container'],
  ['pos-dialog-layer', 'pos-dialog'], ['pos-modal-overlay', 'pos-modal'],
  ['modal-overlay', 'transaction-modal'], ['modal-overlay-return', 'return-modal'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    // The app stylesheets in their original cascade order (they used to be read from one folder listing).
    const appSheets = ['AuditLog', 'CompactReports', 'AppLayout', 'ExportResponsive', 'InventoryLayout', 'InventoryReports', 'InventoryStatus', 'Notifications', 'OfflinePos', 'PaymentsCash', 'PointOfSale', 'ProductCatalog', 'ReplacementWorkspace', 'ItemReplacements', 'SalesReports', 'Settings', 'StockManagement', 'SupplyProcurement', 'Transactions', 'UserManagement'].map(name => `styles/pages/${name}.css`);
    const sheets = ['styles/global/index.css', 'styles/global/responsive-utilities.css', ...appSheets, 'components/IdleSessionGuard.css', 'styles/global/insight-modal-layout.css', 'styles/global/dialog-layout.css'];
    for (const file of sheets) await page.addStyleTag({ content: fs.readFileSync(path.join(source, file), 'utf8') });
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const [overlay, modal] of fixtures) {
        await page.evaluate(({ overlay, modal }) => {
          document.querySelector('#root').innerHTML = `<div class="${overlay}"><section class="${modal}"><div class="um-modal-header"><h3>Record details</h3><button>Close</button></div><div class="um-modal-body"><label>Reference<input style="width:100%;padding:16px;border:1px solid" value="Record reference"></label><p>${'LongReference'.repeat(30)}</p></div></section></div>`;
        }, { overlay, modal });
        // Seek animations to their midpoint to catch incompatible centering transforms.
        for (const progress of [0.5, 1]) {
          await page.evaluate(progress => document.getAnimations().forEach(a => { a.pause(); a.currentTime = a.effect.getTiming().duration * progress; }), progress);
          const bounds = await page.locator(`section`).evaluate(el => {
            const r = el.getBoundingClientRect();
            return { left: r.left, right: r.right, width: r.width, overflow: el.scrollWidth - el.clientWidth };
          });
          assert(bounds.left >= -1 && bounds.right <= width + 1, `${width}px ${modal} progress=${progress}: ${JSON.stringify(bounds)}`);
          assert(bounds.overflow <= 1, `${width}px ${modal} clips content: ${JSON.stringify(bounds)}`);
        }
      }
      await page.evaluate(() => { document.querySelector('#root').innerHTML = '<dialog class="idle-session-dialog">Session prompt</dialog>'; document.querySelector('dialog').showModal(); });
      const r = await page.locator('dialog').boundingBox();
      assert(r.x >= 0 && r.x + r.width <= width, 'Native session dialog fits');
      console.log(`${width}px: ${fixtures.length} modal families and native dialog fit, including animation midpoint and long content`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
