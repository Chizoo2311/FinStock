const xss = require('xss');

const SKIP_KEYS = new Set([
  'password',
  'confirmPassword',
  'currentPassword',
  'newPassword',
  'otp',
  'otpCode'
]);

const sanitizeValue = (value) => {
  if (typeof value === 'string') {
    return xss(value, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] });
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    return sanitizeObject(value);
  }
  return value;
};

const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  const output = Array.isArray(obj) ? [] : {};
  Object.keys(obj).forEach((key) => {
    if (SKIP_KEYS.has(key)) {
      output[key] = obj[key];
    } else {
      output[key] = sanitizeValue(obj[key]);
    }
  });
  return output;
};

const sanitizeRequest = (req, res, next) => {
  if (req.body) req.body = sanitizeObject(req.body);
  if (req.query) req.query = sanitizeObject(req.query);
  if (req.params) req.params = sanitizeObject(req.params);
  next();
};

module.exports = {
  sanitizeRequest
};
