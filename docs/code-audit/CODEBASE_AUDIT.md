# FinStock codebase audit

Date: 2026-10-20. Repository: FinStock (David Home Finishing Center). Scope: everything under `client/`, `server/`, `shared/` and the repository root, excluding `node_modules`, build output and the local MongoDB data folder.

Status words used in every file of this folder:

- **FIXED**: changed, with tests run after the change.
- **VERIFIED**: checked and found correct; nothing to change.
- **OPEN**: confirmed, not changed yet; needs a decision or a later step.
- **REVERTED**: tried, then undone because it changed behaviour or appearance.
- **NEEDS MANUAL VERIFICATION**: cannot be confirmed from this machine (live Atlas, Vercel dashboard, real devices).

## What the project actually is

The audit brief described React + TypeScript and a backend planned for Render. The repository shows:

| Area | Actual |
|---|---|
| Language | JavaScript (JSX and ES modules). 350 source files, **no TypeScript**. Type-related checks (any, assertions, return types) do not apply. |
| Client | React 19, Vite 7, React Router 7, TanStack Query 5, Recharts 3, ExcelJS (loaded only when exporting), SweetAlert2, React Toastify, Lucide icons. |
| Server | Node.js, Express 4, Mongoose 7 (MongoDB driver 5.9), zod and express-validator, helmet, express-rate-limit, JWT in an httpOnly cookie with CSRF double submit, winston (2 files), Redis (optional cache), Cloudflare R2 through the AWS S3 SDK (backups), Gemini through `@google/generative-ai`. |
| Database | MongoDB Atlas (replica set, transactions used for every multi-record business write). |
| Hosting | Client: Vercel project with `vercel.json` at the root, rewriting `/api/*` to the API project. API: a separate Vercel project (`server/vercel.json`, `server/api/index.js`, 150 s functions, daily backup cron). `Dockerfile` and `render.yaml` exist for the planned Render move and are not used today. |
| Offline | Service worker built by `client/offlineWorkerPlugin.js` precaches every built asset; offline POS queue in IndexedDB with a signed 24-hour price catalog. |

## Module map

- **Client entry**: `client/src/main.jsx` → `App.jsx` (routes, permission guard, idle session guard, offline sync, global status).
- **Client screens**: `pages/app/dashboard/Dashboard.jsx`; `pages/app/inventory/*` (Product Catalog, Stock Management, Inventory Status, Supply & Procurement, Inventory Reports); `pages/app/sales/*` (POS, Transactions, Item Replacements, Payments & Cash, Sales Reports); `UserManagement.jsx`; `Settings.jsx` + `SettingsHub.jsx`; `Notifications.jsx`; landing, features, login, forgot password, invite registration (`DoctorX.jsx`).
- **Client shared code**: `services/api.js` (axios, CSRF, retry, session expiry), `services/offlinePos.js`, `services/queryCache.js`, `hooks/` (cached queries, async actions, insight snapshot, receipt header), `components/SystemState.jsx`, `utils/` (pricing, reports, export, permissions, idle session, receipt printing).
- **Server entry**: `server/server.js` (app, security middleware, database connection) used by `server/app.js` and `server/api/index.js` on Vercel and by `server/index.js` locally.
- **Server layers**: `routes/` (16 routers, all with authentication and permission middleware) → `controllers/` (20) → `models/` (29 after cleanup) with business helpers in `utils/` (pricing, cash accounting, demand history, seasonality, product quality, backups, notifications, audit log).
- **Shared**: `shared/reportPermissions.json` (used by both sides). `shared/salesReportData.mjs` is not imported anywhere and its imports point outside the repository (see UNUSED_CODE_REPORT.md).

No circular imports were found in the client or server import graphs.

## Health summary

| Measure | Result |
|---|---|
| ESLint, client | 0 problems (now also covering 15 `.mjs` files that were previously not linted) |
| ESLint, server | 0 problems (added in this audit; 16 findings fixed, see BACKEND_OPTIMIZATION.md) |
| npm audit (production and dev, both sides) | 0 vulnerabilities |
| Exact duplicate code (jscpd, 70+ tokens) | 3.7% of lines; mostly the module layout shell |
| Async route handlers without error handling | 0 of 117 |
| Write routes without input validation | 0 that accept a body (the unvalidated ones take no body) |
| Server tests | 530 passed, 10 skipped (performance suites), with all database integration suites on |
| Client tests | 60 unit, 28 offline POS |
| Business audit (Step C, real API, isolated database) | 58 pass, 0 fail, 2 notes |

## Production readiness blockers found by this audit

1. **Sales Reports downloaded the entire sales history on every visit** (HIGH, mostly FIXED). Measured 36 MB for 30,000 sales; Vercel limits a function response to 4.5 MB, about 3,700 sales. It now opens on Last 30 days and reads one period (2.0 MB). "All Time" and "Last Year" still read everything in their range; see REFACTORING_PLAN.md step 1.
2. **Two index migrations must be run on Atlas** after a backup: SKU per business and cash adjustment request id (scripts ready, check-only by default).

Everything else found is MEDIUM or lower. See FINAL_CODE_QUALITY_REPORT.md.
