const REQUIRED_KEYS = [
  'JWT_SECRET',
  'MONGODB_URI'
];

const WEAK_JWT_SECRETS = new Set([
  'secret',
  'jwtsecret',
  'test',
  'test-secret',
  'dev-secret',
  'your-secret-key',
  'your-very-long-random-secret-key-at-least-32-chars',
  'your-super-secret-key-min-32-chars-change-in-prod'
]);

const validateJwtSecret = () => {
  const value = String(process.env.JWT_SECRET || '');
  if (process.env.NODE_ENV !== 'production') return;

  if (Buffer.byteLength(value, 'utf8') < 32) {
    throw new Error('Production JWT_SECRET must be at least 32 bytes');
  }

  const normalized = value.trim().toLowerCase();
  if (WEAK_JWT_SECRETS.has(normalized) || /^(changeme|password|secret|jwt|finstock)[\w!@#$%^&*.-]*$/i.test(value)) {
    throw new Error('Production JWT_SECRET must be a unique high-entropy secret');
  }
};

const validateEnv = () => {
  const missing = REQUIRED_KEYS.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
  validateJwtSecret();
  if (process.env.NODE_ENV === 'production') {
    let origin;
    try { origin = new URL(process.env.CLIENT_ORIGIN); } catch { /* Reject below. */ }
    if (!origin || origin.protocol !== 'https:' || origin.username || origin.password
      || origin.pathname !== '/' || origin.search || origin.hash) {
      throw new Error('Production CLIENT_ORIGIN must be an explicit HTTPS origin');
    }
    if (process.env.ENFORCE_HTTPS !== 'true' || process.env.ENABLE_HSTS !== 'true') {
      throw new Error('Production requires ENFORCE_HTTPS=true and ENABLE_HSTS=true');
    }
  }
};

module.exports = {
  validateEnv,
  validateJwtSecret
};
