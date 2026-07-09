# FinStock - Inventory Management System

[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v18+-green)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-v7.6+-success)](https://www.mongodb.com/)
[![Express](https://img.shields.io/badge/Express-v4.18+-blue)](#)

**FinStock** is a comprehensive, secure inventory management and point-of-sale system designed for retail businesses. It combines real-time stock tracking, AI-powered sales forecasting, blockchain-anchored transactions, and multi-level user access control.

---

## 🌟 Features

### Core Inventory Management
- **Product Catalog** - Manage products with categories, SKUs, pricing
- **Stock Management** - Real-time inventory tracking with low-stock alerts
- **Inventory Status** - Dashboard view of current stock levels
- **Stock Movements** - Track all inventory movements (in/out/adjustments)
- **Receiving** - Process incoming shipments and purchase orders

### Sales & Transactions
- **Point of Sale (POS)** - Fast checkout with multiple payment methods
- **Sales Transactions** - Complete transaction history and analytics
- **Sales Reports** - Revenue analysis, daily/weekly/monthly summaries
- **Returns & Refunds** - Process merchandise returns with audit trail
- **Payment & Cash Management** - Cash drawer, payments, reconciliation

### Procurement
- **Purchase Orders** - Create and manage supplier orders
- **Supplier Management** - Vendor information and performance tracking
- **Procurement Reports** - Cost analysis and supplier metrics

### Advanced Features
- **AI Sales Forecasting** - Predict future sales using historical data
- **Blockchain Anchoring** - Tamper-proof transaction logging on Ethereum
- **Audit Logging** - Complete compliance audit trail for all operations
- **Role-Based Access Control** - Admin, employee, and staff permissions
- **Multi-Factor Authentication** - OTP-based email verification
- **Data Export** - Reports in CSV/JSON formats

---

## 🔐 Security Features

FinStock implements enterprise-grade security:

| Feature | Implementation |
|---------|-----------------|
| **Authentication** | JWT tokens (7-day expiry) with email/password validation |
| **Authorization** | Role-Based Access Control (RBAC) with 13 permission keys |
| **Password Hashing** | bcryptjs (10 salt rounds) with strong policy enforcement |
| **Multi-Factor Auth** | OTP via email with configurable enforcement |
| **Input Validation** | Server-side Zod schemas + express-validator |
| **XSS Protection** | Context-aware HTML sanitization via xss library |
| **NoSQL Injection** | express-mongo-sanitize + Mongoose parameterized queries |
| **CSRF Protection** | HMAC-based tokens with SameSite cookies |
| **Rate Limiting** | API-wide + endpoint-specific limiters (10 login/15min) |
| **Session Security** | JWT blacklist (Redis/in-memory) + secure HTTP-only cookies |
| **Data Encryption** | TLS in transit, bcrypt hashing at rest |
| **Audit Logging** | Complete operation logging with actor/timestamp tracking |
| **Blockchain** | Sales transactions anchored to Ethereum for immutability |

**Security Rating: 71% (30/42 CHECKPOINT 2 items)** - See [SECURITY.md](SECURITY.md) for full checklist.

---

## 📋 Prerequisites

- **Node.js** v18+ ([Download](https://nodejs.org/))
- **npm** v8+ (included with Node.js)
- **MongoDB** v7.6+ (Cloud: [MongoDB Atlas](https://www.mongodb.com/cloud/atlas))
- **Redis** (optional, for production session management)
- **Git** (for version control)

### Environment Setup

Create a `.env` file in the server directory:

```env
# Core
NODE_ENV=development
PORT=5000

# Authentication
JWT_SECRET=your-super-secret-key-min-32-chars-change-in-prod
SALT_ROUNDS=10

# Database
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/finstock?retryWrites=true&w=majority

# Redis (optional)
REDIS_URL=redis://localhost:6379

# Email (Gmail or SMTP)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-specific-password
EMAIL_FROM=noreply@finstock.com

# MFA Configuration
MFA_ENFORCE_OWNER=true
MFA_ENFORCE_ALL=false

# Security Headers
ENFORCE_HTTPS=false
ENABLE_HSTS=false

# Blockchain (Ethereum)
BLOCKCHAIN_RPC_URL=http://127.0.0.1:7545
BLOCKCHAIN_CONTRACT_ADDRESS=0xb5136Eacd75aB6158485dc0255C809A03442b64A
BLOCKCHAIN_PRIVATE_KEY_ENC=kms://aws-kms-arn

# AI Forecasting
FORECAST_TIMEOUT_MS=15000
FORECAST_MAX_ITEM_QTY=1000
```

---

## 🚀 Installation & Quick Start

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/finstock.git
cd finstock
```

### 2. Install Dependencies

**Backend:**
```bash
cd server
npm install
```

**Frontend:**
```bash
cd client
npm install
```

### 3. Start Development Server

**Backend (Terminal 1):**
```bash
cd server
npm run dev
# Runs on http://localhost:5000
```

**Frontend (Terminal 2):**
```bash
cd client
npm run dev
# Runs on http://localhost:5173
```

### 4. Access the Application
- **Web UI:** http://localhost:5173
- **API Server:** http://localhost:5000/api
- **API Docs:** See [API.md](API.md)

---

## 📁 Project Structure

```
FinStock/
├── server/                    # Backend API (Express.js + MongoDB)
│   ├── middleware/            # Authentication & validation middleware
│   ├── models/                # MongoDB schemas (User, Product, Sale, etc.)
│   ├── routes/                # API endpoints (sales, products, etc.)
│   ├── utils/                 # Helpers (audit, forecast, blockchain, etc.)
│   ├── ai/                    # AI forecasting models (Python)
│   ├── blockchain/            # Smart contract (Solidity)
│   ├── server.js              # Main Express app
│   └── package.json           # Dependencies
│
├── client/                    # Frontend UI (React + Vite)
│   ├── src/
│   │   ├── pages/             # Page components (login, dashboard, etc.)
│   │   ├── components/        # Reusable React components
│   │   ├── services/          # API client (api.js)
│   │   ├── context/           # Context providers & state
│   │   ├── App.jsx            # Main app component
│   │   └── main.jsx           # Entry point
│   └── package.json           # Dependencies
│
├── blockchain/                # Smart contracts
│   └── SalesAnchor.sol        # Ethereum contract for transaction anchoring
│
├── SECURITY.md                # Security documentation & threat model
├── API.md                     # API endpoint documentation
├── DEPLOYMENT.md              # Production deployment guide
├── TROUBLESHOOTING.md         # Common issues & fixes
├── MAINTENANCE.md             # Operational maintenance guide
└── README.md                  # This file
```

---

## 📚 Documentation

- **[Security Documentation](SECURITY.md)** - Authentication, encryption, threat modeling, audit logs
- **[API Reference](API.md)** - Endpoint documentation with examples
- **[Deployment Guide](DEPLOYMENT.md)** - Production setup and CI/CD
- **[Troubleshooting](TROUBLESHOOTING.md)** - Common issues and solutions
- **[Maintenance](MAINTENANCE.md)** - Operational procedures and updates

---

## 🧪 Testing

### Run Tests (Server)
```bash
cd server
npm test
```

### Run Tests (Client)
```bash
cd client
npm test
```

### Test Coverage
```bash
npm test -- --coverage
```

---

## 🔄 API Usage Examples

### Authentication

**Register:**
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "businessEmail": "owner@business.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!"
  }'
```

**Login:**
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "owner@business.com",
    "password": "SecurePass123!"
  }'
```

**Get CSRF Token:**
```bash
curl http://localhost:5000/api/csrf-token
```

### Sales Transactions

**Create Sale:**
```bash
curl -X POST http://localhost:5000/api/sales \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "x-csrf-token: YOUR_CSRF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{"productId": "123", "quantity": 5}],
    "customerName": "John Doe",
    "paymentMethod": "cash"
  }'
```

See [API.md](API.md) for complete endpoint reference.

---

## 🚀 Deployment

### Development
```bash
NODE_ENV=development npm run dev
```

### Production
```bash
NODE_ENV=production npm start
```

**Requirements:**
- MongoDB Atlas cluster (with TLS)
- Redis instance (production recommended)
- HTTPS certificate (for ENFORCE_HTTPS)
- Environment variables configured

See [DEPLOYMENT.md](DEPLOYMENT.md) for detailed production setup with Docker, PM2, or cloud platforms.

---

## 🛠️ Available Scripts

### Backend (server/)
- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon
- `npm test` - Run Jest tests
- `npm run test:watch` - Watch mode for tests

### Frontend (client/)
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

---

## 🤝 Contributing

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/amazing-feature`
3. **Commit** your changes: `git commit -m 'Add amazing feature'`
4. **Push** to the branch: `git push origin feature/amazing-feature`
5. **Open** a Pull Request

### Code Guidelines
- Follow ESLint rules
- Write tests for new features
- Update documentation
- Use meaningful commit messages

---

## 🐛 Reporting Issues

Found a bug? Please create an issue with:
- **Title:** Clear description
- **Steps to Reproduce:** How to trigger the bug
- **Expected Behavior:** What should happen
- **Actual Behavior:** What actually happens
- **Screenshots:** Visual evidence (if applicable)
- **Environment:** Node version, OS, browser, etc.

---

## 📄 License

This project is licensed under the [ISC License](LICENSE) - see LICENSE file for details.

---

## 📞 Support

- **Documentation:** See [SECURITY.md](SECURITY.md), [API.md](API.md), [DEPLOYMENT.md](DEPLOYMENT.md)
- **Issues:** [GitHub Issues](https://github.com/yourusername/finstock/issues)
- **Email:** support@finstock.com

---

## 🎯 Roadmap

### Current Release (v1.0)
- ✅ Core inventory management
- ✅ POS system
- ✅ Sales forecasting with AI
- ✅ Blockchain transaction anchoring
- ✅ Role-based access control
- ✅ Audit logging

### Upcoming (v2.0)
- 🔄 OAuth/SSO integration
- 🔄 Mobile app (React Native)
- 🔄 Advanced analytics dashboard
- 🔄 Supplier portal
- 🔄 Multi-warehouse support
- 🔄 Barcode scanning

---

## 👥 Acknowledgments

- **Express.js** - Web framework
- **MongoDB** - NoSQL database
- **Mongoose** - ODM library
- **JWT** - Stateless authentication
- **bcryptjs** - Password hashing
- **Zod** - Schema validation
- **React** - Frontend framework
- **Vite** - Build tool

---

**Made with ❤️ for retail businesses. FinStock © 2026**
