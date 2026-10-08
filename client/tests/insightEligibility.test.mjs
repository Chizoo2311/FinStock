import test from 'node:test';
import assert from 'node:assert/strict';
import { insightExclusionReason } from '../src/utils/insightEligibility.mjs';

test('only supported forecasts enter the generated table', () => {
  const valid = { recentDailySales: [1, 2, 3, 2, 1, 2, 3], forecastEvidence: 'available' };
  assert.equal(insightExclusionReason(valid), null);
  for (const item of [
    {}, { recentDailySales: Array(14).fill(0) },
    { recentDailySales: [1, 2] },
    { ...valid, forecastEvidence: 'insufficient' },
    { ...valid, spikeDominated: true },
    { ...valid, requiresVerification: true },
    { ...valid, recentDailySales: [1, 2, 3, NaN, 1, 2, 3] }
  ]) assert.ok(insightExclusionReason(item));
});
