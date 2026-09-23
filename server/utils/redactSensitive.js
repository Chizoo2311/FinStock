const sensitiveKey = /password|passwd|secret|token|authorization|cookie|credential|apikey|privatekey|mongouri|mongodburi|smtpuser|smtppass|^otp$|^resetcode$/i;

const redactText = (value) => value
  .replace(/\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql):\/\/[^\s"'<>]+/gi, '[REDACTED CONNECTION STRING]')
  .replace(/\bBearer\s+[^\s"'<>]+/gi, 'Bearer [REDACTED]')
  .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED TOKEN]')
  .replace(/((?:password|secret|token|api[_-]?key|otp|authorization|cookie)[\w-]*\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s&,;]+)/gi, '$1[REDACTED]');

const redactSensitive = (value, seen = new WeakSet()) => {
  if (typeof value === 'string') {
    try { return JSON.stringify(redactSensitive(JSON.parse(value), seen)); } catch { return redactText(value); }
  }
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  try {
    if (typeof value.toJSON === 'function') return redactSensitive(value.toJSON(), seen);
    if (Array.isArray(value)) return value.map((item) => redactSensitive(item, seen));
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key, sensitiveKey.test(key.replace(/[_-]/g, '')) ? '[REDACTED]' : redactSensitive(item, seen)
    ]));
  } finally { seen.delete(value); }
};

module.exports = { redactSensitive };
