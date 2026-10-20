import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultOwnerRoute } from '../src/utils/defaultRoute.js';

test('the owner starts on the dashboard; staff start on their first permitted module', () => {
  assert.equal(getDefaultOwnerRoute({ role: 'admin' }), '/dashboard');
  assert.equal(getDefaultOwnerRoute({ role: 'Owner' }), '/dashboard');
  assert.equal(getDefaultOwnerRoute({ role: 'employee', permissions: { pointOfSale: true, transactions: true } }), '/sales/point-of-sale');
  assert.equal(getDefaultOwnerRoute({ role: 'employee', permissions: { salesReports: true, stockManagement: true } }), '/inventory/stock-management');
  assert.equal(getDefaultOwnerRoute({ role: 'employee', permissions: {} }), '/settings?tab=account');
  assert.equal(getDefaultOwnerRoute(null), '/settings?tab=account');
});
