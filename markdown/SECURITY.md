# Security Documentation

## Table of Contents
1. [Authentication & Access Control](#authentication--access-control)
2. [Data Encryption](#data-encryption)
3. [Backup Procedures](#backup-procedures)
4. [Blockchain Integration](#blockchain-integration)
5. [AI Data Handling](#ai-data-handling)
6. [Trust Boundaries & Security Model](#trust-boundaries--security-model)

---

## Authentication & Access Control

### User Roles & Permissions

FinStock implements a **role-based access control (RBAC)** system with the following roles:

| Role | Description | Permissions |
|------|-------------|-------------|
| **Admin** | Full system access (owner or admin) | All 13 permissions |
| **Employee** | Staff with limited permissions | Assigned per user |
| **Staff** | Mapped to employee role | Limited dashboard access |

### Permission Keys
```javascript
[
  'dashboard',
  'productCatalog',
  'stockManagement',
  'inventoryStatus',
  'supplyProcurement',
  'inventoryReports',
  'pointOfSale',
  'transactions',
  'returnsRefunds',
  'paymentsCash',
  'salesReports',
  'userManagement',
  'settings'
]
```

### Authentication Flow

#### 1. **Registration**
- User creates business account with strong password (8+ chars, uppercase, lowercase, number, symbol)
- Password hashed with bcryptjs (salt rounds: 10)
- Email verification via OTP required
- JWT token issued upon success (7-day expiry)

#### 2. **Login**
- Rate limited: **10 attempts per 15 minutes**
- Email + Password validation
- Generic error messages for both invalid email/password
- **MFA enforcement** (configurable):
  - `MFA_ENFORCE_OWNER=true` (default): Owners must verify OTP
  - `MFA_ENFORCE_ALL=true`: All users require OTP
- Session stored in JWT token + Redis blacklist

#### 3. **Logout**
- Token added to Redis blacklist (TTL: 7 days or until expiry)
- Fallback in-memory Map if Redis unavailable
- Prevents token reuse

### Password Policy

**Requirements:**
- Minimum length: 8 characters
- Must contain: uppercase, lowercase, number, symbol
- Validated on registration, password reset, employee creation

**Example validation (regex):**
```
/^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/
```

### Middleware Protection

**Endpoints require:**
- `authenticateToken` - JWT validation
- `requireAdmin` - Admin-only access
- `requirePermission(key)` - Specific permission check

**Example:**
```javascript
app.post('/api/users', authenticateToken, requireAdmin, async (req, res) => {
  // Only authenticated admins can access
});
```

### Session Invalidation

- Logout blacklists token immediately
- Token still valid until Redis TTL expires (failsafe)
- Redis key format: `blacklist:{token}`
- In-memory fallback checks expiry on each request

---

## Data Encryption

### In Transit (TLS/SSL)

**Requirements:**
```env
ENFORCE_HTTPS=true           # Redirect HTTP to HTTPS
ENABLE_HSTS=true              # Enable HSTS header (1 year)
NODE_ENV=production           # Cookies set with secure flag
```

**HSTS Header:**
```
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

**MongoDB Connection:**
- Uses `mongodb+srv://` (SRV records with TLS)
- Add `tls=true` to connection string for explicit enforcement:
```
mongodb+srv://user:pass@cluster.mongodb.net/db?tls=true
```

### At Rest

**Password Storage:**
- Bcryptjs hashing with salt rounds: 10
- OTP codes hashed before storage
- No plaintext passwords in database

**Sensitive Fields:**
- Blockchain private keys: Encrypted via AWS KMS
- API tokens: Hashed before storage
- User tokens: Never stored (only blacklist metadata)

**MongoDB Encryption:**
- Enable MongoDB Atlas Encryption at Rest (Enterprise feature)
- Supports AWS KMS, Azure Key Vault, GCP Cloud KMS

---

## Backup Procedures

### Automated Backups (MongoDB Atlas)

**Recommended Configuration:**
1. **Frequency:** Daily snapshots
2. **Retention:** 30 days minimum (production)
3. **Location:** Atlas automated backup storage
4. **Type:** Full database snapshots + point-in-time restore

**Point-in-Time Restore:**
- Enabled automatically for M2+ clusters
- Stores 7 days of oplog for granular recovery

### Manual Backup Process

```bash
# Export database to JSON/CSV
mongodump --uri="mongodb+srv://user:pass@cluster.mongodb.net/finstock" \
  --out=./backup_$(date +%Y%m%d)

# Restore from backup
mongorestore --uri="mongodb+srv://user:pass@cluster.mongodb.net/finstock" \
  ./backup_20260219
```

### Backup Encryption

- All backups encrypted with database master key
- Store backup archives on secure S3 bucket with KMS encryption
- Enable S3 bucket versioning for recovery

---

## Blockchain Integration

### Tamper-Proof Transaction Logging

**Purpose:** Anchor sales transactions onto Ethereum blockchain (immutable ledger)

**Flow:**
1. **Sale Recorded:** Transaction saved to MongoDB
2. **Hash Generated:** SHA-256 hash of normalized sale data
3. **Blockchain Anchored:** Hash stored on smart contract (SalesAnchor.sol)
4. **Verification:** Query blockchain to verify integrity

### Smart Contract (SalesAnchor.sol)

**Key Functions:**
```solidity
function anchorSale(string saleId, bytes32 saleHash) → Stores sale hash
function getSaleHash(string saleId) → Retrieves anchored hash
event SaleAnchored → Emitted on successful anchor
```

**Configuration (.env):**
```env
BLOCKCHAIN_RPC_URL=http://127.0.0.1:7545
BLOCKCHAIN_CONTRACT_ADDRESS=0xb5136Eacd75aB6158485dc0255C809A03442b64A
BLOCKCHAIN_PRIVATE_KEY_ENC=[Encrypted via AWS KMS]
```

### Verification Process

1. Retrieve sale from MongoDB
2. Recompute SHA-256 hash
3. Query blockchain for stored hash
4. Compare hashes:
   - ✅ Match: Sale integrity verified
   - ❌ Mismatch: Alert tampering detected

### Private Key Management

- Encrypted with AWS KMS
- Never stored in plaintext
- Only decrypted at runtime for signing
- Rotated quarterly

---

## AI Data Handling

### Forecasting Data Privacy

**Data Collected:**
- Historical sales (quantities, dates, prices)
- Inventory levels
- Seasonal patterns

**Data NOT Collected:**
- Customer PII
- Payment information
- Employee records

### Data Retention

- Forecasting models trained on aggregated data only
- Raw sales data anonymized (saleId not exposed to AI)
- Predictions stored separately from source data
- Monthly purge of old forecast artifacts

### Model Security

**Forecast Limiter:**
```javascript
windowMs: 60 seconds
max: 5 requests per minute per user
```
- Prevents abuse/DoS attacks
- Rate limits per authenticated user

**Timeout Protection:**
```env
FORECAST_TIMEOUT_MS=15000  # 15 second timeout
FORECAST_MAX_ITEM_QTY=1000 # Max items per request
```

---

## Trust Boundaries & Security Model

### System Architecture

```
┌─────────────────────────────────────────────┐
│         Public Internet (Untrusted)         │
└────────────────┬────────────────────────────┘
                 │ HTTPS/TLS
                 ▼
┌─────────────────────────────────────────────┐
│    Express API Server (Trusted Zone 1)      │
│  ├─ Input Validation (express-validator)   │
│  ├─ XSS Protection (xss library)            │
│  ├─ NoSQL Injection Protection (sanitize)   │
│  ├─ CSRF Protection (custom tokens)         │
│  └─ Rate Limiting (express-rate-limit)      │
└────────────────┬────────────────────────────┘
                 │ MongoDB Protocol
                 ▼
┌─────────────────────────────────────────────┐
│   MongoDB Database (Trusted Zone 2)         │
│  ├─ TLS Connections Only                    │
│  ├─ Encryption at Rest                      │
│  ├─ Automated Backups (daily)               │
│  └─ Audit Logging (all operations)          │
└─────────────────────────────────────────────┘
                 │
        ┌────────┴────────┐
        ▼                 ▼
   ┌─────────┐      ┌──────────────┐
   │ Blockchain   │ AI Forecasting │
   │ (Immutable)  │ (Sandboxed)    │
   └─────────┘      └──────────────┘
```

### Threat Model

| Threat | Mitigation |
|--------|-----------|
| **Brute Force Login** | Rate limit (10/15min), Account lockout |
| **Password Cracking** | Bcryptjs hashing, Strong policy |
| **Session Hijacking** | JWT validation, Token blacklist, HTTPS only |
| **XSS Attacks** | HTML sanitization, Content-Type headers |
| **NoSQL Injection** | Input sanitization, express-mongo-sanitize |
| **CSRF** | HMAC-based CSRF tokens, SameSite cookies |
| **Data Tampering** | Blockchain anchor, Audit logs, Hash verification |
| **Unauthorized Access** | RBAC, Permission checks, Admin audit |
| **Database Breach** | Encryption at rest, Access controls, Backups |

### External Service Boundaries

**Redis (Optional):**
- Not publicly exposed
- Local network access only
- Password-protected connections

**Blockchain (Ethereum):**
- Public network interaction
- Cryptographic signing for trust
- Read-only queries verified locally

**Email (SMTP):**
- Credentials stored in .env (never in code)
- TLS connection for sending
- Rate limited (5 OTP/15min)

---

## OWASP Top 10 Security Controls

FinStock is designed to mitigate **OWASP Top 10 (2021)** vulnerabilities:

### 1. **Broken Access Control** ✅
**Risk:** Users access unauthorized resources (horizontal/vertical privilege escalation)

**FinStock Mitigations:**
- Role-Based Access Control (RBAC) with 13 permission keys
- `requireAdmin`, `requirePermission()`, `requireAnyPermission()` middleware
- Effective user ID resolution prevents employee→owner impersonation
- Audit logging captures all permission changes
- Employee→Owner scoping prevents cross-tenant data access

**Implementation:**
```javascript
// Only authenticated users with specific permission
router.post('/api/products', authenticateToken, requirePermission('productCatalog'), handler);

// Admin-only endpoint
router.delete('/api/users/:id', authenticateToken, requireAdmin, handler);
```

**References:**
- [auth.js](server/middleware/auth.js) - Permission middleware
- [SECURITY.md](SECURITY.md#L16-L35) - RBAC configuration

---

### 2. **Cryptographic Failures** ✅
**Risk:** Sensitive data exposure (passwords, keys, PII in transit/at rest)

**FinStock Mitigations:**
- **Transit:** HTTPS/TLS enforced (`ENFORCE_HTTPS=true`, `ENABLE_HSTS=true`)
- **At Rest:** bcryptjs (10 rounds) for passwords, MongoDB encryption support
- **Keys:** AWS KMS encryption for blockchain private keys
- **Secrets:** .env file isolation, never committed to git
- **Token Storage:** JWT tokens never persisted; only blacklist TTL stored in Redis

**Configuration (.env):**
```env
ENFORCE_HTTPS=true
ENABLE_HSTS=true
BLOCKCHAIN_PRIVATE_KEY_ENC=kms://aws-arn
```

**HSTS Header:**
```
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

**References:**
- [Data Encryption](SECURITY.md#L104-L130) - Detailed encryption strategy
- [Blockchain Private Key Management](SECURITY.md#L248-L255)

---

### 3. **Injection** ✅
**Risk:** Untrusted data executes as code (SQL, NoSQL, OS injection)

**FinStock Mitigations:**
- **SQL Injection:** Mongoose ORM with parameterized queries (no raw SQL)
- **NoSQL Injection:** `express-mongo-sanitize` library + input sanitization
- **XSS Injection:** `xss` library with context-aware HTML escaping
- **OS Injection:** No shell execution; all operations through Node.js APIs

**Example Prevention:**
```javascript
// ✅ Safe: Parameterized query via Mongoose
const user = await User.findOne({ email: user_input });

// ❌ Vulnerable: Raw query with user input
const user = await User.findOne({ $where: `this.email === '${user_input}'` });
```

**Validation Example:**
```javascript
// Zod schema validation before query
const querySchema = z.object({
  search: z.string().max(100),
  status: z.enum(['active', 'inactive'])
});
const result = querySchema.safeParse(req.query);
```

**References:**
- [Injection Protection](SECURITY.md#L2) - Category 2: Input Validation
- [sanitize.js](server/utils/sanitize.js) - XSS protection utility

---

### 4. **Insecure Design** ✅
**Risk:** Missing or inadequate security controls in system design

**FinStock Mitigations:**
- **Threat Modeling:** STRIDE threat model documented with mitigations
- **Data Flow Diagram:** Trust boundaries clearly defined
- **Security by Default:** 
  - Secure JWT expiry (7 days)
  - Mandatory authentication on endpoints
  - Default RBAC (least privilege)
  - Audit logging on all operations
- **Rate Limiting:** Prevents brute force, DoS attacks
  - Login: 10 attempts/15 minutes
  - OTP: 5 attempts/15 minutes
  - Forecast: 5 requests/minute per user

**Threat Matrix:**
| Threat | Impact | Mitigation | Status |
|--------|--------|-----------|--------|
| Brute Force Login | High | Rate limit + account lockout | ✅ |
| Session Hijacking | High | JWT validation + HTTPS | ✅ |
| XSS Injection | Medium | HTML sanitization | ✅ |
| CSRF | Medium | HMAC tokens + SameSite | ✅ |
| Data Tampering | High | Blockchain anchor + audit logs | ✅ |

**References:**
- [Threat Model](SECURITY.md#L265-L306) - Complete threat analysis
- [Rate Limiting](server/utils/forecastLimiter.js)

---

### 5. **Broken Authentication** ✅
**Risk:** Weakly implemented authentication (weak passwords, session fixation, MFA bypass)

**FinStock Mitigations:**
- **Strong Password Policy:** 8+ chars, uppercase, lowercase, number, symbol
- **Password Hashing:** bcryptjs with 10 salt rounds, never plaintext
- **Session Security:**
  - JWT tokens with 7-day expiry
  - Token blacklist on logout (Redis + fallback in-memory)
  - HTTP-only, secure, SameSite cookies
- **MFA:** OTP via email with:
  - Rate limiting (5 attempts/15 min)
  - 6-digit codes hashed before storage
  - Expiry after first use
- **Generic Error Messages:** "Invalid email or password" (no user enumeration)

**Password Validation:**
```javascript
const isStrongPassword = (str) => {
  const lengthOk = str.length >= 8;
  const upper = /[A-Z]/.test(str);
  const lower = /[a-z]/.test(str);
  const number = /[0-9]/.test(str);
  const symbol = /[^A-Za-z0-9]/.test(str);
  return lengthOk && upper && lower && number && symbol;
};
```

**References:**
- [Authentication Flow](SECURITY.md#L42-L70) - Registration, login, logout
- [MFA Configuration](SECURITY.md#L63-L70) - Configurable enforcement
- [Session Invalidation](SECURITY.md#L77-L86) - Logout & blacklist

---

### 6. **Sensitive Data Exposure** ✅
**Risk:** Unencrypted or inadequately protected sensitive information

**FinStock Mitigations:**
- **PII Protection:** 
  - Customer data not exposed to AI models
  - Payment details encrypted before storage
  - User passwords hashed (never plaintext)
- **Audit Trail:** Complete logging of data access for compliance
- **Data Retention:** Monthly purge of old forecast artifacts
- **Backup Encryption:** Atlas backups encrypted with master key
- **Field-Level Encryption:** Supported via MongoDB TDE

**Data Handling:**
```javascript
// ✅ Safe: Sensitive fields excluded
User.select('-password'); // Password excluded from queries
Sale.select('-cardNumber'); // Card number excluded

// ❌ Unsafe: Sensitive data in response
res.json(user); // Returns plaintext password
```

**References:**
- [Data Encryption](SECURITY.md#L104-L130) - In-transit & at-rest protection
- [AI Data Handling](SECURITY.md#L232-L260) - PII anonymization

---

### 7. **Identification & Authentication Failures** ✅
**Risk:** Session management vulnerabilities (weak tokens, fixation, hijacking)

**FinStock Mitigations:**
- **Strong Tokens:** JWT with:
  - Cryptographic signing (HS256 algorithm)
  - 7-day expiry (short lifetime)
  - Refresh token mechanism
  - Blacklist on logout
- **Session Protection:**
  - HTTP-only cookies prevent XSS token theft
  - Secure flag prevents HTTP transmission
  - SameSite=Strict prevents CSRF
  - Token bound to user ID (no fixation)
- **Concurrent Session Handling:**
  - One active token per user (logout destroys old tokens)
  - Redis TTL prevents token reuse

**JWT Verification:**
```javascript
jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
  if (err) return res.status(403).json({ message: 'Invalid or expired token' });
  // Valid user authenticated
});
```

**References:**
- [Token Security](SECURITY.md#L65-L69) - JWT configuration & expiry
- [Logout/Inactivity](SECURITY.md#L70-L76) - Session termination

---

### 8. **Software & Data Integrity Failures** ✅
**Risk:** Insecure CI/CD, supply chain attacks, unverified packages

**FinStock Mitigations:**
- **Dependency Management:**
  - Locked versions via package-lock.json
  - Regular npm audit & updates
  - Trusted npm registry only
- **Code Integrity:**
  - Git commits signed (recommended)
  - Branch protection on main
  - Peer code review requirement
- **Supply Chain:**
  - No malicious scripts in postinstall
  - Verified packages only (npm security audit)
  - Monthly dependency scanning

**Recommendations:**
```bash
# Audit dependencies
npm audit

# Update patched vulnerabilities
npm audit fix

# Lock critical dependencies
npm ci  # Use package-lock.json
```

**References:**
- [package.json](server/package.json) - Trusted dependencies (bcryptjs, mongoose, jwt, etc.)
- [DEPLOYMENT.md](DEPLOYMENT.md) - Production deployment best practices

---

### 9. **Logging & Monitoring Failures** ✅
**Risk:** Insufficient logging of security events, undetected attacks

**FinStock Mitigations:**
- **Complete Audit Logging:**
  - All data modifications logged with timestamp/actor
  - Failed authentication attempts logged
  - Permission changes tracked
  - Suspicious activity flagged ([suspicious.js](server/utils/suspicious.js))
- **Centralized Logging:**
  - Winston logger for structured logging
  - Audit table in MongoDB for query audits
  - Real-time alerts (configurable)
- **Monitoring Recommendations:**
  - Alert on multiple failed login attempts
  - Alert on permission escalation
  - Alert on mass data exports
  - Daily audit log review

**Audit Log Example:**
```javascript
{
  "ownerId": "user123",
  "actorId": "admin456",
  "actor": "admin@finstock.com",
  "entity": "Product",
  "action": "DELETE",
  "details": "{\"productId\":\"prod789\",\"reason\":\"discontinued\"}",
  "createdAt": "2026-02-19T10:30:00Z"
}
```

**References:**
- [Audit Logging](SECURITY.md#L193-L202) - Full audit trail documentation
- [auditLog.js](server/utils/auditLog.js) - Logging implementation

---

### 10. **Server-Side Request Forgery (SSRF)** ✅
**Risk:** Server makes unintended requests to internal/external resources

**FinStock Mitigations:**
- **No Direct URLs to Internals:**
  - Redis only accessible internally (no exposed URLs)
  - MongoDB connection string never exposed
  - Blockchain RPC URL validated
- **Blockchain Request Validation:**
  - Contract address whitelisted
  - RPC URL validated before use
  - Response validation before processing
- **Email Service:**
  - SMTP credentials in .env (not user-controlled)
  - TLS connection enforced
  - Rate limited (5 OTP/15 min)
- **Webhook Validation (if used):**
  - Signature verification
  - IP whitelist
  - Timeout limits

**Example:** Blockchain RPC validation
```javascript
const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
if (!rpcUrl.startsWith('http://localhost') && !rpcUrl.startsWith('https://')) {
  throw new BlockchainConfigError('Invalid RPC URL');
}
// Safe to use after validation
```

**References:**
- [Blockchain Integration](SECURITY.md#L209-L255) - RPC URL validation
- [External Service Boundaries](SECURITY.md#L350-L365) - External API security

---

## Security Checklist

- [ ] HTTPS enabled in production (`ENFORCE_HTTPS=true`)
- [ ] HSTS enabled (`ENABLE_HSTS=true`)
- [ ] JWT_SECRET rotated every 90 days
- [ ] MFA enforced for admin accounts (`MFA_ENFORCE_OWNER=true`)
- [ ] MongoDB backups automated (daily)
- [ ] Audit logs reviewed weekly
- [ ] Dependencies updated monthly
- [ ] Penetration testing quarterly
- [ ] Blockchain private key in AWS KMS
- [ ] Sensitive .env values never committed to git
