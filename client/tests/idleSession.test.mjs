import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idleState } from '../src/utils/idleSession.mjs';
test('owner and admin warn at five minutes and expire at six', () => {
  for (const role of ['Owner', 'admin']) {
    assert.equal(idleState(1000, role, 300999).warning, false);
    assert.deepEqual(idleState(1000, role, 301000), { warning:true, expired:false, seconds:60 });
    assert.equal(idleState(1000, role, 361000).expired, true);
  }
});
test('employees warn at ten minutes and expire at eleven', () => {
  assert.equal(idleState(1000, 'cashier', 600999).warning, false);
  assert.equal(idleState(1000, 'cashier', 601000).seconds, 60);
  assert.equal(idleState(1000, 'cashier', 661000).expired, true);
});
test('sleep cannot extend deadline and continue starts a fresh interval', () => {
  assert.equal(idleState(1000, 'owner', 999999).expired, true);
  assert.equal(idleState(999999, 'owner', 999999).warning, false);
});
