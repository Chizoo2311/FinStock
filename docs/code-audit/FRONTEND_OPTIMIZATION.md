# Frontend optimization

## Bundle (production build)

| File | Raw | Gzip | Notes |
|---|---|---|---|
| Main script `index-*.js` | 1,788 KB | 494 KB | Every screen in one file. |
| Stylesheet `index-*.css` | 1,271 KB | 198 KB | Every screen's CSS in one file: about 12,000 rules, 3,749 `!important`, 436 media queries, 156 exactly repeated rules. |
| `exceljs.min-*.js` | 915 KB | 264 KB | Loaded only when someone exports. VERIFIED. |
| Images on landing and login | was 904 KB + 760 KB + 200 KB | | See F-03. |

The service worker (`client/offlineWorkerPlugin.js`) precaches every built file at install so the POS works offline. So splitting the script would speed up the first screen, but every file is still downloaded once.

## Findings

| ID | Severity | Where | Description | Why it matters | Recommendation | Risk | Tests | Status |
|---|---|---|---|---|---|---|---|---|
| F-01 | MEDIUM | `client/src/App.jsx`, `vite.config.js` | No screen is loaded on demand. | Slower first screen on phones. | Tried: `React.lazy` for each screen cut the main script to 383 KB. **Reverted**: with per-screen stylesheets the CSS order changed and 10 of 17 screens differed in a screenshot comparison (not counting the dashboard, which differs between identical runs) (for example the Sales Insights header stacked and the content widened). With one stylesheet the rules were the same but in a different order (page CSS after global CSS) and three screens still differed: Inventory Reports panel shadow and footer text size, the Stock Management search box size, and the Product Catalog low-stock badge colour. Redo only after F-02, with a screenshot comparison of every screen. | Medium (visual). | Screenshot comparison, all screens, desktop and phone. | REVERTED |
| F-02 | MEDIUM | `client/src/pages/owner/CSS/*`, `client/src/*.css` | Screens depend on the order in which shared and page stylesheets load (equal-strength rules in different files win by order), about 32% of class names are never used, and `!important` is used 3,749 times. | Any change to how CSS loads changes the look; unused rules cost download and make changes risky. | Give each screen's rules a screen-specific parent class, remove unused rules one stylesheet at a time, and check each step with a screenshot comparison. | Medium. | Screenshot comparison per screen. | OPEN |
| F-03 | MEDIUM | `client/src/assets/david-storefront.jpg`, `david-home-logo.png` | The storefront photo was a 3024×4032 phone photo (904 KB) and the logo 1013×1009 (760 KB), shown small on the landing and login pages. | First impression on phones; also precached by the service worker. | Resized to 1200×1600 (341 KB) and 512×510 (288 KB). Checked visually; landing and login screenshots identical in layout. `david.svg` (200 KB, embeds a raster image) left as is. | Low. | Visual check. | FIXED |
| F-04 | HIGH | `client/src/pages/owner/Sales/SalesReport.jsx` line 180 | Sales Reports reads every sale ever recorded (`salesAPI.getAll()` with no period), and opens on "All Time". | Measured 36 MB for 30,000 sales; slow on phones and above Vercel's 4.5 MB response limit at about 3,700 sales. | See BACKEND_OPTIMIZATION.md B-01 and REFACTORING_PLAN.md step 1. | Medium (report figures must stay identical). | Report figures compared before and after for every period. | Mostly FIXED: Sales Reports now opens on Last 30 days and reads only the chosen period and the one before it (36 MB → 2.0 MB, 1.9 s → 0.2 s at 30,000 sales; every period's figures identical before and after). OPEN: "All Time", "Last Year" and long custom ranges still read every sale in their range. While a new period loads, insights stay and the summary shows a loader; old figures are never shown under the new period. |
| F-05 | MEDIUM | `client/src/pages/owner/Inventory/StockManagement.jsx` line 123 | Stock Management reads the whole movement history and pages it in the browser. | 19 MB for 60,000 movements. | Server paging with the existing filters. | Medium. | Paging, filters, export of all rows. | OPEN |
| F-06 | MEDIUM | `client/src/pages/owner/Dashboard.jsx` | The dashboard asked for `limit: 100` stock movements, but the server dropped that parameter and returned the whole history; only today's count is shown. | 19 MB per dashboard visit at 60,000 movements. | Now asks for movements dated from yesterday on, the same count (movement `date` is what the count uses). Measured 62 ms and under 0.1 MB. | Low. | Dashboard count compared; lint and build. | FIXED |
| F-07 | MEDIUM | `Supply&Procurement.jsx` (4,126 lines, 63 `useState`), `ProductCatalog.jsx` (3,096), `UserManagement.jsx` (2,093), `StockManagement.jsx` (1,685), `SalesReport.jsx` (1,668) | Very large screen components. | Hard to test and to change safely. | Split gradually (one dialog or panel at a time), only with tests and screenshot checks. Not started. | Medium. | Per extracted part. | OPEN |
| F-08 | LOW | 11 places with `eslint-disable-next-line react-hooks/exhaustive-deps` | Effects that deliberately skip some dependencies. | Can hide stale data. | Review each when the file is next changed; most run once on purpose. | Low. | — | OPEN |
| F-09 | LOW | `client/src/pages/owner/Sales/ReplacementWorkspace.jsx` line 646 and a few similar rows | Clickable table rows without a keyboard role or handler. (The other 50 clickable `div`s are modal containers that only stop clicks from closing the modal.) | Keyboard and screen reader users cannot select them. | Add a button inside the row or `role="button"`, `tabIndex`, Enter/Space handling. | Low. | Keyboard check. | OPEN |
| F-10 | LOW | Modals across screens | Focus is not checked to stay inside open modals. | Accessibility. | Check with keyboard; use the native `<dialog>` as `IdleSessionGuard.jsx` does. | Low. | Manual keyboard test. | NEEDS MANUAL VERIFICATION |
| F-12 | LOW | `client/eslint.config.js` | `no-unused-vars` skipped every capitalised name (needed because core ESLint cannot see JSX use), so 65 unused imports and 4 unused definitions went unreported. | Dead code. | `react/jsx-uses-vars` enabled and the skip removed; all findings fixed. | Low. | Lint. | FIXED |
| F-13 | LOW | Supplier row action button in `Supply&Procurement.jsx` | No accessible name. | Screen readers announce an unnamed button. | `aria-label="Actions for <company>"`. | Low. | — | FIXED |
| F-11 | INFORMATIONAL | 45 direct `localStorage` uses | Used for per-device preferences, receipt print area, idle timer, cached receipt header. | Fine for preferences; every read is already guarded in the main paths. | None. | — | — | VERIFIED |

## Verified in place

- Images all have `alt` text. Error boundary (`AppErrorBoundary.jsx`) wraps the app. Shared loading, empty and error states exist (`components/SystemState.jsx`).
- Re-renders and memory were not profiled in this audit (no React Profiler run). Effects that add listeners or intervals were counted: 77 adds, 76 removals; the one-sided case was not traced. NOT TESTED.
