# Maintenance Guide

## Table of Contents
1. [Scheduled Maintenance Tasks](#scheduled-maintenance-tasks)
2. [Database Maintenance](#database-maintenance)
3. [Dependency & Version Management](#dependency--version-management)
4. [Security Updates](#security-updates)
5. [Performance Optimization](#performance-optimization)
6. [AI Model Updates](#ai-model-updates)
7. [Backup & Recovery](#backup--recovery)
8. [Monitoring & Alerting](#monitoring--alerting)
9. [Feature Extensions](#feature-extensions)

---

## Scheduled Maintenance Tasks

### Daily Tasks

#### 1. **Review Error Logs** (15 min)
```bash
# Check for errors or warnings
pm2 logs --lines 100 --err

# Or view structured logs
tail -f logs/error.log
```

**Action Items:**
- Critical errors: Fix immediately
- Database connection timeouts: Optimize queries
- Auth failures: Check if account locked

#### 2. **Monitor Resource Usage** (10 min)
```bash
# Check CPU, Memory, Disk
df -h                    # Disk space
ps aux | grep node       # Node.js process
free -h                  # RAM usage

# Using PM2
pm2 monit
```

**Thresholds:**
- CPU > 80%: Optimize slow queries or scale up
- Memory > 85%: Check for memory leaks
- Disk > 85%: Archive/delete old data or add storage

#### 3. **Verify Automated Backups** (5 min)
```bash
# MongoDB Atlas: Check backup status in console
# Or via CLI:
mongodump --uri="$MONGODB_URI" --archive=backups/daily_$(date +%Y%m%d).archive
```

---

### Weekly Tasks

#### 1. **Security Audit** (30 min)
```bash
# Check for vulnerable dependencies
npm audit

# Fix if available
npm audit fix

# Review security headers
curl -I https://yourdomain.com | grep -i "Security\|Strict"
```

**Checklist:**
- [ ] No high/critical vulnerabilities
- [ ] HTTPS enabled
- [ ] HSTS header present
- [ ] CSP header configured

#### 2. **Database Maintenance** (20 min)

**Index Health:**
```bash
mongosh "your_connection_string"
use finstock

# Check unused indexes
db.collection.aggregate([
  { $indexStats: {} }
])

# Remove unused indexes
db.collection.dropIndex("index_name")
```

**Collection Stats:**
```bash
# Check for bloat or unusual patterns
db.stats()

# Check specific collection
db.products.stats()
```

**Cleanup:**
```bash
# Remove old audit logs (keep 30 days)
db.auditlogs.deleteMany({
  createdAt: { $lt: new Date(Date.now() - 30*24*60*60*1000) }
})

# Remove failed attempts
db.logintotps.deleteMany({
  expiresAt: { $lt: new Date() }
})
```

#### 3. **Review API Performance** (20 min)

**Response Times:**
```bash
# Capture metrics over 1-2 hours
wget -O /dev/null --save-headers \
  -o /tmp/stats.txt \
  http://localhost:5000/api/health

# Check response time
cat /tmp/stats.txt | grep "Time\|100%"
```

**Target Metrics:**
- p50: < 100ms
- p95: < 200ms
- p99: < 500ms
- Error rate: < 0.1%

#### 4. **User & Permission Review** (15 min)

```bash
# List all active users
mongosh
use finstock
db.users.find({isActive: true}, {fullName: 1, email: 1, role: 1, lastLogin: 1})

# Deactivate inactive accounts (> 90 days)
db.users.updateMany(
  {lastLogin: {$lt: new Date(Date.now() - 90*24*60*60*1000)}},
  {$set: {isActive: false}}
)
```

---

### Monthly Tasks

#### 1. **Dependency Updates** (1-2 hours)

**Check for Updates:**
```bash
npm outdated

# Example output:
# Package          Current  Wanted   Latest
# express          4.18.2   4.18.2   4.21.0
# mongoose         7.6.3    7.6.3    8.0.0
```

**Update Strategy:**

**Patch Updates (4.18.2 → 4.18.3):** Safe, update immediately
```bash
npm update
npm audit fix
```

**Minor Updates (4.18 → 4.21):** Test before updating
```bash
npm install express@4.21.0

# Run tests
npm test

# If all pass, commit; otherwise revert
npm install express@4.18.2
```

**Major Updates (4 → 5):** Major disruption, plan carefully
```bash
# Read changelog first
# https://github.com/expressjs/express/releases

# Test in staging environment
# Update documentation/tutorials
```

#### 2. **Security Updates** (1 hour)

**Critical Security Patches:**
```bash
# npm provides notifications
npm audit

# Immediate action required for:
# - RCE (Remote Code Execution)
# - Authentication bypass
# - Data exposure

# Apply critical fixes immediately
npm audit fix --force
npm test
# Deploy to production
```

**Example:**
```bash
# If lodash has critical exploit
npm audit
# Output: lodash <4.17.21 has RCE

# Fix:
npm install lodash@4.17.21
git add package-lock.json
git commit -m "Security: Update lodash to fix RCE"
git push
# Deploy immediately
```

#### 3. **Python Dependencies (AI Module)** (30 min)

```bash
cd server/ai

# Check for updates
pip list --outdated

# Update requirements
pip install --upgrade -r requirements.txt

# Save updated requirements
pip freeze > requirements.txt

# Test forecasting
curl -X POST http://localhost:5000/api/sales/forecast \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"productIds":["..."],"forecastDays":30}'
```

#### 4. **SSL Certificate Renewal** (15 min)

**For Let's Encrypt:**
```bash
# Check expiry
sudo certbot certificates

# Renew manually
sudo certbot renew

# Should be automatic via cron
sudo systemctl status certbot.timer
```

**For AWS Certificate Manager:**
- Automatic renewal handled by AWS
- Monitor: AWS Console → Certificate Manager

---

## Database Maintenance

### Backup Strategy

#### Automated Backups (MongoDB Atlas)

**Daily Snapshots:**
```javascript
// Configured in MongoDB Atlas Dashboard
// Go to: Backup > Configure
// Settings:
// - Frequency: Daily at 2 AM UTC
// - Retention: 30 days
// - Encryption: Enabled
```

**Point-in-Time Restore:**
- Enabled for M2+ clusters
- 7 days of oplog for granular recovery
- Can restore to any point in last 7 days

#### Manual Backups

```bash
# Full backup
mongodump --uri="mongodb+srv://user:pass@cluster.mongodb.net/finstock" \
  --out=./backup_$(date +%Y%m%d_%H%M%S)

# Backup specific collection
mongodump --uri="..." \
  --db=finstock \
  --collection=sales \
  --out=./sales_backup_$(date +%Y%m%d)

# Backup to archive
mongodump --uri="..." \
  --archive=finstock_$(date +%Y%m%d).archive \
  --gzip
```

#### Restore from Backup

```bash
# Restore from directory
mongorestore --uri="mongodb+srv://user:pass@cluster.mongodb.net/finstock" \
  ./backup_20260101_120000

# Restore from archive
mongorestore --uri="..." \
  --archive=finstock_20260101.archive \
  --gzip

# Restore specific collection
mongorestore --uri="..." \
  --db=finstock \
  --collection=sales \
  ./backup/finstock/sales.bson
```

### Index Optimization

**Create Indexes for Common Queries:**

```javascript
// Sales queries
db.sales.createIndex({createdAt: -1});
db.sales.createIndex({status: 1, createdAt: -1});
db.sales.createIndex({userId: 1, createdAt: -1});

// Product queries
db.products.createIndex({sku: 1});  // Unique lookups
db.products.createIndex({category: 1});
db.products.createIndex({status: 1});

// User queries
db.users.createIndex({email: 1}, {unique: true});
db.users.createIndex({createdAt: -1});

// Audit logs
db.auditlogs.createIndex({ownerId: 1, createdAt: -1});
db.auditlogs.createIndex({actor: 1});
```

**Monitor Index Usage:**

```javascript
// Check index stats
db.collection.aggregate([
  { $indexStats: {} }
])

// Example output:
// {
//   "name": "sku_1",
//   "key": {"sku": 1},
//   "accesses": {
//     "ops": 1523,          // Operations using this index
//     "since": ISODate()
//   }
// }

// Remove indexes with ops: 0 (unused)
db.collection.dropIndex("unused_index_name");
```

### Database Cleanup

**Daily Cleanup Script:**

```javascript
// Run this daily via MongoDB scheduled job or cron
// Remove expired data

// 1. Delete expired tokens
db.logintotps.deleteMany({expiresAt: {$lt: new Date()}});
db.emailverifications.deleteMany({expiresAt: {$lt: new Date()}});

// 2. Archive old audit logs (keep 30 days)
db.auditlogs.deleteMany({
  createdAt: {$lt: new Date(Date.now() - 30*24*60*60*1000)}
});

// 3. Clean up temp data
db.forecastdatasets.deleteMany({
  expiresAt: {$lt: new Date()}
});
```

**Monthly Optimization:**

```bash
# Rebuild indexes for optimal performance
mongosh "connection_string"
use finstock
db.products.reIndex();
db.sales.reIndex();
db.users.reIndex();
```

---

## Dependency & Version Management

### Node.js Version Management

**Check Current Version:**
```bash
node --version  # v18.14.2
npm --version   # 9.5.0
```

**Upgrade Node.js:**

**Using nvm (Recommended):**
```bash
# Install nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash

# List available versions
nvm list-remote

# Install LTS
nvm install 20

# Switch version
nvm use 20

# Set default
nvm alias default 20
```

**Direct Update:**
- Windows: Download from https://nodejs.org/
- macOS: `brew upgrade node`
- Linux: Follow distribution-specific guide

### npm Package Management

**Update All (Patch & Minor):**
```bash
npm update
npm install
npm test  # Verify compatibility
git add package-lock.json
git commit -m "deps: update dependencies"
```

**Update Specific Package:**
```bash
npm install express@latest
npm test
```

**Use npm Audit:**
```bash
npm audit              # List vulnerabilities
npm audit fix          # Fix automatically
npm audit fix --force  # Fix even if breaking
```

### Python Version Management

**Check Current Version:**
```bash
python --version
```

**Upgrade Python:**
```bash
# Windows: Download from python.org
# macOS: brew upgrade python@3.11
# Linux: apt-get install python3.11

# Or use pyenv (multi-version tool)
pyenv versions
pyenv install 3.11.0
pyenv local 3.11.0
```

**Update Virtual Environment:**
```bash
cd server/ai

# Upgrade pip
pip install --upgrade pip

# Update requirements
pip install -r requirements.txt --upgrade

# Or update specific package
pip install pandas --upgrade

# Save new versions
pip freeze > requirements.txt
```

---

## Security Updates

### Critical vs. Non-Critical

**Critical (Fix Within 24 Hours):**
- RCE (Remote Code Execution)
- SQL/NoSQL injection
- Authentication bypass
- Data exposure
- Cryptographic failures

**High (Fix Within 1 Week):**
- Access violations
- API bypass
- Privilege escalation

**Medium (Fix Within 1 Month):**
- Information leaks
- Denial of service

**Low (Fix During Regular Updates):**
- Code quality
- Performance issues

### Emergency Patching

**If Critical Vulnerability Found:**
```bash
# 1. Check severity
npm audit | grep "high\|critical"

# 2. Apply fix
npm audit fix --force

# 3. Test immediately
npm test

# 4. Deploy to production
git add package-lock.json
git commit -m "SECURITY: Apply critical patch for [CVE-XXXX]"
git push
# Trigger deployment pipeline

# 5. Notify users if data exposed
# Send announcement email or in-app notification
```

### Security Header Maintenance

**Current Headers (check quarterly):**
```bash
curl -I https://yourdomain.com | grep -i "Security\|Strict\|X-"

# Should see:
# Strict-Transport-Security: max-age=31536000; includeSubDomains
# X-Content-Type-Options: nosniff
# X-Frame-Options: DENY
# Content-Security-Policy: ...
```

**Update HSTS Duration (annually):**
```javascript
// In server.js
res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');  // 2 years
```

---

## Performance Optimization

### Monthly Performance Review

**Collect Metrics:**
```bash
# Using pm2
pm2 web           # Starts web dashboard on 9615
# Visit: http://localhost:9615

# Or using curl
curl http://localhost:9615/api/system

# Extract key metrics:
# - Memory usage trend
# - CPU usage trend
# - Request rate
# - Error rate
```

**Response Time Analysis:**
```bash
# Capture APM data (if using New Relic, DataDog, etc.)
# Or use curl for manual testing:

time curl http://localhost:5000/api/products
time curl "http://localhost:5000/api/reports/sales?startDate=2026-01-01&endDate=2026-02-19"

# Compare with previous month
# Document results in PERFORMANCE.log
```

### Query Optimization

**Identify Slow Queries:**
```bash
mongosh "connection_string"
use finstock

# Enable profiling
db.setProfilingLevel(1, {slowms: 100})

# Run queries under test
# View slow queries
db.system.profile.find({millis: {$gt: 100}}).sort({millis: -1})

# Example finding: sales query taking 500ms
# Cause: Missing index on status
# Fix: db.sales.createIndex({status: 1})

# Disable profiling after analysis
db.setProfilingLevel(0)
```

**Document Query Plans:**
```javascript
// Before optimization
db.sales.find({status: "completed"}).explain("executionStats")
// Output: COLLSCAN 10,000 documents

// After adding index
db.sales.createIndex({status: 1})
db.sales.find({status: "completed"}).explain("executionStats")
// Output: IXSCAN 1,000 documents (improvement!)
```

---

## AI Model Updates

### Monthly Model Retraining

**Purpose:** Improve forecast accuracy as new data collected

**Process:**
```bash
cd server/ai

# 1. Export latest sales data
mongosh "connection_string" <<EOF
use finstock
db.sales.find({}, {items: 1, createdAt: 1}).toArray()
> export data/sales_data.json
EOF

# 2. Retrain model
source venv/bin/activate
python global_forecast.py --retrain --data data/sales_data.json
# Generates: models/forecast_model_v2.pkl

# 3. Test on sample data
python -c "
import pickle
model = pickle.load(open('models/forecast_model_v2.pkl', 'rb'))
# Make predictions
predictions = model.predict([[5, 10, 15]])
print('Predictions:', predictions)
"

# 4. Compare accuracy
# v1_accuracy: 82%
# v2_accuracy: 85% ✓ (improved)

# 5. Deploy new model
mv models/forecast_model_current.pkl models/forecast_model_backup.pkl
mv models/forecast_model_v2.pkl models/forecast_model_current.pkl

# 6. Restart API
pm2 restart finstock-api
```

### Monitor Model Performance

**Weekly Accuracy Check:**
```bash
# Compare predictions vs actual sales

# Get last week predictions
db.forecastdatasets.find({
  createdAt: {$gte: new Date(Date.now() - 7*24*60*60*1000)}
})

# Get last week actual sales
db.sales.find({
  createdAt: {$gte: new Date(Date.now() - 7*24*60*60*1000)}
}).aggregate([
  {$group: {_id: "$items.productId", actual: {$sum: "$items.quantity"}}}
])

# Calculate MAPE (Mean Absolute Percentage Error)
# Target: < 20%
```

### Update Dependencies

```bash
cd server/ai

# Check outdated packages
pip list --outdated

# Update specific packages
pip install scikit-learn --upgrade
pip install pandas --upgrade

# Save new versions
pip freeze > requirements.txt

# Test model still works
python global_forecast.py --test
```

---

## Backup & Recovery

### Backup Plan (3-2-1 Rule)

**3 copies of data:**
- Production database
- Automated daily backup (Atlas)
- Manual weekly backup (local/S3)

**2 different media:**
- Cloud (MongoDB Atlas)
- On-premises/S3 (offsite)

**1 offsite copy:**
- S3 in different AWS region
- Or cloud backup service

### Weekly Full Backup

```bash
#!/bin/bash
# backup.sh - Run weekly via cron

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR=./backups/$TIMESTAMP

# MongoDB backup
mongodump --uri="$MONGODB_URI" --out=$BACKUP_DIR

# Compress
tar -czf ./backups/finstock_$TIMESTAMP.tar.gz $BACKUP_DIR

# Upload to S3
aws s3 cp ./backups/finstock_$TIMESTAMP.tar.gz \
  s3://your-backup-bucket/finstock/

# Cleanup local (keep 2 weeks)
find ./backups -type d -mtime +14 -exec rm -rf {} \;

# Send notification
echo "Backup completed: $TIMESTAMP" | mail -s "FinStock Backup" admin@example.com
```

**Schedule with Cron:**
```bash
# Run every Sunday at 2 AM
0 2 * * 0 /path/to/backup.sh
```

### Test Recovery Process (Quarterly)

```bash
# 1. Get latest backup archive
ls -lt ./backups | head -1

# 2. Restore to test database
mongorestore --uri="mongodb+srv://user:pass@test-cluster.mongodb.net/finstock_test" \
  ./backups/finstock_20260101_020000.tar.gz

# 3. Verify data integrity
mongosh "connection_string/finstock_test" <<EOF
db.sales.countDocuments()
db.products.countDocuments()
db.users.countDocuments()
EOF

# 4. Document results
# Date tested: 2026-02-19
# Backup date: 2026-02-15 (4 days old)
# Records restored:
#   - Sales: 1,245 ✓
#   - Products: 456 ✓
#   - Users: 23 ✓
# Status: PASSED
```

---

## Monitoring & Alerting

### Daily Health Checks

```bash
#!/bin/bash
# health-check.sh

# 1. API Health
API_STATUS=$(curl -s http://localhost:5000/api/health | jq -r .status)
[ "$API_STATUS" != "ok" ] && echo "ALERT: API down" && exit 1

# 2. Database connectivity
DB_PING=$(mongosh "connection_string" --eval "db.adminCommand('ping')")
[ "$DB_PING" != "ok" ] && echo "ALERT: DB down" && exit 1

# 3. Disk space
DISK_USAGE=$(df /data | awk 'NR==2 {print $5}' | sed 's/%//')
[ "$DISK_USAGE" -gt 85 ] && echo "ALERT: Disk > 85%"

# 4. Memory usage
MEM_USAGE=$(ps aux | grep "node server.js" | awk '{print $6}' | head -1)
[ "$MEM_USAGE" -gt 3000000 ] && echo "ALERT: Memory > 3GB"

echo "✓ All health checks passed"
```

**Run daily via cron:**
```bash
0 9 * * * /path/to/health-check.sh | mail -s "Daily Health Check" admin@example.com
```

### Uptime Monitoring

**Using Uptime Robot:**
1. Create account at https://uptimerobot.com/
2. Add monitor:
   - URL: https://yourdomain.com/api/health
   - Check interval: 5 minutes
   - Get alerts if down > 5 minutes

**Using New Relic:**
1. Install agent:
   ```bash
   npm install newrelic
   # Add to beginning of server.js:
   require('newrelic');
   ```
2. Set license key:
   ```env
   NEW_RELIC_LICENSE_KEY=your_key
   ```
3. View dashboard: https://one.newrelic.com/

---

## Feature Extensions

### Adding New Endpoints

**Example: Add Customer Management**

**1. Create Model:**
```javascript
// server/models/Customer.js
const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  ownerId: mongoose.Schema.Types.ObjectId,
  name: String,
  email: String,
  phone: String,
  address: String,
  createdAt: Date,
  updatedAt: Date
});

module.exports = mongoose.model('Customer', customerSchema);
```

**2. Create Routes:**
```javascript
// server/routes/customers.js
const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const {authenticateToken} = require('../middleware/auth');

router.get('/', authenticateToken, async (req, res) => {
  const customers = await Customer.find({ownerId: req.user.id});
  res.json({customers});
});

router.post('/', authenticateToken, async (req, res) => {
  const customer = new Customer({...req.body, ownerId: req.user.id});
  await customer.save();
  res.status(201).json({customer});
});

module.exports = router;
```

**3. Mount Routes:**
```javascript
// server/server.js
const customerRoutes = require('./routes/customers');
app.use('/api/customers', customerRoutes);
```

**4. Add Permission:**
```javascript
const permissionKeys = [
  // ... existing
  'customerManagement'
];
```

**5. Test & Deploy:**
```bash
npm test
git add .
git commit -m "feat: Add customer management endpoints"
git push
# Deploy to production
```

### Adding Admin Dashboard

**1. Create Admin Route:**
```javascript
// server/routes/admin.js
router.get('/dashboard', authenticateToken, requireAdmin, async (req, res) => {
  const stats = {
    totalUsers: await User.countDocuments(),
    totalSales: await Sale.countDocuments(),
    totalRevenue: await Sale.aggregate([
      {$group: {_id: null, total: {$sum: "$totalAmount"}}}
    ]),
    activeNow: pm2.list().length
  };
  res.json({stats});
});
```

**2. Create Admin Page (React):**
```jsx
// client/src/pages/admin/Dashboard.jsx
export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  
  useEffect(() => {
    api.get('/admin/dashboard')
      .then(data => setStats(data.stats));
  }, []);
  
  return <div>
    <h1>Admin Dashboard</h1>
    <p>Total Users: {stats?.totalUsers}</p>
    <p>Total Sales: {stats?.totalSales}</p>
  </div>;
}
```

**3. Add Route:**
```javascript
// client/src/App.jsx
import AdminDashboard from './pages/admin/Dashboard';
<Route path="/admin" element={<AdminDashboard />} roles={['admin']} />
```

### Database Migration Guide

**Add New Field to Product:**

```javascript
// 1. Create migration script
// server/migrations/add-expiry-notification.js
const mongoose = require('mongoose');

async function migrate() {
  const db = mongoose.connection;
  
  // Add new field with default value
  await db.collection('products').updateMany(
    {},
    {$set: {expiryNotificationDays: 30}}
  );
  
  console.log('Migration complete');
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});

// 2. Run migration
node server/migrations/add-expiry-notification.js

// 3. Update model
// products.js: Add expiryNotificationDays field

// 4. Deploy
npm test
git add .
git commit -m "db: Add expiryNotificationDays field"
git push
```

---

## Emergency Response

### System Down / Critical Incident

**Immediate Steps (< 5 min):**
```bash
# 1. Check status
pm2 status
curl http://localhost:5000/api/health

# 2. Check logs for errors
pm2 logs --lines 100 | grep ERROR

# 3. Restart service
pm2 restart finstock-api

# 4. Check again
curl http://localhost:5000/api/health
```

**If Still Down (5-15 min):**
```bash
# 1. Check resources
df -h              # Is disk full?
free -h            # Is memory low?
ps aux | grep node # Process running?

# 2. Check database
mongosh "connection_string" --eval "db.adminCommand('ping')"

# 3. Restart everything
pm2 stop all
pm2 start server.js
```

**If Still Critical (> 15 min):**
```bash
# 1. Switch to backup instance
# Move DNS/load balancer to backup server

# 2. Restore from backup
mongorestore --uri="..." ./backup_latest

# 3. Notify users
# Send email: "Scheduled maintenance in progress..."

# 4. Root cause analysis
# Review logs, database, disk space, memory
```

---

## Documentation

### Keep These Updated

- `DEPLOYMENT.md` - When infrastructure changes
- `API.md` - When adding new endpoints
- `SECURITY.md` - When adding auth features
- `MAINTENANCE.md` - When changing procedures (this file)

**Update Trigger:**
```bash
# Before deploying code
npm run build
npm test

# Before creating PR
npm run lint
npm run docs:generate

# Before merging
# Update relevant .md files
# Add entry to CHANGELOG.md
```

### Version Tracking

**CHANGELOG.md**
```markdown
## [1.2.0] - 2026-02-19

### Added
- Customer management module
- Advanced reporting dashboard
- Blockchain verification

### Fixed
- Fixed slowquery on sales report
- Fixed OTP email delivery issue

### Security
- Updated dependencies for CVE-XXXX
```

---

## Maintenance Checklist

### Monthly Checklist
- [ ] Dependencies updated & tested
- [ ] Security audit completed
- [ ] Database maintenance (indexes, cleanup)
- [ ] Backup verified (tested restore)
- [ ] Performance metrics reviewed
- [ ] All logs reviewed for errors
- [ ] SSL certificates checked (if not auto-renewal)
- [ ] AI model retrained & tested
- [ ] Documentation updated

### Quarterly Checklist
- [ ] Disaster recovery drill (full restore test)
- [ ] Security penetration test (or 3rd party audit)
- [ ] Load testing performed
- [ ] Database optimization review
- [ ] Architecture review for scalability
- [ ] Compliance audit (GDPR, etc.)

### Yearly Checklist
- [ ] Major version upgrades planned
- [ ] Infrastructure cost review
- [ ] Vendor contract renewals
- [ ] Security training for team
- [ ] Complete system audit
