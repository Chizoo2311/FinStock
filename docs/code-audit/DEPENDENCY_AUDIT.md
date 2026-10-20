# Dependency audit

Method: every package in `client/package.json` and `server/package.json` matched against `import`/`require` statements in source, tests, scripts and config; `npm audit` (production and full) on both sides; `npm outdated` on both sides. No major-version upgrade was made.

## Vulnerabilities

`npm audit` reports **0 vulnerabilities** on the client and the server, for production dependencies and for the full tree. (The client's ExcelJS sub-dependencies are pinned through `overrides` in `client/package.json`: minimatch 3.1.5, brace-expansion 1.1.21, uuid 11.1.1.)

## Changes made

| ID | Severity | Package | Change | Reason | Status |
|---|---|---|---|---|---|
| P-01 | LOW | client dev: `tailwindcss`, `autoprefixer`, `postcss` | Removed, with `tailwind.config.js` and `App.css`. | Never ran (no PostCSS or Vite plugin); Vite has its own PostCSS. | FIXED |
| P-02 | LOW | server: `axios` | Removed. | Only the deleted manual scripts in `server/test/` used it. | FIXED |
| P-03 | LOW | server: `mongodb` (used by three scripts, not declared) | Scripts now use `require('mongoose').mongo.MongoClient`, the driver mongoose already ships. | An undeclared package works only by accident of the install layout. | FIXED |
| P-05 | INFORMATIONAL | client dev: `eslint-plugin-react` | Added; only `react/jsx-uses-vars` is enabled. | Lets lint see components used in JSX, so unused imports are reported (UNUSED_CODE_REPORT.md U-17). | FIXED |
| P-04 | INFORMATIONAL | server dev: `eslint`, `@eslint/js`, `globals` | Added (same versions as the client), with `server/eslint.config.js` and `npm run lint`. | The server had no linter; it found dead code and a real bug (BACKEND_OPTIMIZATION.md B-03). | FIXED |

## Every remaining dependency is used

Client: react, react-dom, react-router-dom, @tanstack/react-query, axios (`services/api.js`), recharts, exceljs (loaded only when exporting), sweetalert2 (confirmation dialogs), react-toastify (notices), lucide-react (icons), @fontsource-variable/inter. Dev: vite, @vitejs/plugin-react, eslint and plugins, globals, fake-indexeddb (offline POS tests), @types/react and @types/react-dom (editor hints only; harmless in a JavaScript project).

Server: express, cors, helmet, cookie-parser, express-mongo-sanitize, express-rate-limit, express-validator (auth and users routes), zod, jsonwebtoken, bcryptjs, mongoose, dotenv, nodemailer, winston, xss (`utils/sanitize.js`), redis (optional cache), @google/generative-ai, @aws-sdk/client-s3 and lib-storage (backups). Dev: jest, supertest, nodemon, eslint.

Two notice libraries (SweetAlert2 for confirmations, React Toastify for short notices) are a deliberate split, not a duplicate.

## Outdated packages (no action taken)

| Package | Installed | Latest | Recommendation |
|---|---|---|---|
| helmet | 6.0.1 | 8.3.0 (6.2.0 within range) | Update within 6.x now (`npm update helmet`); move to 8 later and recheck the security headers test. |
| mongoose | 7.8.12 | 9.x | Stay on 7 for now. 8 and 9 change query and connection behaviour; plan as a separate tested upgrade (all integration suites on). |
| express | 4.22.3 | 5.x | Stay on 4. Express 5 changes routing and error handling. |
| zod | 3.25.76 | 4.x | Stay on 3. |
| redis | 4.7.1 | 6.x | Stay; only used when REDIS_URL is set. |
| bcryptjs | 2.4.3 | 3.x | Stay; 3 changes the module format. |
| dotenv | 16.6.1 | 18.x | Stay. |
| lucide-react | 0.562.0 | 1.x | Stay; icon names may change. |
| Patch/minor updates: @aws-sdk/*, cors, express-rate-limit, express-validator, nodemailer, xss, react, react-dom, @tanstack/react-query, react-toastify, recharts, sweetalert2 | | | Safe to take with `npm update` followed by lint, build and all tests. |

## Environment notes

- The repository root declares Node 24 (`"engines": { "node": "24.x" }`); this machine runs Node 22.19. Tests pass on 22. Use Node 24 locally to match Vercel.
- On this machine the terminal has `NODE_ENV=production` set, so a plain `npm install` silently leaves out dev dependencies (eslint, jest, vite). Use `npm install --include=dev`, or remove `NODE_ENV` from the editor's terminal settings. The same terminal also sets `NODE_TLS_REJECT_UNAUTHORIZED=0`, which turns off certificate checks for every Node process started there; remove it.
