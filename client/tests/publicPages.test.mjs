import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicPage, returnToAfterSignIn } from '../src/utils/publicPages.js';

test('landing, login and other public pages are never a place to return to after sign-in', () => {
  for (const page of ['/', '/login', '/login?reason=session-expired', '/features', '/forgot-password', '/DoctorX', '/get-started', '/features/']) {
    assert.equal(isPublicPage(page), true, page);
    assert.equal(returnToAfterSignIn(page), null, page);
  }
});

test('system pages are kept with their query, other sites and junk are refused', () => {
  assert.equal(returnToAfterSignIn('/dashboard'), '/dashboard');
  assert.equal(returnToAfterSignIn('/sales/transactions?transaction=abc'), '/sales/transactions?transaction=abc');
  assert.equal(returnToAfterSignIn('//evil.example/path'), null);
  assert.equal(returnToAfterSignIn('https://evil.example'), null);
  assert.equal(returnToAfterSignIn(null), null);
  assert.equal(isPublicPage('/dashboard'), false);
});
