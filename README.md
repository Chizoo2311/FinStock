# FinStock

Inventory, point of sale, payments and reporting system for David Home Finishing Center.

## Folders

```
client/                 React app (Vite)
  src/
    pages/
      public/           landing and features pages
      auth/             login, forgot password, invite registration
      app/              the system after sign-in
        dashboard/
        inventory/      InventoryLayout, ProductCatalog, StockManagement, InventoryStatus,
                        SupplyProcurement, InventoryReports, InventorySummary, SupplierPayments
        sales/          SalesLayout, PointOfSale, Transactions, ItemReplacements,
                        ReplacementWorkspace, PaymentsCash, SalesReports, AuditLog
        users/          UserManagement
        settings/       Settings, SettingsHub
        notifications/
    components/         shared UI parts (each with its own CSS next to it)
    hooks/  services/  utils/
    styles/
      global/           app-wide styles, loaded once in main.jsx
      pages/            one stylesheet per screen
  tests/                unit tests (node --test) and browser checks
server/                 Express API
  routes/  controllers/  models/  middleware/  utils/  config/
  scripts/              backups restore, migrations, invites, reorder levels
  __tests__/            Jest tests (__tests__/demo holds sample tables, skipped)
shared/                 files used by both client and server
docs/                   QA matrix, audit reports, guides
```

The order of stylesheet imports matters: screens rely on page styles loading in the current order. Move or merge CSS only with a screenshot comparison of every screen.

## Commands

```
cd client && npm install --include=dev
npm run dev              # local app on http://localhost:5173
npm run lint && npm run build
node --test tests/*.test.mjs        # except offlinePos, which needs: npm run test:offline

cd server && npm install --include=dev
npm run dev              # API on http://localhost:5000
npm run lint
npm test                 # set RUN_FUNCTIONAL_DB_TESTS=1 (and the other RUN_* flags) for database suites
```

Project rules for every change are in `AGENTS.md`; the detailed state standard is in `docs/FINSTOCK_STATE_STANDARD.md`.
