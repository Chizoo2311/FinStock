const { redactSensitive } = require('../utils/redactSensitive');

test('redacts nested credentials without mutating business audit data', () => {
  const input = { quantity: 10, nested: [{ passwordHash: 'hidden', api_key: 'hidden', sku: 'SKU-1' }] };
  expect(redactSensitive(input)).toEqual({ quantity: 10, nested: [{ passwordHash: '[REDACTED]', api_key: '[REDACTED]', sku: 'SKU-1' }] });
  expect(input.nested[0].passwordHash).toBe('hidden');
});

test('redacts JSON strings, connection strings and token-bearing URLs', () => {
  expect(redactSensitive('{"refreshToken":"hidden"}')).not.toContain('hidden');
  expect(redactSensitive('mongodb+srv://user:hidden@example.test/db')).not.toContain('hidden');
  expect(redactSensitive('/reset?token=hidden&other=ok')).toBe('/reset?token=[REDACTED]&other=ok');
  expect(redactSensitive('Bearer hidden')).toBe('Bearer [REDACTED]');
});

test('preserves dates and handles cycles safely', () => {
  const input = { date: new Date('2026-01-01'), password: 'hidden' };
  input.self = input;
  expect(redactSensitive(input)).toEqual({ date: '2026-01-01T00:00:00.000Z', password: '[REDACTED]', self: '[Circular]' });
});
