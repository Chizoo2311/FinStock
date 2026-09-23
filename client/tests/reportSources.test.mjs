import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAllReplacements } from '../src/utils/reportSources.js';

test('replacement reports include records after the first 100', async () => {
  const records = Array.from({ length: 235 }, (_, index) => ({ _id: String(index) }));
  const loaded = await loadAllReplacements(async ({ page, limit }) => ({ total: records.length, replacements: records.slice((page - 1) * limit, page * limit) }));
  assert.deepEqual(loaded, records);
});
test('a failed later page never presents a partial total', async () => {
  await assert.rejects(loadAllReplacements(async ({ page }) => {
    if (page === 2) throw new Error('Connection lost');
    return { total: 101, replacements: Array.from({ length: 100 }, (_, index) => ({ _id: String(index) })) };
  }), /Connection lost/);
});
test('malformed or repeated pages are rejected', async () => {
  await assert.rejects(loadAllReplacements(async () => ({})), /incomplete/);
  await assert.rejects(loadAllReplacements(async () => ({ total: 200, replacements: [{ _id: 'same' }] })), /changed/);
});
