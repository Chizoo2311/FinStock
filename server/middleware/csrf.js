const crypto = require('crypto');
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
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token)) return false;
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


module.exports = { csrfProtection };
