const ExchangeSettlement = require('../models/ExchangeSettlement');
const Replacement = require('../models/Replacement');
const { _test } = require('../controllers/replacementController');
const { _test: routeTest } = require('../routes/replacements');

describe('replacement workflow invariants', () => {
  test('completed and pending quantities both reduce what can be requested', () => {
    expect(_test.availableReplacementQuantity(5, 2, 1)).toBe(2);
    expect(_test.availableReplacementQuantity(1, 1, 2)).toBe(0);
  });

  test.each([
    [150, 'payment', 'Exchange Payment', 150],
    [-110, 'refund', 'Exchange Refund', 110],
    [0, null, null, null]
  ])('maps a %s price difference to the correct settlement', (difference, direction, activity, amount) => {
    const settlement = _test.settlementForDifference(difference);
    if (!direction) {
      expect(settlement).toBeNull();
      return;
    }
    expect(settlement).toMatchObject({ direction, activity, amount });
  });

  test('builds per-line inventory movements without a fake shortage return', () => {
    const plan = _test.buildInventoryPlan([
      { originalLineIndex: 0, product: 'original-a', quantity: 2, resolution: 'same', physicalReturn: true, returnHandling: 'Return to Sellable Stock' },
      { originalLineIndex: 1, product: 'original-b', exchangeProduct: 'exchange-b', quantity: 1, exchangeQuantity: 1, resolution: 'exchange', physicalReturn: true, returnHandling: 'Damaged — Do Not Return to Sellable Stock' },
      { originalLineIndex: 2, product: 'short-product', quantity: 3, resolution: 'shortage', physicalReturn: true, returnHandling: 'Return to Sellable Stock' }
    ]);

    expect(plan.outgoing.map(({ product, quantity, line }) => ({ product, quantity, line: line.originalLineIndex }))).toEqual([
      { product: 'original-a', quantity: 2, line: 0 },
      { product: 'exchange-b', quantity: 1, line: 1 },
      { product: 'short-product', quantity: 3, line: 2 }
    ]);
    expect(plan.incoming.map(({ product }) => product)).toEqual(['original-a']);
    expect(plan.nonSellableReturns.map(({ product }) => product)).toEqual(['original-b']);
  });

  test('enforces one financial settlement per replacement at the database level', () => {
    const replacementIndex = ExchangeSettlement.schema.indexes()
      .find(([keys]) => keys.replacement === 1);
    expect(replacementIndex?.[1]?.unique).toBe(true);
  });

  test('enforces one replacement create result per owner request key', () => {
    const requestIndex = Replacement.schema.indexes()
      .find(([keys]) => keys.userId === 1 && keys.clientRequestId === 1);
    expect(requestIndex?.[1]).toMatchObject({
      unique: true,
      partialFilterExpression: { clientRequestId: { $type: 'string' } }
    });
  });

  test('accepts the idempotency key sent by replacement create retries', () => {
    const result = routeTest.replacementRequest.safeParse({
      clientRequestId: 'replacement-12345678',
      saleId: '64b000000000000000000001',
      issueReportedDate: '2026-09-09',
      verificationMethod: 'Original Receipt Presented',
      items: [{
        originalLineIndex: 0,
        quantity: 1,
        reason: 'Damaged Item',
        resolution: 'same'
      }]
    });

    expect(result.success).toBe(true);
  });
});
