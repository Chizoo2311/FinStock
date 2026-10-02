import test from 'node:test';
import assert from 'node:assert/strict';
import { latestUserActivity, relativeUserActivity } from '../src/utils/userActivity.mjs';

test('uses a new login even when an older activity timestamp exists', () => {
  assert.equal(latestUserActivity({ lastActive: '2026-10-01T00:00:00Z', lastLogin: '2026-10-02T00:00:00Z' }), '2026-10-02T00:00:00.000Z');
  assert.equal(latestUserActivity({ lastActive: '2026-10-02T01:00:00Z', lastLogin: '2026-10-02T00:00:00Z' }), '2026-10-02T01:00:00.000Z');
});
test('handles missing and invalid timestamps without discarding a valid login', () => {
  assert.equal(latestUserActivity({}), null);
  assert.equal(latestUserActivity({ lastActive: 'invalid', lastLogin: '2026-10-02T00:00:00Z' }), '2026-10-02T00:00:00.000Z');
  assert.equal(relativeUserActivity(null), 'Never');
  assert.equal(relativeUserActivity('invalid'), 'Unknown');
});
test('relative labels age without a new server response and handle clock skew', () => {
  const value = '2026-10-02T00:00:00Z';
  const now = Date.parse(value);
  assert.equal(relativeUserActivity(value, now), 'Just now');
  assert.equal(relativeUserActivity(value, now + 60_000), '1 min ago');
  assert.equal(relativeUserActivity(value, now + 3_600_000), '1 hour ago');
  assert.equal(relativeUserActivity(value, now + 86_400_000), '1 day ago');
  assert.equal(relativeUserActivity(value, now - 120_000), 'Time unavailable');
});
