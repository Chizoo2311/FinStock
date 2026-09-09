const {
  calculateDaysElapsed,
  buildReplacementPolicySnapshot,
  normalizeVerificationMethod
} = require('../utils/replacementPolicy');
const { resolveDateRange } = require('../utils/businessTime');

describe('replacement policy', () => {
  test.each([[0, true], [7, true], [8, false]])('day %s eligibility is %s', (days, eligible) => {
    const sale = { createdAt: new Date('2026-09-01T04:00:00.000Z') };
    const requestDate = new Date(Date.parse('2026-09-01T04:00:00.000Z') + days * 86400000);
    expect(buildReplacementPolicySnapshot({ sale, requestDate }).eligible).toBe(eligible);
  });

  test('uses delivery date when it is available', () => {
    const policy = buildReplacementPolicySnapshot({
      sale: { createdAt: new Date('2026-08-30T04:00:00.000Z'), deliveryDate: new Date('2026-09-01T04:00:00.000Z') },
      requestDate: new Date('2026-09-02T04:00:00.000Z')
    });
    expect(policy.basedOn).toBe('Delivery Date');
    expect(policy.daysElapsed).toBe(1);
  });

  test('tiles use the same 7-day window as every other category', () => {
    const policy = buildReplacementPolicySnapshot({
      sale: { createdAt: new Date('2026-09-01T04:00:00.000Z'), deliveryDate: new Date('2026-09-01T04:00:00.000Z') },
      requestDate: new Date('2026-09-02T04:00:00.000Z'),
      selectedItems: [{ category: 'Tiles', reason: 'Visible Damage Upon Delivery' }]
    });
    expect(policy.withinReplacementPeriod).toBe(true);
    expect(policy.eligible).toBe(true);
    expect(policy.lateTileDamageReport).toBe(false);
    expect(policy.applicableReplacementRule).toBe('Standard 7-calendar-day replacement period');
  });

  test('persists the exact supported verification labels', () => {
    expect(normalizeVerificationMethod('Original Receipt Presented')).toBe('Original Receipt Presented');
    expect(normalizeVerificationMethod('Verified Through System Record')).toBe('Verified Through System Record');
  });

  test('calculates business-day elapsed values', () => {
    expect(calculateDaysElapsed(new Date('2026-09-01T04:00:00.000Z'), new Date('2026-09-08T04:00:00.000Z'))).toBe(7);
  });

  test('the replacement window filter includes both Day 0 and Day 7', () => {
    const range = resolveDateRange({
      preset: 'last-7',
      now: new Date('2026-09-08T04:00:00.000Z'),
      timeZone: 'Asia/Manila'
    });
    expect(range.startKey).toBe('2026-09-01');
    expect(range.endKey).toBe('2026-09-08');
  });
});
