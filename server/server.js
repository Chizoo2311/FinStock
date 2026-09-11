// server.js - Main API Server
const fs = require('fs');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const crypto = require('crypto');
const winston = require('winston');
const path = require('path');
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
}

// Import utilities
const { validateEnv } = require('./utils/env');
validateEnv();

const { authenticateToken } = require('./middleware/auth');
const { sanitizeRequest } = require('./utils/sanitize');
const { logSuspicious } = require('./utils/suspicious');

// Import controllers
const csrfController = require('./controllers/csrfController');

// Import all routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const productRoutes = require('./routes/products');
const stockMovementRoutes = require('./routes/stockMovements');
const supplierRoutes = require('./routes/suppliers');
const salesRoutes = require('./routes/sales');
const inventoryReportRoutes = require('./routes/inventoryReports');
const cashRoutes = require('./routes/cash');
const settingsRoutes = require('./routes/settings');
const procurementRoutes = require('./routes/procurement');
const auditLogRoutes = require('./routes/auditLog');
const insightsRoutes = require('./routes/insights'); // ✅ Added AI Insights route
const notificationRoutes = require('./routes/notifications');

const app = express();
let isDatabaseReady = false;

app.set('trust proxy', 1);
app.disable('x-powered-by');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is required');
}
if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI is required');
}

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()]
});

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const getOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const getWebSocketOrigin = (value) => {
  try {
    const url = new URL(value);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.origin;
  } catch {
    return null;
  }
};

const buildCspDirectives = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const connectSrc = new Set(["'self'"]);
  const normalizedClientOrigin = getOrigin(clientOrigin);
  const normalizedClientWsOrigin = getWebSocketOrigin(clientOrigin);
  const scriptSrc = ["'self'"];

  if (normalizedClientOrigin) {
    connectSrc.add(normalizedClientOrigin);
  }

  if (normalizedClientWsOrigin) {
    connectSrc.add(normalizedClientWsOrigin);
  }

  // Add the server's own API endpoint to allow client connections from different ports
  const serverPort = process.env.PORT || 5000;
  const serverProtocol = process.env.ENFORCE_HTTPS === 'true' ? 'https' : 'http';
  const serverHost = normalizedClientOrigin ? new URL(normalizedClientOrigin).hostname : 'localhost';
  connectSrc.add(`${serverProtocol}://${serverHost}:${serverPort}`);

  if (!isProduction) {
    // Vite React Fast Refresh injects an inline preamble during development.
    scriptSrc.push("'unsafe-inline'");
  }

  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    fontSrc: ["'self'", 'data:'],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    objectSrc: ["'none'"],
    scriptSrc,
    styleSrc: ["'self'", "'unsafe-inline'"],
    connectSrc: [...connectSrc],
    workerSrc: ["'self'", 'blob:']
  };
};

// ===== MIDDLEWARE =====
app.use(helmet({
  contentSecurityPolicy: {
    directives: buildCspDirectives()
  },
  crossOriginEmbedderPolicy: false,
  frameguard: { action: 'deny' },
  noSniff: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

app.use(cors({
  origin: clientOrigin,
  credentials: true
}));
app.use(express.json({ limit: '15mb' }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(sanitizeRequest);

const globalLimiter = rateLimit({
  windowMs: Number(process.env.GLOBAL_RATE_LIMIT_WINDOW_MS || 60 * 1000),
  max: Number(process.env.GLOBAL_RATE_LIMIT_MAX || 300),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/health'
});
app.use('/api', globalLimiter);

const enforceHttps = (req, res, next) => {
  if (process.env.ENFORCE_HTTPS !== 'true') return next();
  if (req.secure) return next();
  if (req.method === 'GET' || req.method === 'HEAD') {
    return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  }
  return res.status(403).json({ message: 'HTTPS is required' });
};

const hsts = (req, res, next) => {
  if (process.env.ENABLE_HSTS !== 'true') return next();
  if (req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
};

app.use(enforceHttps);
app.use(hsts);

// ===== CSRF PROTECTION =====
const CSRF_COOKIE = 'csrf_token';
const CSRF_HEADER = 'x-csrf-token';

const createCsrfToken = () => {
  const nonce = crypto.randomBytes(32).toString('base64url');
  const signature = crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(nonce)
    .digest('base64url');
  return `${nonce}.${signature}`;
};

const verifyCsrfToken = (token) => {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, signature] = parts;
  const expected = crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(nonce)
    .digest('base64url');
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
};

const ensureCsrfCookie = (res, token) => {
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  });
};

const csrfProtection = (req, res, next) => {
  const method = req.method.toUpperCase();
  const isSafeMethod = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
  const cookieToken = req.cookies?.[CSRF_COOKIE];

  if (isSafeMethod) {
    if (!cookieToken || !verifyCsrfToken(cookieToken)) {
      const token = createCsrfToken();
      ensureCsrfCookie(res, token);
      req.csrfToken = () => token;
    } else {
      req.csrfToken = () => cookieToken;
    }
    return next();
  }

  const headerToken = req.get(CSRF_HEADER);
  if (!cookieToken || !headerToken || cookieToken !== headerToken || !verifyCsrfToken(headerToken)) {
    return res.status(403).json({ message: 'Invalid CSRF token' });
  }
  return next();
};

app.use(csrfProtection);

// CSRF Token Endpoint
app.get('/api/csrf-token', csrfController.getCsrfToken);

const normalizeMongoUri = (uri) => {
  if (!uri || !uri.startsWith('mongodb://')) return uri;
  return uri.replace(/^mongodb:\/\/localhost(?=[:/])/, 'mongodb://127.0.0.1');
};

// ===== DATABASE CONNECTION =====
mongoose.set('bufferCommands', false);

const connectToDatabase = async () => {
  const mongoUri = normalizeMongoUri(process.env.MONGODB_URI);
  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000),
    family: 4
  });
  isDatabaseReady = true;
  logger.info('MongoDB Connected');
  await warnIfTransactionsUnavailable();
};

// Purchase orders, receiving, sales, stock movements and replacements all wrap
// their writes in `session.withTransaction(...)` so inventory and cash can
// never be left half-written. That requires a replica set (or mongos) — on a
// standalone mongod every one of those writes fails with "Transaction numbers
// are only allowed on a replica set member or mongos" and the controllers
// correctly refuse with a 503. Surfacing it here means the operator finds out
// at boot instead of when a user clicks Create Purchase Order.
const warnIfTransactionsUnavailable = async () => {
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    const supportsTransactions = Boolean(hello.setName) || hello.msg === 'isdbgrid';
    if (supportsTransactions) return;
    logger.error(
      'MongoDB is running as a STANDALONE, so multi-document transactions are unavailable. ' +
      'Creating purchase orders, receiving stock, recording sales, stock movements and replacements ' +
      'will be refused with a 503 until this is fixed. Convert the server to a single-node replica ' +
      'set: add a "replication: replSetName: rs0" block to mongod.cfg, restart the MongoDB service, ' +
      'then run rs.initiate() once. See docs/mongodb-replica-set.md.'
    );
  } catch (err) {
    logger.warn(`Could not determine MongoDB transaction support: ${err.message}`);
  }
};

mongoose.connection.once('open', async () => {
  try {
    const collection = mongoose.connection.collection('auditlogs');
    const indexes = await collection.indexes();
    const seqIndex = indexes.find((idx) => idx.name === 'seq_1');
    if (seqIndex) {
      await collection.dropIndex('seq_1');
      console.log('Dropped obsolete auditlogs.seq_1 index');
    }
  } catch (err) {
    if (err?.codeName === 'NamespaceNotFound') return;
    console.warn('Audit log index cleanup skipped:', err.message);
  }

  try {
    const settingsCollection = mongoose.connection.collection('settings');
    const indexes = await settingsCollection.indexes();
    const obsoleteBusinessIdIndex = indexes.find((idx) => idx.name === 'businessId_1');
    if (obsoleteBusinessIdIndex) {
      await settingsCollection.dropIndex('businessId_1');
      console.log('Dropped obsolete settings.businessId_1 index');
    }
  } catch (err) {
    if (err?.codeName === 'NamespaceNotFound') return;
    console.warn('Settings index cleanup skipped:', err.message);
  }
});

// `disconnected`/`error` fire on ordinary transient blips (replica-set
// stepdown, brief network hiccups) that the MongoDB driver recovers from on
// its own. Previously only these two handlers existed, so `isDatabaseReady`
// latched to false permanently after the FIRST blip of a server's lifetime —
// every request after that returned 503 "Database unavailable" until the
// process was manually restarted, even though Mongo had long since
// reconnected. `connected`/`reconnected` must flip the flag back so the app
// recovers on its own once the driver does.
mongoose.connection.on('connected', () => {
  isDatabaseReady = true;
  logger.info('MongoDB connected');
});

mongoose.connection.on('reconnected', () => {
  isDatabaseReady = true;
  logger.info('MongoDB reconnected');
});

mongoose.connection.on('disconnected', () => {
  isDatabaseReady = false;
  logger.warn('MongoDB disconnected');
});

mongoose.connection.on('error', (err) => {
  isDatabaseReady = false;
  logger.error('MongoDB connection error', { message: err.message });
});

app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/csrf-token') return next();
  if (!isDatabaseReady) {
    return res.status(503).json({ message: 'Database unavailable. Try again shortly.' });
  }
  return next();
});

// ===== AUTHENTICATION ROUTES =====
// Rate limiters for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' },
  handler: (req, res) => {
    logSuspicious(req, 'auth_login', 'rate_limit_exceeded', {
      maxAttempts: 10,
      windowMs: 15 * 60 * 1000,
      email: req.body?.email || null
    });
    return res.status(429).json({ message: 'Too many attempts. Please try again later.' });
  },
  skip: (req) => req.path === '/api/auth/request-email-otp' || req.path === '/api/auth/request-login-otp'
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many OTP attempts. Please try again later.' }
});

app.use('/api/auth/login', authLimiter);
app.use([
  '/api/auth/request-email-otp',
  '/api/auth/request-login-otp',
  '/api/auth/verify-login-otp',
  '/api/auth/verify-email-otp',
  '/api/auth/forgot-password',
  '/api/auth/verify-otp',
  '/api/auth/reset-password'
], otpLimiter);

// Mount auth routes (handles all /api/auth/* endpoints)
app.use('/api/auth', authRoutes);

// Mount user routes (protected by authenticateToken)
app.use('/api/users', authenticateToken, userRoutes);

// ===== IMPORT MAILER =====
const { verifyMailer } = require('./utils/mailer');
verifyMailer();

// ===== APPLICATION ROUTES =====
// Product Routes
app.use('/api/products', productRoutes);

// Stock Movement Routes
app.use('/api/stock-movements', stockMovementRoutes);

// Supplier Routes
app.use('/api/suppliers', supplierRoutes);

// Sales Routes
app.use('/api/sales', salesRoutes);

// Inventory Reports Routes
app.use('/api/inventory-reports', inventoryReportRoutes);

// Cash Routes
app.use('/api/cash', cashRoutes);

// Settings Routes
app.use('/api/settings', settingsRoutes);

// Procurement Routes
app.use('/api/procurement', procurementRoutes);

// Audit Log Routes
app.use('/api/audit-log', auditLogRoutes);

// Insights Routes (Agentic AI)
app.use('/api/insights', insightsRoutes); // ✅ Added AI Insights endpoint

// User-specific, permission-aware operational notifications.
app.use('/api/notifications', notificationRoutes);

// Serve the built client in production so the app can be opened from one public URL.
const clientBuildDir = path.join(__dirname, '../client/dist');
const clientIndexFile = path.join(clientBuildDir, 'index.html');

if (fs.existsSync(clientIndexFile)) {
  app.use(express.static(clientBuildDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }

    if (req.path.startsWith('/assets/')) {
      return res.status(404).type('text/plain').send('Asset not found');
    }

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.sendFile(clientIndexFile);
  });
}

// ===== HEALTH CHECK =====
app.get('/api/health', (req, res) => {
  const dbStatus = isDatabaseReady ? 'connected' : 'disconnected';
  const status = isDatabaseReady ? 200 : 503;
  res.status(status).json({
    status: isDatabaseReady ? 'OK' : 'DEGRADED',
    message: 'Server is running',
    database: dbStatus
  });
});

// ===== CENTRALIZED ERROR HANDLER =====
app.use((err, req, res, next) => {
  logger.error('Request error', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';
  const message = isProd
    ? (status >= 500 ? 'Server error' : 'Request failed')
    : (status >= 500 ? 'Server error' : (err.message || 'Request failed'));
  res.status(status).json({ message });
});

// ===== SERVER STARTUP =====
const PORT = process.env.PORT || 5000;
const AUTO_SELECT_PORT = process.env.AUTO_SELECT_PORT !== 'false';

const listenWithFallback = (preferredPort) => new Promise((resolve, reject) => {
  const normalizedPort = Number(preferredPort) || 5000;
  let attemptedFallback = false;
  let server;

  const startListening = (portToUse) => {
    server = app.listen(portToUse, '0.0.0.0', () => {
      console.log(`Server running on port ${portToUse}`);
      resolve(server);
    });

    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' && AUTO_SELECT_PORT && !attemptedFallback && process.env.NODE_ENV !== 'production') {
        attemptedFallback = true;
        logger.warn('Preferred port is already in use. Retrying with a random available port.', {
          requestedPort: portToUse
        });
        startListening(0);
        return;
      }

      if (error.code === 'EADDRINUSE') {
        logger.error('Server failed to start because the port is already in use.', {
          port: portToUse,
          message: `Port ${portToUse} is already in use. Stop the existing process or change PORT in server/.env.`
        });
      }

      reject(error);
    });
  };

  startListening(normalizedPort);
});

const startServer = async () => {
  await connectToDatabase();
  return listenWithFallback(PORT);
};

if (require.main === module) {
  startServer().catch((err) => {
    logger.error('MongoDB Connection Error', { message: err.message, stack: err.stack });
    process.exit(1);
  });
}

module.exports = {
  app,
  startServer,
  connectToDatabase
};
