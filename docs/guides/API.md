# API Documentation

## Table of Contents
1. [Base URL & Authentication](#base-url--authentication)
2. [Authentication Endpoints](#authentication-endpoints)
3. [Product Management](#product-management)
4. [Sales Management](#sales-management)
5. [Inventory Management](#inventory-management)
6. [Reporting](#reporting)
7. [User Management](#user-management)
8. [Error Handling](#error-handling)

---

## Base URL & Authentication

**Base URL:** `http://localhost:5000/api` (development) or `https://yourdomain.com/api` (production)

### Authentication Requirements

Most endpoints require a valid JWT token in one of these formats:

**Option 1: Authorization Header**
```
Authorization: Bearer YOUR_JWT_TOKEN
```

**Option 2: Cookie**
```
Cookie: token=YOUR_JWT_TOKEN
```

### Getting a Token

1. **Register:**
   ```bash
   POST /api/auth/register
   ```
   
2. **Login:**
   ```bash
   POST /api/auth/login
   ```
   
3. Token automatically set in response and cookie

### Token Expiry

- **Duration:** 7 days
- **Renewal:** Login again after expiry
- **Blacklist:** Destroyed on logout

---

## Authentication Endpoints

### Register User

```http
POST /api/auth/register
Content-Type: application/json
```

**Request Body:**
```json
{
  "businessName": "ABC Hardware",
  "businessType": "Retail",
  "businessAddress": "123 Main St",
  "contactNumber": "555-1234",
  "businessEmail": "business@example.com",
  "fullName": "John Owner",
  "ownerContactNumber": "555-5678",
  "ownerEmailAddress": "john@example.com",
  "password": "SecurePass123!",
  "confirmPassword": "SecurePass123!"
}
```

**Validation Rules:**
- `password`: Min 8 chars, uppercase, lowercase, number, symbol
- `businessEmail`, `ownerEmailAddress`: Valid email format
- `contactNumber`: Max 30 characters

**Response (201):**
```json
{
  "message": "User registered successfully",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "businessName": "ABC Hardware",
    "fullName": "John Owner",
    "email": "john@example.com",
    "role": "admin",
    "permissions": {
      "dashboard": true,
      "productCatalog": true,
      "stockManagement": true,
      "inventoryStatus": true,
      "supplyProcurement": true,
      "inventoryReports": true,
      "pointOfSale": true,
      "transactions": true,
      "returnsRefunds": true,
      "paymentsCash": true,
      "salesReports": true,
      "userManagement": true,
      "settings": true
    }
  }
}
```

**Error (400):**
```json
{
  "message": "Validation error",
  "errors": {
    "password": ["Password must be at least 8 characters and include upper, lower, number, and symbol"]
  }
}
```

---

### Login User

```http
POST /api/auth/login
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "SecurePass123!",
  "role": "admin"
}
```

**Response (202) - MFA Required:**
```json
{
  "message": "MFA required. OTP sent to your email.",
  "requiresMfa": true,
  "email": "john@example.com",
  "expiresAt": "2026-09-15T10:05:00.000Z",
  "expiresInSeconds": 300
}
```
Every active, email-verified account receives this response after valid primary credentials. The server sets a short-lived HttpOnly pending-login challenge; then use `/api/auth/verify-login-otp`.

**Error (401):**
```json
{
  "message": "Invalid email or password"
}
```

**Error (429) - Rate Limited:**
```json
{
  "message": "Too many attempts. Please try again later."
}
```

---

### Verify Login OTP

```http
POST /api/auth/verify-login-otp
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "john@example.com",
  "otp": "123456",
  "role": "admin"
}
```

**Response (200):**
```json
{
  "message": "Login successful",
  "user": {...}
}
```

Verification requires the pending-login challenge created by `/api/auth/login`. A normal access token is issued only after the OTP succeeds.

---

### Logout

```http
POST /api/auth/logout
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "message": "Logged out successfully"
}
```

---

### Change Password

```http
POST /api/auth/change-password
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewPass456!"
}
```

**Response (200):**
```json
{
  "message": "Password changed successfully"
}
```

---

### Forgot Password

```http
POST /api/auth/forgot-password
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "john@example.com"
}
```

**Response (200):**
```json
{
  "message": "Verification code sent.",
  "expiresAt": "2026-09-16T07:05:00.000Z",
  "expiresInSeconds": 300,
  "resendAvailableAt": "2026-09-16T07:00:30.000Z"
}
```

---

### Verify Password Reset Code

```http
POST /api/auth/verify-otp
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "john@example.com",
  "otp": "123456"
}
```

A successful response sets a short-lived, HttpOnly `password_reset_challenge` cookie tied to the verified reset record. This cookie, rather than client state or a repeated OTP value, authorizes the reset operation.

**Response (200):**
```json
{
  "message": "Verification code confirmed."
}
```

---

### Reset Password

```http
POST /api/auth/reset-password
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "john@example.com",
  "newPassword": "NewPass456!"
}
```

Requires the valid `password_reset_challenge` HttpOnly cookie issued by the verification step.

**Response (200):**
```json
{
  "message": "Password reset successful"
}
```

---

## Product Management

### List Products

```http
GET /api/products?category=Tiles&search=ceramic
Authorization: Bearer YOUR_JWT_TOKEN
```

**Query Parameters:**
- `category` (optional): Filter by category
- `search` (optional): Search by name
- `status` (optional): "active" or "inactive"

**Response (200):**
```json
{
  "products": [
    {
      "id": "507f1f77bcf86cd799439011",
      "name": "Ceramic Tile",
      "sku": "TILE-001",
      "category": "Tiles",
      "price": 25.99,
      "cost": 15.00,
      "stock": 150,
      "status": "active"
    }
  ]
}
```

---

### Create Product

```http
POST /api/products
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Ceramic Wall Tile",
  "sku": "TILE-001",
  "category": "Tiles",
  "description": "Premium ceramic tile",
  "brand": "CeramicCo",
  "cost": 15.00,
  "price": 25.99,
  "stock": 150,
  "batchNumber": "BATCH-001",
  "expiryDate": "2027-02-19"
}
```

**Response (201):**
```json
{
  "message": "Product created",
  "product": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Ceramic Wall Tile",
    "sku": "TILE-001",
    "price": 25.99,
    "stock": 150
  }
}
```

---

### Update Product

```http
PUT /api/products/:id
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "price": 27.99,
  "stock": 140
}
```

**Response (200):**
```json
{
  "message": "Product updated",
  "product": {...}
}
```

---

## Sales Management

### Create Sale

```http
POST /api/sales
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "items": [
    {
      "productId": "507f1f77bcf86cd799439011",
      "quantity": 5,
      "unitPrice": 25.99
    }
  ],
  "paymentMethod": "cash",
  "discount": 0,
  "status": "completed"
}
```

**Response (201):**
```json
{
  "message": "Sale created",
  "sale": {
    "id": "607f1f77bcf86cd799439012",
    "items": [...],
    "totalAmount": 129.95,
    "status": "completed",
    "createdAt": "2026-02-19T10:30:00Z"
  }
}
```

---

### Verify Sale Hash

```http
GET /api/sales/:saleId/verify
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "success": true,
  "verification": {
    "saleId": "607f1f77bcf86cd799439012",
    "saleHash": "0x3a4f...",
    "anchored": true,
    "match": true
  }
}
```

---

## Inventory Management

### Get Inventory Status

```http
GET /api/inventory/status
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "totalProducts": 245,
  "lowStockItems": 12,
  "outOfStock": 3,
  "totalValue": 45630.50,
  "items": [
    {
      "productId": "507f1f77bcf86cd799439011",
      "name": "Ceramic Tile",
      "sku": "TILE-001",
      "currentStock": 5,
      "minStock": 20,
      "status": "low"
    }
  ]
}
```

---

### Record Stock Movement

```http
POST /api/stock-movements
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "productId": "507f1f77bcf86cd799439011",
  "type": "adjustment",
  "quantity": 50,
  "reason": "Inventory count correction"
}
```

**Response (201):**
```json
{
  "message": "Stock movement recorded",
  "movement": {
    "id": "707f1f77bcf86cd799439013",
    "productId": "507f1f77bcf86cd799439011",
    "type": "adjustment",
    "quantity": 50,
    "timestamp": "2026-02-19T10:40:00Z"
  }
}
```

---

## Reporting

### Generate Sales Report

```http
GET /api/reports/sales?startDate=2026-01-01&endDate=2026-02-19
Authorization: Bearer YOUR_JWT_TOKEN
```

**Query Parameters:**
- `startDate` (required): YYYY-MM-DD format
- `endDate` (required): YYYY-MM-DD format

**Response (200):**
```json
{
  "report": {
    "period": "2026-01-01 to 2026-02-19",
    "totalSales": 85,
    "totalRevenue": 12450.75,
    "totalCost": 8320.50,
    "grossProfit": 4130.25,
    "averageOrderValue": 146.48,
    "topProducts": [...],
    "dailyBreakdown": [...]
  }
}
```

---

### Generate Inventory Report

```http
GET /api/reports/inventory
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "report": {
    "totalProducts": 245,
    "totalValue": 45630.50,
    "turnoverRate": 3.2,
    "slowMoving": [...],
    "byCategory": {...}
  }
}
```

---

### Sales Forecast

```http
POST /api/sales/forecast
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "productIds": ["507f1f77bcf86cd799439011"],
  "forecastDays": 30,
  "confidence": 0.95
}
```

**Response (200):**
```json
{
  "forecast": {
    "productId": "507f1f77bcf86cd799439011",
    "predictions": [
      {
        "date": "2026-02-20",
        "predictedQuantity": 8,
        "confidence": 0.95,
        "lowerBound": 5,
        "upperBound": 11
      }
    ]
  }
}
```

---

## User Management

### Create Staff Account

```http
POST /api/users
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

**Required Permission:** `userManagement`

**Request Body:**
```json
{
  "fullName": "Jane Employee",
  "email": "jane@example.com",
  "role": "employee",
  "password": "TempPass123!",
  "permissions": {
    "dashboard": true,
    "pointOfSale": true,
    "transactions": true
  }
}
```

**Response (201):**
```json
{
  "message": "User created",
  "user": {
    "id": "807f1f77bcf86cd799439014",
    "fullName": "Jane Employee",
    "email": "jane@example.com",
    "role": "employee"
  }
}
```

---

### List Users

```http
GET /api/users
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "users": [
    {
      "id": "807f1f77bcf86cd799439014",
      "fullName": "Jane Employee",
      "email": "jane@example.com",
      "role": "employee",
      "isActive": true
    }
  ]
}
```

---

### Get Audit Logs

```http
GET /api/audit-logs?limit=50&offset=0
Authorization: Bearer YOUR_JWT_TOKEN
```

**Response (200):**
```json
{
  "logs": [
    {
      "id": "907f1f77bcf86cd799439015",
      "actor": "john@example.com",
      "entity": "Sale",
      "action": "Create",
      "details": "{\"saleId\":\"607f1f77bcf86cd799439012\"}",
      "timestamp": "2026-02-19T10:30:00Z"
    }
  ],
  "total": 1245
}
```

---

## Error Handling

### Standard Error Response

```json
{
  "message": "Error description",
  "errors": {}
}
```

### Common HTTP Status Codes

| Code | Meaning | Example |
|------|---------|---------|
| **200** | Success | Product retrieved |
| **201** | Created | Sale created |
| **400** | Bad Request | Invalid input data |
| **401** | Unauthorized | Missing/invalid token |
| **403** | Forbidden | Insufficient permissions |
| **404** | Not Found | Product doesn't exist |
| **429** | Too Many Requests | Rate limit exceeded |
| **500** | Server Error | Internal error |

### Example Error: Invalid Input

```json
{
  "message": "Validation error",
  "errors": {
    "email": ["Invalid email format"],
    "password": ["Password must be at least 8 characters"]
  }
}
```

### Example Error: Unauthorized

```json
{
  "message": "Access token required"
}
```

### Example Error: Permission Denied

```json
{
  "message": "Access denied"
}
```

---

## CSRF Protection

### Get CSRF Token

```http
GET /api/csrf-token
```

**Response (200):**
```json
{
  "csrfToken": "AbC123...XyZ789"
}
```

### Using CSRF Token

Include in POST requests:
```
X-CSRF-Token: AbC123...XyZ789
```

---

## Rate Limiting

### Login Attempts
- **Limit:** 10 attempts per 15 minutes
- **Status:** 429 Too Many Requests

### OTP Requests
- **Limit:** 5 attempts per 15 minutes
- **Status:** 429 Too Many Requests

### Global API
- **Limit:** 300 requests per minute
- **Status:** 429 Too Many Requests

---

## Common Integration Examples

### Node.js/Fetch

```javascript
const response = await fetch('/api/auth/login', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken
  },
  credentials: 'include',
  body: JSON.stringify({
    email: 'user@example.com',
    password: 'SecurePass123!'
  })
});

const data = await response.json();
const token = data.user?.token;
```

### Authenticated Request

```javascript
const response = await fetch('/api/products', {
  method: 'GET',
  headers: {
    'Authorization': `Bearer ${token}`,
    'X-CSRF-Token': csrfToken
  },
  credentials: 'include'
});
```

---

## Testing with cURL

```bash
# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "SecurePass123!",
    "role": "admin"
  }' \
  -c cookies.txt

# Create Product (using saved token)
curl -X POST http://localhost:5000/api/products \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: YOUR_CSRF_TOKEN" \
  -d '{
    "name": "Ceramic Tile",
    "sku": "TILE-001",
    "price": 25.99
  }'
```
