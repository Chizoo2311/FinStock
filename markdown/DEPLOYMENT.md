# Deployment Guide

## Table of Contents
1. [System Requirements](#system-requirements)
2. [Development Setup](#development-setup)
3. [Production Deployment](#production-deployment)
4. [Environment Configuration](#environment-configuration)
5. [Database Setup](#database-setup)
6. [Frontend Deployment](#frontend-deployment)
7. [Backend Deployment](#backend-deployment)
8. [AI Module Setup](#ai-module-setup)
9. [Blockchain Integration](#blockchain-integration)
10. [Post-Deployment Verification](#post-deployment-verification)

---

## System Requirements

### Development Environment

**Operating System:**
- Windows 10+ / macOS 10.15+ / Ubuntu 18.04+

**Required Software:**
```
Node.js: v18.0.0 or higher
npm: v8.0.0 or higher
Python: v3.8+ (for AI forecasting module)
Git: v2.0+
```

**Installation:**

**Node.js & npm:**
```bash
# Download from https://nodejs.org/ (LTS recommended)
node --version   # Verify installation (v18.x.x)
npm --version    # Verify installation (v8.x.x)
```

**Python:**
```bash
# Download from https://www.python.org/
python --version # Verify installation (3.8+)
pip --version    # Verify installation
```

### Production Environment

**Server Requirements:**
```
CPU: 2+ cores
RAM: 4GB minimum (8GB recommended)
Storage: 20GB minimum (SSD recommended)
Network: 1+ Mbps uplink
```

**Services Required:**
- Node.js 18+ LTS
- MongoDB 5.0+ (or MongoDB Atlas)
- Redis 6.0+ (optional, for session management)
- Python 3.8+ (for AI module)

**Recommended Hosting:**
- **Backend:** AWS EC2, Azure App Service, DigitalOcean, Heroku
- **Database:** MongoDB Atlas (cloud-hosted)
- **Frontend:** Vercel, Netlify, AWS CloudFront

---

## Development Setup

### 1. Clone Repository

```bash
git clone https://github.com/your-org/finstock.git
cd finstock
```

### 2. Install Backend Dependencies

```bash
cd server
npm install
```

**Key Dependencies Installed:**
```
- express (web framework)
- mongoose (MongoDB ORM)
- bcryptjs (password hashing)
- jsonwebtoken (JWT auth)
- express-validator (input validation)
- express-rate-limit (rate limiting)
- redis (caching/sessions)
- winston (logging)
- dotenv (environment variables)
```

### 3. Install Frontend Dependencies

```bash
cd ../client
npm install
```

**Key Dependencies:**
```
- react (UI framework)
- react-router-dom (routing)
- axios (HTTP client)
- tailwindcss (styling)
```

### 4. Set Up Environment Variables

**Backend (.env):**
```bash
cp server/.env.example server/.env
# Edit server/.env with your values
```

**Frontend (.env):**
```bash
cp client/.env.example client/.env
# Edit client/.env with backend URL
```

### 5. Install Python Dependencies (AI Module)

```bash
cd server/ai
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install requirements
pip install -r requirements.txt
```

### 6. Start MongoDB (Local Dev Only)

```bash
# Option 1: Using MongoDB Community Edition
mongod --dbpath ./data

# Option 2: Using Docker
docker run -d -p 27017:27017 --name mongodb mongo:5.0
```

### 7. Run Backend Server

```bash
cd server
npm run dev
# Starts on http://localhost:5000
```

### 8. Run Frontend (New Terminal)

```bash
cd client
npm run dev
# Starts on http://localhost:5173
```

### 9. Run Tests

```bash
# Backend unit tests
cd server
npm test

# Frontend tests (if configured)
cd ../client
npm test
```

---

## Production Deployment

### Deployment Architecture

```
┌──────────────────┐
│   Git Repository │
│   (GitHub/etc)   │
└────────┬─────────┘
         │ git push
         ▼
┌──────────────────┐
│  CI/CD Pipeline  │
│  (GitHub Actions)│
└────────┬─────────┘
         │ Build & Test
         ▼
┌─────────────────────────────────────┐
│      Production Environment         │
├─────────────────────────────────────┤
│  Frontend (Vercel/Netlify)          │
│  - React SPA                        │
│  - Static files cached              │
│                                     │
│  Backend (AWS EC2/App Service)      │
│  - Node.js + Express                │
│  - Python AI module                 │
│                                     │
│  Database (MongoDB Atlas)           │
│  - Managed cloud database           │
│  - Daily automated backups          │
│                                     │
│  Blockchain (Ethereum Mainnet)      │
│  - Public network interaction       │
│                                     │
│  Redis (ElastiCache/Upstash)        │
│  - Session store                    │
└─────────────────────────────────────┘
```

### Step 1: Prepare for Production

**Update Node.js to LTS:**
```bash
node --version  # Ensure v18+ LTS
npm install -g npm@latest
```

**Build Frontend:**
```bash
cd client
npm run build
# Creates dist/ folder for production
ls dist/
```

**Test Backend:**
```bash
cd server
npm test
npm run lint  # If linting configured
```

### Step 2: Set Production Environment Variables

**Backend (.env):**
```env
# Node environment
NODE_ENV=production
PORT=5000

# Database
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/finstock?tls=true&retryWrites=true&w=majority

# JWT & Security
JWT_SECRET=your-very-long-random-secret-key-at-least-32-chars
ENFORCE_HTTPS=true
ENABLE_HSTS=true

# MFA
MFA_ENFORCE_OWNER=true
MFA_ENFORCE_ALL=false

# Email (SMTP)
SMTP_SERVICE=gmail
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Redis (if using)
REDIS_URL=redis://username:password@host:6379

# Blockchain
BLOCKCHAIN_RPC_URL=https://mainnet.infura.io/v3/YOUR_INFURA_KEY
BLOCKCHAIN_CONTRACT_ADDRESS=0x...
BLOCKCHAIN_PRIVATE_KEY_ENC=<encrypted-via-kms>
KMS_PROVIDER=aws
KMS_KEY_ID=arn:aws:kms:...

# Rate Limiting
GLOBAL_RATE_LIMIT_MAX=300
GLOBAL_RATE_LIMIT_WINDOW_MS=60000
```

**Frontend (.env.production):**
```env
VITE_API_URL=https://api.yourdomain.com
VITE_ENVIRONMENT=production
```

### Step 3: Deploy Backend

#### Option A: Docker + AWS ECS

**Create Dockerfile:**
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY server/package*.json ./
RUN npm ci --only=production

COPY server/ .

EXPOSE 5000

CMD ["npm", "start"]
```

**Build & Push:**
```bash
docker build -t finstock-backend .
docker tag finstock-backend:latest YOUR_ECR_URL/finstock-backend:latest
docker push YOUR_ECR_URL/finstock-backend:latest
```

#### Option B: Heroku

```bash
# Install Heroku CLI
npm install -g heroku

# Login & create app
heroku login
heroku create finstock-api

# Set environment variables
heroku config:set NODE_ENV=production
heroku config:set JWT_SECRET=your_secret_key
heroku config:set MONGODB_URI=your_mongodb_uri

# Deploy
git push heroku main
```

#### Option C: Manual EC2 Deployment

```bash
# SSH into server
ssh -i key.pem ubuntu@your_ec2_ip

# Clone repository
git clone https://github.com/your-org/finstock.git
cd finstock/server

# Install dependencies
npm install --production

# Start with PM2 (process manager)
npm install -g pm2
pm2 start server.js --name "finstock-api"
pm2 startup
pm2 save

# Verify running
pm2 list
```

### Step 4: Deploy Frontend

#### Option A: Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
cd client
vercel
```

#### Option B: Netlify

```bash
# Install Netlify CLI
npm i -g netlify-cli

# Deploy
cd client
netlify deploy --prod --dir=dist
```

#### Option C: AWS S3 + CloudFront

```bash
# Build
npm run build

# Upload to S3
aws s3 sync dist/ s3://your-bucket-name/ --delete

# Invalidate CloudFront
aws cloudfront create-invalidation --distribution-id YOUR_DIST_ID --paths "/*"
```

### Step 5: Set Up HTTPS/SSL

**Using Let's Encrypt (for self-managed servers):**
```bash
# Install Certbot
sudo apt-get install certbot python3-certbot-nginx

# Get certificate
sudo certbot certonly --standalone -d yourdomain.com

# Auto-renewal
sudo systemctl enable certbot.timer
```

**Using AWS Certificate Manager (for AWS):**
- Automatically managed
- Free for CloudFront & ELB
- Auto-renewal handled

---

## Environment Configuration

### Development (.env)

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/finstock
JWT_SECRET=dev-secret-key-do-not-use-in-production
ENFORCE_HTTPS=false
ENABLE_HSTS=false
MFA_ENFORCE_OWNER=false
SMTP_SERVICE=gmail
SMTP_USER=dev_email@gmail.com
SMTP_PASS=dev_app_password
```

### Staging (.env.staging)

```env
NODE_ENV=staging
PORT=5000
MONGODB_URI=mongodb+srv://user:pass@stage-cluster.mongodb.net/finstock-stage
JWT_SECRET=staging-secret-key-minimum-32-chars-long
ENFORCE_HTTPS=true
ENABLE_HSTS=true
MFA_ENFORCE_OWNER=true
```

### Production (.env.production)

```env
NODE_ENV=production
PORT=5000
MONGODB_URI=mongodb+srv://user:pass@prod-cluster.mongodb.net/finstock?tls=true
JWT_SECRET=your-very-secure-production-key-minimum-32-chars
ENFORCE_HTTPS=true
ENABLE_HSTS=true
MFA_ENFORCE_OWNER=true
MFA_ENFORCE_ALL=false
```

---

## Database Setup

### MongoDB Atlas (Recommended for Production)

1. **Create Account:** https://www.mongodb.com/cloud/atlas
2. **Create Cluster:**
   - Select cloud provider (AWS/Google Cloud/Azure)
   - Choose region close to your app
   - Select M2 tier or higher for production
3. **Configure Security:**
   - Set IP whitelist (your app server IP)
   - Create database user with strong password
   - Enable encryption at rest (M10+)
4. **Get Connection String:**
   ```
   mongodb+srv://username:password@cluster.mongodb.net/finstock?retryWrites=true&w=majority&tls=true
   ```
5. **Initialize Database:**
   ```bash
   npm install -g mongodb-cli
   mongosh "mongodb+srv://user:pass@cluster.mongodb.net/finstock"
   db.createCollection("products")
   db.createCollection("sales")
   ```

### Local MongoDB (Development Only)

```bash
# Install MongoDB Community
# Windows: Download from https://www.mongodb.com/try/download/community
# macOS: brew install mongodb-community
# Linux: Follow official docs

# Run MongoDB
mongod

# In new terminal, initialize
mongosh
use finstock
db.createCollection("products")
```

---

## Frontend Deployment

### Build Process

```bash
cd client
npm run build
# Outputs to dist/
```

**Build Output:**
```
dist/
├── index.html
├── assets/
│   ├── js/
│   ├── css/
│   └── images/
└── manifest.json
```

### Environment Variables (Frontend)

**client/.env:**
```
VITE_API_URL=http://localhost:5000/api
VITE_ENVIRONMENT=development
```

**client/.env.production:**
```
VITE_API_URL=https://api.yourdomain.com/api
VITE_ENVIRONMENT=production
```

### Deployment Checklist

- [ ] Build passes without errors: `npm run build`
- [ ] All environment variables set in .env.production
- [ ] API endpoint correctly configured
- [ ] HTTPS enabled
- [ ] HTTP/2 enabled
- [ ] Gzip compression enabled
- [ ] Cache headers optimized
- [ ] 404 error page configured

---

## Backend Deployment

### Build & Start

```bash
cd server

# Install dependencies
npm install --only=production

# Start server
npm start
# or with PM2:
pm2 start server.js --name finstock-api

# Monitor
pm2 logs finstock-api
```

### Health Check Endpoint

```bash
curl http://localhost:5000/api/health
# Response: {"status":"ok"}
```

### Error Logging

**Winston logs are written to:**
- Console (real-time)
- Optional: Log aggregation service (DataDog, ELK, etc.)

**View logs:**
```bash
# PM2
pm2 logs

# Docker
docker logs container_name

# Self-hosted
tail -f /var/log/finstock/app.log
```

---

## AI Module Setup

### Python Environment Setup

```bash
cd server/ai

# Create virtual environment
python -m venv venv

# Activate
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Verify installation
python -c "import pandas; import scikit-learn"
```

### Running AI Service

**Option 1: Integrated (runs with Node.js)**
```bash
cd server
npm start
# AI module queried on-demand via /api/sales/forecast
```

**Option 2: Standalone Service**
```bash
cd server/ai

# Activate venv
source venv/bin/activate

# Run service
python global_forecast.py
# Listens on http://localhost:5001
```

### Configuration

```env
FORECAST_TIMEOUT_MS=15000
FORECAST_CACHE_TTL_MS=300000
FORECAST_MAX_ITEM_QTY=1000
AI_SERVICE_URL=http://localhost:5001  # For standalone service
```

---

## Blockchain Integration

### Ethereum Configuration

**For Testnet (Sepolia):**
```env
BLOCKCHAIN_RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_KEY
BLOCKCHAIN_CONTRACT_ADDRESS=0xYourTestnetAddress
BLOCKCHAIN_PRIVATE_KEY_ENC=encrypted_key_via_kms
```

**For Mainnet:**
```env
BLOCKCHAIN_RPC_URL=https://mainnet.infura.io/v3/YOUR_INFURA_KEY
BLOCKCHAIN_CONTRACT_ADDRESS=0xYourMainnetAddress
BLOCKCHAIN_PRIVATE_KEY_ENC=encrypted_key_via_kms
```

### Smart Contract Deployment

```bash
# Deploy using Hardhat (if available)
cd blockchain
npx hardhat run scripts/deploy.js --network mainnet

# Or use existing contract address
# Ensure contract is verified on Etherscan for transparency
```

### Private Key Encryption (AWS KMS)

```bash
# Encrypt private key
aws kms encrypt \
  --key-id arn:aws:kms:region:account:key/id \
  --plaintext 0x1234... \
  --output text \
  --query CiphertextBlob > encrypted_key.txt

# Store encrypted key in .env as BLOCKCHAIN_PRIVATE_KEY_ENC
```

---

## Post-Deployment Verification

### 1. Health Checks

```bash
# Backend health
curl https://api.yourdomain.com/api/health

# Database connectivity
curl https://api.yourdomain.com/api/health/db

# Blockchain node connectivity
curl https://api.yourdomain.com/api/health/blockchain
```

### 2. Test Authentication Flow

```bash
# Register
curl -X POST https://api.yourdomain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "businessName": "Test",
    "businessEmail": "test@example.com",
    "password": "TestPass123!"
  }'

# Login
curl -X POST https://api.yourdomain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123!"
  }'
```

### 3. Test Database

```bash
# Connect to MongoDB
mongosh "mongodb+srv://user:pass@cluster.mongodb.net/finstock"

# Verify collections exist
show collections

# Check indexes
db.products.getIndexes()
```

### 4. Run Tests

```bash
cd server
npm test

# If all tests pass:
# ✓ All tests passed
```

### 5. Monitor Performance

**Key Metrics:**
- Response time: < 200ms (p95)
- Error rate: < 0.1%
- Database latency: < 50ms
- CPU usage: < 70%
- Memory usage: < 80%

**Monitoring Tools:**
- New Relic
- DataDog
- AWS CloudWatch
- Azure Monitor

### 6. Verify HTTPS

```bash
curl -I https://yourdomain.com

# Check for:
# - Status: 200 OK
# - Strict-Transport-Security header present
# - Content-Security-Policy header
```

### 7. Test Backup & Recovery

```bash
# MongoDB backup
mongodump --uri="mongodb+srv://..." --out=./backup

# Restore
mongorestore --uri="mongodb+srv://..." ./backup/finstock
```

---

## Troubleshooting Deployment

| Issue | Cause | Solution |
|-------|-------|----------|
| **Port already in use** | Another process using port 5000 | `lsof -i :5000` → kill process or change PORT |
| **MongoDB connection failed** | Invalid URI or IP not whitelisted | Check .env MONGODB_URI, add IP to Atlas |
| **CORS errors** | Frontend origin not allowed | Add origin to CORS config in server.js |
| **Out of memory** | Large dataset or memory leak | Increase server RAM or optimize queries |
| **Slow API responses** | Database not indexed | Add indexes: `db.products.createIndex({productId: 1})` |
| **Static files 404** | Frontend build not deployed | Run `npm run build` and redeploy dist/ |
| **OTP emails not sending** | SMTP credentials wrong | Test: `npm test -- --testNamePattern="email"` |

---

## Maintenance Schedule

| Task | Frequency | Command |
|------|-----------|---------|
| Update dependencies | Monthly | `npm audit fix` |
| Backup database | Daily | MongoDB Atlas auto-backup |
| Review logs | Daily | `pm2 logs` |
| Renew SSL cert | Quarterly | `certbot renew` |
| Security audit | Quarterly | npm audit, OWASP scan |
| Load testing | Quarterly | Apache JMeter, k6 |

