# Troubleshooting Guide

## Table of Contents
1. [Login & Authentication Issues](#login--authentication-issues)
2. [Transaction Recording Issues](#transaction-recording-issues)
3. [Reporting Issues](#reporting-issues)
4. [Database Issues](#database-issues)
5. [AI Module Issues](#ai-module-issues)
6. [Blockchain Issues](#blockchain-issues)
7. [Connectivity Issues](#connectivity-issues)
8. [Performance Issues](#performance-issues)
9. [Error Code Reference](#error-code-reference)

---

## Login & Authentication Issues

### Issue: "Invalid email or password"

**Symptoms:**
- Cannot login with correct credentials
- Gets 401 Unauthorized

**Causes & Solutions:**

**1. Password Validation**
- Ensure password contains: 8+ chars, uppercase, lowercase, number, symbol
- ❌ `pass123` → ✅ `Pass123!`

```bash
# Test password locally
node -e "
const bcrypt = require('bcryptjs');
const pwd = 'Your@Pass123';
const hash = bcrypt.hashSync(pwd, 10);
console.log('Hash:', hash);
console.log('Valid:', bcrypt.compareSync(pwd, hash));
"
```

**2. Email Not Registered**
```bash
# Check if email exists in database
mongosh "your_connection_string"
use finstock
db.users.findOne({
  \$or: [
    {businessEmail: "user@example.com"},
    {ownerEmailAddress: "user@example.com"}
  ]
})
```

**3. Account Deactivated**
```bash
# Check account status
db.users.findOne({ownerEmailAddress: "user@example.com"})
# Look for isActive field

# Reactivate if needed:
db.users.updateOne(
  {ownerEmailAddress: "user@example.com"},
  {\$set: {isActive: true}}
)
```

---

### Issue: "Too many attempts. Please try again later."

**Symptoms:**
- Gets rate limit error after failed logins
- 429 Too Many Requests

**Solution:**
```bash
# Wait 15 minutes for rate limit to reset
# OR

# Clear login rate limit (Redis)
redis-cli
DEL "login_limiter:user_ip"
exit

# Or clear in-memory if no Redis
# Restart server: pm2 restart finstock-api
```

---

### Issue: "Email verification required"

**Symptoms:**
- Login fails, gets "Email verification required"
- New account cannot access system

**Solution:**

**1. Resend OTP Email**
```bash
curl -X POST http://localhost:5000/api/auth/request-email-otp \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com"}'
```

**2. Verify Manual OTP**
- Check email for 6-digit code
- Valid for 10 minutes
- Try: `/api/auth/verify-email-otp`

**3. Check Email Service**
```bash
# Test SMTP configuration
npm run test -- --testNamePattern="mailer"

# Check configured email in .env
echo $SMTP_USER
echo $SMTP_PASS  # Should be app password, not Gmail password
```

---

### Issue: "Token is no longer valid" (logout worked, but token still rejected)

**Symptoms:**
- Logged out successfully
- Previous token now shows "no longer valid"

**Solution:**
This is expected behavior. Token was blacklisted on logout.

**If getting this unexpectedly:**
```bash
# Token blacklist might be stuck in Redis
redis-cli
KEYS "blacklist:*"
FLUSHALL  # ONLY in development!
exit

# Then clear browser cookies
# Login again
```

---

### Issue: MFA bypass or OTP not received

**Symptoms:**
- OTP sent but email never arrives
- Can login without MFA despite enabled

**Solutions:**

**1. Check MFA Configuration**
```env
# In .env:
MFA_ENFORCE_OWNER=true       # Owners require OTP
MFA_ENFORCE_ALL=false        # Not all users require OTP

# If MFA_ENFORCE_OWNER is false, owners can skip OTP
```

**2. Check SMTP Settings**
```bash
# Verify SMTP credentials
cat .env | grep SMTP

# Test email sending
node -e "
const nodemailer = require('nodemailer');
const transporter = nodemailer.createTransport({
  service: process.env.SMTP_SERVICE,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});
transporter.verify((err, success) => {
  if (err) console.log('Error:', err);
  else console.log('SMTP ready:', success);
});
"
```

**3. Check OTP in Database**
```bash
mongosh
use finstock
db.loginotps.find({email: "user@example.com"}).sort({createdAt: -1}).limit(1)

# If expiresAt is in past, OTP expired
```

---

## Transaction Recording Issues

### Issue: "Sale not created" / 400 Bad Request

**Symptoms:**
- POST /api/sales returns validation error
- Sale data not saved

**Testing:**
```bash
# Get auth token first
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"Pass123!"}' \
  | jq -r '.user.token')

# Create sale
curl -X POST http://localhost:5000/api/sales \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [
      {
        "productId": "507f1f77bcf86cd799439011",
        "quantity": 5,
        "unitPrice": 25.99
      }
    ],
    "paymentMethod": "cash"
  }'
```

**Common Issues & Fixes:**

**1. Invalid Product ID**
```bash
# Verify product exists
db.products.findOne({_id: ObjectId("507f1f77bcf86cd799439011")})

# If not found, create test product first
db.products.insertOne({
  name: "Test Product",
  sku: "TEST-001",
  price: 25.99,
  cost: 15.00,
  stock: 100
})
```

**2. Missing Required Fields**
```bash
# Sale must include:
{
  "items": [...],           # Required
  "paymentMethod": "cash",  # Required
  "status": "completed"     # Optional
}
```

**3. Negative or Zero Quantity**
```bash
# Fix:
"quantity": 5  # Must be > 0
```

---

### Issue: "Insufficient stock" error

**Symptoms:**
- Sale created but stock not deducted
- Error when stock < requested quantity

**Solution:**
```bash
# Check current stock
db.products.findOne({_id: ObjectId("id")})

# Update stock if needed
db.products.updateOne(
  {_id: ObjectId("id")},
  {\$set: {stock: 100}}
)

# Remove recent incorrect sale (if needed)
db.sales.deleteOne({_id: ObjectId("sale_id")})
```

---

### Issue: Blockchain anchor fails

**Symptoms:**
- Sale created but `/api/sales/:id/anchor` returns error
- "Blockchain not available"

**Solutions:**

**1. Check Blockchain RPC Connection**
```bash
# Test RPC endpoint
curl -X POST http://127.0.0.1:7545 \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}'
```

**2. Verify Contract Address**
```bash
mongosh
use finstock
db.sales.findOne({_id: ObjectId("sale_id")})
# Check chainHash and anchoredAt fields
```

**3. Check Private Key Encryption**
```bash
# Verify KMS configuration
echo $KMS_PROVIDER
echo $KMS_KEY_ID

# If using AWS KMS, test decryption:
aws kms decrypt --ciphertext-blob fileb://encrypted_key.txt
```

**4. Restart Blockchain Connection**
```bash
# If using local Ganache
ganache-cli shutdown
ganache-cli  # Restart with new instance
```

---

## Reporting Issues

### Issue: Sales report shows $0 revenue

**Symptoms:**
- `/api/reports/sales` returns empty or zero values
- No sales data appears

**Diagnosis:**
```bash
# Check if sales exist
mongosh
use finstock
db.sales.countDocuments()

# Check date range query
db.sales.find({
  createdAt: {
    \$gte: new Date("2026-01-01"),
    \$lte: new Date("2026-02-19")
  }
}).count()

# View sample sale
db.sales.findOne()
```

**Solutions:**

**1. Create Test Sale**
```bash
# Create a test sale if none exist
db.sales.insertOne({
  items: [{productId: ObjectId("..."), quantity: 5, unitPrice: 25.99}],
  totalAmount: 129.95,
  paymentMethod: "cash",
  status: "completed",
  createdAt: new Date()
})
```

**2. Fix Date Range**
```bash
# Use ISO format for API request
GET /api/reports/sales?startDate=2026-01-01&endDate=2026-02-19
```

**3. Check Permissions**
```bash
# User must have salesReports permission
db.users.findOne({ownerEmailAddress: "user@example.com"}).permissions
```

---

### Issue: Inventory shows incorrect stock levels

**Symptoms:**
- Stock count doesn't match expectations
- Discrepancy between sold and inventory

**Diagnosis:**
```bash
# Check stock adjustments
db.stockmovements.find({productId: ObjectId("...").sort({createdAt: -1})

# Calculate net stock
db.sales.aggregate([
  {\$match: {status: "completed"}},
  {\$unwind: "\$items"},
  {\$group: {_id: "\$items.productId", totalSold: {\$sum: "\$items.quantity"}}}
])
```

**Solutions:**

**1. Manual Stock Adjustment**
```bash
# Record adjustment
curl -X POST http://localhost:5000/api/stock-movements \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "productId": "507f1f77bcf86cd799439011",
    "type": "adjustment",
    "quantity": 10,
    "reason": "Physical inventory count correction"
  }'
```

---

## Database Issues

### Issue: "MongoDB Connection Error"

**Symptoms:**
- Server fails to start
- `MongoServerError: connect ECONNREFUSED`

**Diagnosis:**
```bash
# Check MongoDB status
mongosh "mongodb+srv://user:pass@cluster.mongodb.net/finstock" --eval "db.adminCommand('ping')"

# Check local MongoDB
ps aux | grep mongod

# Check connection string
echo $MONGODB_URI
```

**Solutions:**

**1. MongoDB Atlas Down**
- Check: https://status.mongodb.com/
- Wait for service recovery
- Switch to backup cluster if available

**2. IP Not Whitelisted**
```bash
# In MongoDB Atlas:
# Go to: Security > Network Access
# Add your IP: Get IP from: curl icanhazip.com
# Or allowlist 0.0.0.0/0 (not recommended for production)
```

**3. Wrong Connection String**
```bash
# Ensure format:
mongodb+srv://USERNAME:PASSWORD@cluster.mongodb.net/DATABASE

# Test connection:
mongosh "your_connection_string"
```

**4. Timeout on Connection**
```env
# Add timeout in .env
MONGODB_CONNECT_TIMEOUT=10000
```

---

### Issue: Database query slow / timeout

**Symptoms:**
- Requests timing out
- `FORECAST_TIMEOUT_MS` exceeded

**Diagnosis:**
```bash
# Check indexes
db.products.getIndexes()
db.sales.getIndexes()

# Profile slow queries
db.setProfilingLevel(1, {slowms: 100})

# View slow queries
db.system.profile.find({millis: {\$gt: 100}})
```

**Solutions:**

**1. Create Missing Indexes**
```bash
mongosh
use finstock

# Index by productId
db.sales.createIndex({productId: 1})

# Index by date
db.sales.createIndex({createdAt: -1})

# Compound index
db.sales.createIndex({createdAt: -1, status: 1})
```

**2. Optimize Queries**
```bash
# Explain query execution
db.sales.find({status: "completed"}).explain("executionStats")

# If COLLSCAN found → add index
```

**3. Increase Timeout**
```env
# In .env:
FORECAST_TIMEOUT_MS=30000  # Increase from 15000
```

---

### Issue: Out of Disk Space (MongoDB Atlas)

**Symptoms:**
- Database writes fail
- "Storage engine write error"

**Solution:**
```bash
# Check storage usage
mongosh
use finstock
db.stats()

# Delete old data if safe
db.auditlogs.deleteMany({createdAt: {\$lt: new Date("2024-01-01")}})

# Or upgrade cluster tier in MongoDB Atlas UI
```

---

## AI Module Issues

### Issue: Forecast returns empty predictions

**Symptoms:**
- `/api/sales/forecast` returns 200 but no data
- `predictions: []`

**Diagnosis:**
```bash
# Check if Python module is running
ps aux | grep python

# Test Python directly
cd server/ai
source venv/bin/activate  # Activate venv
python global_forecast.py
```

**Solutions:**

**1. No Historical Data**
- AI requires 10+ sales to forecast
- Create test sales first:
```bash
curl -X POST http://localhost:5000/api/sales \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{productId: "...", quantity: 5, unitPrice: 25.99}],
    "paymentMethod": "cash"
  }'
# Repeat 10+ times with different dates
```

**2. Python Dependencies Missing**
```bash
cd server/ai
source venv/bin/activate
pip install -r requirements.txt
python -c "import pandas; import sklearn"
```

**3. Forecast Limiter Hit**
```env
# Default: 5 requests per 60 seconds
# Check if rate limited:
# Response: 429 Too Many Requests

# After 60 seconds, try again
```

---

### Issue: "AI Service URL not configured"

**Symptoms:**
- Forecast endpoint returns error
- `INTERNAL_SERVICE_TOKEN` missing

**Solution:**
```env
# For standalone AI service, set:
AI_SERVICE_URL=http://localhost:5001
INTERNAL_SERVICE_TOKEN=your_secret_token

# For integrated mode (default):
# Leave AI_SERVICE_URL empty
```

---

## Blockchain Issues

### Issue: "Cannot read private key" error

**Symptoms:**
- Blockchain anchor fails
- `Error: Failed to decrypt private key`

**Diagnosis:**
```bash
# Check KMS configuration
echo $KMS_PROVIDER
echo $KMS_KEY_ID
echo $BLOCKCHAIN_PRIVATE_KEY_ENC | head -c 50
```

**Solutions:**

**1. KMS Key Not Found**
```bash
# Verify KMS key exists
aws kms describe-key --key-id $KMS_KEY_ID --region us-east-1
```

**2. Re-encrypt Private Key**
```bash
# Generate new encrypted key
PLAINKEY=0x1234567890abcdef...
ENCRYPTED=$(aws kms encrypt \
  --key-id $KMS_KEY_ID \
  --plaintext $PLAINKEY \
  --output text --query CiphertextBlob)

# Update .env
echo "BLOCKCHAIN_PRIVATE_KEY_ENC=$ENCRYPTED" >> .env
```

**3. AWS Credentials Not Configured**
```bash
# Ensure AWS credentials set
aws sts get-caller-identity

# If fails, configure:
aws configure
# Enter AccessKeyId, SecretAccessKey, Region
```

---

### Issue: "Gas estimation failed" / Transaction reverted

**Symptoms:**
- Blockchain anchor fails with gas error
- Transaction reverted on chain

**Diagnosis:**
```bash
# Check account ETH balance
curl -X POST http://127.0.0.1:7545 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc":"2.0",
    "method":"eth_getBalance",
    "params":["0xYourAddress","latest"],
    "id":1
  }'
```

**Solutions:**

**1. Insufficient ETH (Testnet)**
```bash
# Get test ETH from faucet
# For Sepolia: https://sepoliafaucet.com/

# For local Ganache:
# Ganache provides 100 ETH per account by default
# Delete .ganache and restart to reset
```

**2. Contract Deployment Issues**
```bash
# Verify contract is deployed at address
curl -X POST http://127.0.0.1:7545 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc":"2.0",
    "method":"eth_getCode",
    "params":["0xContractAddress","latest"],
    "id":1
  }'
# Should return non-empty code
```

---

## Connectivity Issues

### Issue: Frontend cannot connect to backend

**Symptoms:**
- CORS error in browser console
- `Access to XMLHttpRequest blocked by CORS policy`

**Diagnosis:**
```bash
# Check CORS configuration
curl -I -X OPTIONS http://localhost:5000/api/products \
  -H "Origin: http://localhost:5173"

# Look for Access-Control-Allow-Origin header
```

**Solutions:**

**1. Update CORS Configuration**
```javascript
// In server.js:
app.use(cors({
  origin: 'http://localhost:5173',  // Add frontend URL
  credentials: true
}));
```

**2. Check frontend environment variable**
```env
# client/.env:
VITE_API_URL=http://localhost:5000/api
```

**3. Test direct API call**
```bash
curl -X GET http://localhost:5000/api/products \
  -H "Authorization: Bearer $TOKEN"
# If works, issue is frontend config
```

---

### Issue: "Cannot reach database from API"

**Symptoms:**
- MongoDB connection works locally
- But fails in production environment

**Solutions:**

**1. Check Network Connectivity**
```bash
# From server, test MongoDB connection
ping cluster0.pwcbobi.mongodb.net

# Test specific port
telnet cluster0.pwcbobi.mongodb.net 27017
```

**2. Check Firewall Rules**
```bash
# MongoDB Atlas: Security > Network Access
# Ensure server IP is whitelisted
# or use 0.0.0.0/0 (not recommended)

# Also check:
# - AWS Security Group
# - Azure Network Security Group
# - Firewall rules on server
```

**3. Check VPC/Subnet Configuration**
```bash
# Ensure server and database in same VPC
# Or use public endpoint for MongoDB Atlas
```

---

### Issue: Redis Connection Fails

**Symptoms:**
- "Redis connection refused"
- Blacklist operations fail (but system continues)

**Solutions:**

**1. Redis Optional**
```bash
# Redis is optional for token blacklist
# If unavailable, falls back to in-memory Map
# Only issue: tokens not persisted across server restarts
```

**2. Start Redis**
```bash
# Local dev
redis-server

# Docker
docker run -d -p 6379:6379 redis:latest

# Verify
redis-cli ping  # Should return PONG
```

**3. Update Redis URL**
```env
# In .env:
REDIS_URL=redis://localhost:6379
# Or cloud:
REDIS_URL=redis://username:password@host:port
```

---

## Performance Issues

### Issue: API responds slowly

**Symptoms:**
- Requests take > 1 second
- Dashboard loads slowly

**Diagnosis:**
```bash
# Monitor API response times
curl -w "Total: %{time_total}s\n" http://localhost:5000/api/products

# Check server load
# Windows: tasklist | findstr node
# macOS/Linux: ps aux | grep node
```

**Solutions:**

**1. Database Indexes**
```bash
# Add missing indexes (see Database section)
db.products.createIndex({sku: 1})
db.sales.createIndex({createdAt: -1})
```

**2. Redis Caching**
```env
# Enable Redis for session caching
REDIS_URL=redis://localhost:6379
```

**3. Increase Server Resources**
```bash
# Upgrade VM RAM/CPU in cloud provider
# Or optimize Node.js heap:
node --max-old-space-size=4096 server.js
```

**4. Enable Compression**
```javascript
// Already enabled in server.js
const compression = require('compression');
app.use(compression());
```

---

### Issue: High Memory Usage

**Symptoms:**
- Server crashes with out of memory
- Node process uses 90%+ RAM

**Diagnosis:**
```bash
# Check memory usage
# Windows: tasklist | findstr node
# macOS/Linux: top -p $(pgrep -f "node server.js")

# Check Node.js heap
node --inspect server.js
# Then use Chrome DevTools for profiling
```

**Solutions:**

**1. Leak in Audit Logs**
```bash
# Audit logs can grow unbounded
mongosh
use finstock
db.auditlogs.countDocuments()

# Delete old logs (keep 30 days):
db.auditlogs.deleteMany({
  createdAt: {\$lt: new Date(Date.now() - 30*24*60*60*1000)}
})
```

**2. Implement Pagination**
```javascript
// Don't load all records at once
router.get('/products', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const skip = parseInt(req.query.skip) || 0;
  const products = await Product.find().limit(limit).skip(skip);
});
```

---

## Error Code Reference

| Code | Message | Cause | Fix |
|------|---------|-------|-----|
| **400** | Validation error | Invalid input | Check request format & validation rules |
| **401** | Invalid email or password | Wrong credentials | Verify email registered & password correct |
| **401** | Access token required | No JWT provided | Include Authorization header |
| **403** | Invalid or expired token | JWT invalid | Re-login to get new token |
| **403** | Token is no longer valid | Token blacklisted | Normal after logout |
| **403** | Access denied | Insufficient permissions | Request admin permission |
| **404** | User not found | Email not registered | Register account first |
| **404** | Product not found | Invalid product ID | Verify product exists |
| **429** | Too many attempts | Rate limited | Wait 15 minutes |
| **500** | Authentication error | Server error in JWT processing | Check JWT_SECRET in .env |
| **500** | Database connection error | MongoDB unreachable | Check MONGODB_URI & network |
| **501** | Blockchain not available | RPC endpoint unreachable | Check BLOCKCHAIN_RPC_URL |

---

## Still Having Issues?

**1. Check Logs**
```bash
# Backend logs
pm2 logs finstock-api

# MongoDB logs
tail -f /var/log/mongodb/mongod.log

# Docker logs
docker logs container_name -f
```

**2. Enable Debug Mode**
```env
# In .env:
DEBUG=*
LOG_LEVEL=debug
```

**3. Check System Resources**
```bash
# CPU, Memory, Disk
# Windows: tasklist, taskmgr
# macOS: top
# Linux: htop, df -h
```

**4. Review Environment**
```bash
# Verify all required env vars set
cat .env | grep -v "^#" | sort

# Compare with DEPLOYMENT.md
```

**5. Restart Services**
```bash
# Restart backend
pm2 restart finstock-api

# Restart database
mongosh admin --eval "db.adminCommand('shutdown')"

# Restart everything
pm2 delete all && npm start
```
