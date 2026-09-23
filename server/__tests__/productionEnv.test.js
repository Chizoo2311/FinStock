const { validateEnv } = require('../utils/env');
const previousEnv = { ...process.env };
beforeEach(() => {
  process.env = { ...previousEnv, NODE_ENV: 'production', JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', MONGODB_URI: 'mongodb://test',
    CLIENT_ORIGIN: 'https://example.com', ENFORCE_HTTPS: 'true', ENABLE_HSTS: 'true' };
});
afterEach(() => { process.env = { ...previousEnv }; });
test('valid production configuration accepted', () => expect(validateEnv).not.toThrow());
test.each(['http://example.com', '*', '', 'https://example.com/path', 'https://user:pass@example.com'])('unsafe origin rejected: %s', origin => {
  process.env.CLIENT_ORIGIN = origin;
  expect(validateEnv).toThrow('CLIENT_ORIGIN');
});
test.each(['ENFORCE_HTTPS', 'ENABLE_HSTS'])('missing production protection rejected: %s', key => {
  delete process.env[key];
  expect(validateEnv).toThrow('Production requires');
});
test.each(['test', 'secret', 'your-secret-key', 'short-but-not-a-placeholder'])('weak production JWT secret rejected: %s', secret => {
  process.env.JWT_SECRET = secret;
  expect(validateEnv).toThrow('JWT_SECRET');
});
