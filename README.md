# FinStock

FinStock is a web-based inventory, point of sale (POS), payments and reporting system built for **David Home Finishing Center**. It keeps product stock, sales, purchasing, supplier payments and cash records in one place, with role-based access for the owner and staff.

**Live system:** https://fin-stock-six.vercel.app

---

## Features

| Module | What it does |
|---|---|
| **Dashboard** | Overview of sales, stock levels, low-stock alerts and recent activity. |
| **Product Catalog** | Add, edit and archive products and categories, with SKU, price, cost and reorder level. |
| **Stock Management** | Stock in / stock out / adjustments. Every change is recorded as a stock movement. |
| **Inventory Status** | Live stock levels with In Stock, Low Stock and Out of Stock filters. |
| **Supply & Procurement** | Suppliers, purchase orders and receiving of delivered items into stock. |
| **Supplier Payments** | Records payments made against purchase orders and tracks remaining balances. |
| **Point of Sale** | Fast checkout with cash change calculation. Sales can be recorded **offline** and are synced when the connection returns. |
| **Transactions** | Searchable history of all sales with receipt details. |
| **Item Replacements** | Handles returned or defective items and replacement exchanges, with stock updated automatically. |
| **Payments & Cash** | Opening balance, cash adjustments and end-of-day cash reconciliation. |
| **Reports** | Sales reports by period, inventory reports, and AI-assisted demand forecasts and product insights (Google Gemini). Reports can be exported to Excel. |
| **Notifications** | In-app alerts for low stock, purchase orders and other important events. |
| **Audit Log** | Records who did what and when for important actions. |
| **User Management** | The owner creates staff accounts (temporary password that expires after 7 days), assigns roles and can deactivate users. |
| **Settings** | Business details, security options and encrypted database backups. |

### Security
- Login with **email one-time code (MFA)** on every sign-in, plus trusted devices.
- Passwords hashed with bcrypt and sessions handled with JWT in HTTP-only cookies.
- Role-based permissions (**Owner** and **Staff**).
- Rate limiting, input sanitization, secure HTTP headers and an audit trail.
- Sales, receiving and stock changes are saved in **database transactions**, so a failed operation never leaves half-saved records.

---

## Technology Used

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, React Router, TanStack Query, Recharts, Lucide icons |
| Backend | Node.js, Express.js |
| Database | MongoDB (Mongoose) running as a replica set (e.g. MongoDB Atlas) |
| AI insights | Google Gemini API |
| Email | Resend or Gmail SMTP (Nodemailer) |
| Backups | Cloudflare R2 (encrypted backup files) |
| Hosting | Vercel |

---

## Project Structure

```
FinStock/
├── client/                 Frontend (React + Vite)
│   └── src/
│       ├── pages/
│       │   ├── public/     Landing and features pages
│       │   ├── auth/       Login, forgot password, registration
│       │   └── app/        The system after sign-in
│       │       ├── dashboard/
│       │       ├── inventory/
│       │       ├── sales/
│       │       ├── users/
│       │       ├── settings/
│       │       └── notifications/
│       ├── components/     Shared UI components
│       ├── hooks/          Reusable React hooks
│       ├── services/       API calls to the backend
│       ├── utils/          Helper functions
│       └── styles/         Global and per-page styles
├── server/                 Backend (Express API)
│   ├── routes/             API endpoints
│   ├── controllers/        Request handling logic
│   ├── models/             MongoDB schemas
│   ├── middleware/         Authentication, permissions, security
│   ├── utils/              Helper functions
│   ├── config/             Configuration
│   └── scripts/            Admin scripts (owner invite, reorder levels, backup restore, database setup)
├── shared/                 Code used by both client and server
└── api/                    Vercel entry point
```

---

## How to Run Locally

### Requirements
- **Node.js** 20 or newer
- **MongoDB** as a replica set. A free **MongoDB Atlas** cluster works with no extra setup. A local MongoDB must be converted to a single-node replica set (see *Troubleshooting*).

### 1. Install dependencies

```bash
cd server
npm install --include=dev

cd ../client
npm install --include=dev
```

### 2. Configure environment variables

Copy the example files and fill in the values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Required in `server/.env`:

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | A long random secret for login sessions |
| `CLIENT_ORIGIN` | Frontend address, `http://localhost:5173` when running locally |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` *(or `RESEND_API_KEY`)* | Email account used to send login codes |

Optional: `GEMINI_API_KEY` (AI insights), the `R2_*` and `BACKUP_*` variables (backups), and `REDIS_URL`.

In `client/.env`, `VITE_API_URL` should point to the backend (`http://localhost:5000`).

### 3. Start the system

Open two terminals:

```bash
# Terminal 1: backend, http://localhost:5000
cd server
npm run dev

# Terminal 2: frontend, http://localhost:5173
cd client
npm run dev
```

Then open **http://localhost:5173** in your browser.

### 4. Create the owner account

The first owner account is created through a one-time invite link:

```bash
cd server
npm run auth:create-registration-invite
```

Open the printed **Invite URL**, register the owner account, then sign in. The owner can then add staff accounts from **User Management**.

---

## Production Build

```bash
cd client
npm run build      # outputs the production files to client/dist
```

---

## Troubleshooting

| Problem | Solution |
|---|---|
| Sales or receiving fail with a "transactions unavailable" error | MongoDB is running standalone. Use MongoDB Atlas, or on Windows run `server/scripts/enable-local-replica-set.ps1` as Administrator to convert the local server to a replica set. |
| Login code email is not received | Check the `SMTP_*` / `RESEND_*` settings in `server/.env`. For Gmail, use an App Password. |
| `vite` or `nodemon` is "not recognized" | Run `npm install --include=dev` again in that folder. |
| Server stops with "Missing required env vars" | `server/.env` is missing or incomplete. See step 2. |
