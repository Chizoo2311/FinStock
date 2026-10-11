const trust = require('../utils/trustedDevices');

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);
const request = (value) => ({ cookies: value === undefined ? {} : { [trust.COOKIE]: value } });
const response = () => ({ cookie: jest.fn(), clearCookie: jest.fn() });

test('trusting a second account keeps the first account trusted in the same browser', () => {
  const res = response();
  trust.setTrustCookie(res, B, new Date(Date.now() + trust.TRUST_MS), request(A));
  expect(res.cookie.mock.calls[0][1]).toBe(`${B}.${A}`);
  expect(trust.readTokens(request(`${B}.${A}`))).toEqual([B, A]);
});

test('a first trust still writes a single token, and trusting the same token twice does not repeat it', () => {
  const first = response();
  trust.setTrustCookie(first, A, new Date(Date.now() + trust.TRUST_MS), request(undefined));
  expect(first.cookie.mock.calls[0][1]).toBe(A);
  const again = response();
  trust.setTrustCookie(again, A, new Date(Date.now() + trust.TRUST_MS), request(A));
  expect(again.cookie.mock.calls[0][1]).toBe(A);
});

test('tampered or malformed tokens are ignored and at most ten are read', () => {
  expect(trust.readTokens(request(`${A}.not-a-token.${B}`))).toEqual([A, B]);
  expect(trust.readTokens(request(12345))).toEqual([]);
  const many = Array.from({ length: 14 }, (unused, index) => index.toString(16).padStart(2, '0').repeat(32));
  expect(trust.readTokens(request(many.join('.')))).toHaveLength(10);
});

test('removing one account keeps the others, and removing the last clears the cookie', () => {
  const res = response();
  trust.removeTrustToken(request(`${A}.${B}.${C}`), res, trust.digest(B));
  expect(res.cookie.mock.calls[0][1]).toBe(`${A}.${C}`);
  const last = response();
  trust.removeTrustToken(request(A), last, trust.digest(A));
  expect(last.clearCookie).toHaveBeenCalledWith(trust.COOKIE, expect.any(Object));
  const untouched = response();
  trust.removeTrustToken(request(A), untouched, trust.digest(B));
  expect(untouched.cookie).not.toHaveBeenCalled();
  expect(untouched.clearCookie).not.toHaveBeenCalled();
});
