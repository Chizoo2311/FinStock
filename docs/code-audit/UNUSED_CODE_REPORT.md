# Unused code report

Method: an import graph built from the client entry (`client/src/main.jsx`) and the server entries (`server.js`, `app.js`, `api/index.js`, `index.js`), then every candidate checked by name across the whole repository (including dynamic imports, route files, tests, scripts, docs and deployment files) and its git history read. Nothing was removed on a static warning alone. Paths of removed files are given as they were before the folder reorganisation. Removed files were deleted with `git rm`, so each can be restored with `git checkout <commit before removal> -- <path>`.

## Removed

| ID | Severity | Path | What it was | Evidence it was unused | Status |
|---|---|---|---|---|---|
| U-01 | LOW | `client/src/components/InventoryInsightDialog.jsx`, `.css` | An earlier inventory insight window. | Not imported anywhere; both reports use `ProductInsightDialog.jsx`. | FIXED (removed) |
| U-02 | LOW | `client/src/components/InsightStockProjection.jsx`, `InsightSummary.jsx` | Parts of the old insight window. | No import. | FIXED |
| U-03 | LOW | `client/src/pages/owner/Sales/DailySalesDashboard.jsx` | An old sales dashboard. | No import or route. | FIXED |
| U-04 | LOW | `client/src/pages/owner/UserManagement/Staffaccounts.jsx`, `CSS/Staffaccounts.css` | Staff accounts page from July. | No import or route; `UserManagement.jsx` replaced it. | FIXED |
| U-05 | LOW | `client/src/utils/csvExport.js` | CSV export. | No import; exports use `utils/reportExport.js` (Excel). | FIXED |
| U-06 | LOW | `client/src/pages/owner/CSS/SalesTransactions.css` | Styles for a removed screen. | No import. | FIXED |
| U-07 | LOW | `client/src/utils/forecastSku.mjs`, `inventoryInsightView.mjs` and their two tests | Helpers for the old insight window. | Used only by U-01 and by their own tests. | FIXED |
| U-08 | LOW | `client/src/assets/landingpagepic.jpg` (352 KB), `Logo.jpg`, `react.svg` | Images. | No reference in code, CSS or HTML. | FIXED |
| U-09 | LOW | `client/src/App.css`, `client/tailwind.config.js`, dev packages `tailwindcss`, `autoprefixer`, `postcss` | Tailwind setup. | No PostCSS or Vite plugin ran Tailwind; the file's only line, `@tailwind utilities;`, was shipped to browsers as is. | FIXED |
| U-10 | LOW | `server/controllers/salesController.js`: `requestSaleReturn`, `assessSaleReturn`, `approveSaleReturn`, `rejectSaleReturn`, `cancelSaleReturn`, `processSaleReturn`, and helpers `buildReplacementLineItems`, `applyReturnStock`, `applyIssuedReplacementStock`, `normalizeIssuedReplacementItems`, `getReplacementItemsValue`, `rememberOriginalSaleValue`, `adjustSaleValue`, `appendReplacementAuditEntry`, `isPrivilegedReplacementActor`, two unused constants, six unused imports | The old sale-return workflow. | The return routes already call `replacementController.retired`; no route or test reached these functions. File went from 1,791 to 1,109 lines. | FIXED |
| U-11 | LOW | `server/models/DataSnapshot.js` | A model from the first commit. | Never required. Removing the model file does not touch any data. | FIXED |
| U-12 | LOW | `server/test/testConfirmation.js`, `testNoConfirmation.js`, `testLoginAttempts.js` | Manual scripts. | They call `/api/users/delete-request` and `/delete-confirm`, which no longer exist, and port 3000, which the server does not use. Not run by Jest. | FIXED |
| U-13 | LOW | `view-style-update.cjs`, `report-permissions-edit.cjs`, `.badge-layout-check.cjs` (repository root) | One-off editing and checking scripts. | Not referenced by any script or deployment file. | FIXED |
| U-14 | LOW | `server/routes/insights.js`: `buildSalesConfidence`, `metricInstructions`; `server/controllers/authController.js`: `validate`; `server/routes/sales.js`: `saleReturnSchema`, `validateInternalServiceToken` import; `server/routes/inventoryReports.js`: `validateBody` import | Unused functions, an unused prompt fragment (never placed in the Gemini prompt, so the prompt and its saved-answer key are unchanged), an unused schema and imports. | Found by the new server ESLint. | FIXED |
| U-15 | LOW | `client/src/services/api.js`: `userAPI.delete`, `productAPI.getById`, `stockAPI.getById`, `supplierAPI.getById`, `salesAPI.getPurchaseOrderTransactions`, `getForecast`, `generateForecast`, `emailReceipt`, `cashAPI.updateBalance`, `getLinkableTransactions`, `inventoryReportAPI.getForecast`, `generateForecast` | API wrapper methods. | Never called. The four forecast methods pointed at `/sales/forecast` and `/inventory-reports/forecast`, which the server no longer has. Server routes were kept (aliases, read-only, or the email-receipt feature without a button). | FIXED |
| U-16 | LOW | `client/src/components/ReportHeaderActions.jsx`, `client/public/vite.svg`, commented-out import in `StockManagement.jsx`, commented-out routes in `App.jsx` | Unused component (its CSS is used), Vite template icon, dead comments. | No references. | FIXED |
| U-17 | LOW | 65 unused imports in 11 screens (icons, Recharts parts, components) and `WEEK_SHORT`, `ChartCard` (Dashboard), `InventoryInsightTooltip` (Inventory Reports), `STOCK_HISTORY_PAGE_SIZE` (Stock Management) | Leftovers. | Babel scope analysis, then lint. The client lint skipped every capitalised name, so these were never reported; `react/jsx-uses-vars` now lets lint see JSX use and the skip was removed. | FIXED |

## Kept on purpose

| ID | Path | Why it stays | Status |
|---|---|---|---|
| U-20 | `Dockerfile`, `render.yaml`, `.dockerignore` | Deployment files for the planned Render move. | VERIFIED (keep) |
| U-21 | `api/index.js` (repository root) | A serverless entry inside the client Vercel project. It would only answer `/api` or `/api/index` (other `/api/*` paths are rewritten to the API project) and its server dependencies are not installed there. Removing it is a deployment change. | NEEDS MANUAL VERIFICATION (check the client project's Functions tab on Vercel; if nothing is listed or it is never called, remove it) |
| U-22 | `server/index.js` | Local start entry (`node index.js`). | VERIFIED |
| U-23 | `docs/guides/client/*.md` | Design guides; documentation, not code. | VERIFIED |
| U-24 | `server/scripts/*` | Operational scripts (registration invite, reorder levels, restore backup, migrations, replica set setup). | VERIFIED |

## Still unused, not removed yet

| ID | Severity | Path | Notes | Status |
|---|---|---|---|---|
| U-30 | LOW | `shared/salesReportData.mjs` | Not imported anywhere, and its imports point to `../../client/...`, outside the repository, so it cannot load. Sales Reports builds its report inside `SalesReports.jsx`. Remove, or fix and use it if the report moves to the server (REFACTORING_PLAN.md step 1). | OPEN (decide together with step 1) |
| U-31 | LOW | CSS: about 1,594 of 5,022 class names (32%) in the stylesheets are never mentioned in any script or HTML file. The largest are `InventoryReports.css` (247), `SalesReports.css` (176), `AppLayout.css` (169), `SupplyProcurement.css` (169), `CompactReports.css` (130), `responsive-utilities.css` (80 of 89). | This is an estimate: class names built at run time can be missed. Removing CSS changed screens during this audit (see FRONTEND_OPTIMIZATION.md), so it needs screenshot comparison per screen. | OPEN |
| U-32 | INFORMATIONAL | Legacy MongoDB collections in the development database without a model: `stocks`, `staff`, `payments`, `purchase_orders`, `transactions_empty_backup_*`, `forecastdatasets`, `forecastdatasetbackups`, `salesforecasts`, `inventoryforecasts`, `returns_refunds`, `deletedpurchaseorders`, `smartcontractpermissions`, `auditlogverifies`, `batches`, `inventory_status`, `adjustments`. (`transactions` is the combined view; `insightaianswers` is used by Gemini saved answers.) | Data, not code. Check which exist on Atlas. Never dropped without the owner's approval and a backup. | NEEDS MANUAL VERIFICATION |
