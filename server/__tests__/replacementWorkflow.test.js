const ExchangeSettlement = require('../models/ExchangeSettlement');
const Replacement = require('../models/Replacement');
const { _test } = require('../controllers/replacementController');
const { _test: routeTest } = require('../routes/replacements');

describe('replacement workflow invariants', () => {
  test.each([
    [{ id: 'o1', role: 'admin' }, true],
    [{ id: 's1', role: 'employee', ownerId: 'o1', customRoleName: 'Manager' }, true],
    [{ id: 's2', role: 'employee', ownerId: 'o1', customRoleName: ' supervisor ' }, true],
    [{ id: 's3', role: 'employee', ownerId: 'o1', customRoleName: 'Cashier' }, false],
    [{ id: 's4', role: 'employee', ownerId: 'o1', customRoleName: 'Inventory Staff' }, false],
    [{ id: 's5', role: 'employee', ownerId: 'o1', customRoleName: '' }, false],
    [undefined, false]
  ])('only the owner, a Manager or a Supervisor may approve (%o)', (user, allowed) => {
    expect(_test.canApproveReplacements(user)).toBe(allowed);
  });

  test.each([
    ['2026-10-07T04:00:00Z', '2026-09-07T16:00:00.000Z', '2026-10-07T16:00:00.000Z'],
    ['2026-03-31T04:00:00Z', '2026-02-28T16:00:00.000Z', '2026-03-31T16:00:00.000Z'],
    ['2024-03-31T04:00:00Z', '2024-02-29T16:00:00.000Z', '2024-03-31T16:00:00.000Z'],
    ['2026-01-07T04:00:00Z', '2025-12-07T16:00:00.000Z', '2026-01-07T16:00:00.000Z']
  ])('picker excludes the one-month anniversary and older dates at %s', (now, start, end) => {
    const range = _test.transactionPickerRange(new Date(now));
    expect(range.$gte.toISOString()).toBe(start);
    expect(range.$lt.toISOString()).toBe(end);
    const isVisible = (value) => new Date(value) >= range.$gte && new Date(value) < range.$lt;
    expect(isVisible(new Date(new Date(start).getTime() - 1))).toBe(false);
    expect(isVisible(start)).toBe(true);
    expect(isVisible(now)).toBe(true);
    expect(isVisible(end)).toBe(false);
  });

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

  test('accepts an exchange quantity that differs from the returned quantity', () => {
    const result = routeTest.replacementRequest.safeParse({
      saleId: '64b000000000000000000001',
      issueReportedDate: '2026-09-09',
      verificationMethod: 'Original Receipt Presented',
      items: [{
        originalLineIndex: 0,
        quantity: 1,
        reason: 'Damaged Item',
        resolution: 'exchange',
        exchangeProduct: '64b000000000000000000002',
        exchangeQuantity: 12
      }]
    });

    expect(result.success).toBe(true);
  });

  test('requires the full delivery contact only when the method is Delivery', () => {
    const body = {
      deliveryAddress: '12 Mabini St, Barangay Uno, Angeles City',
      deliveryContactPerson: 'Ana Reyes',
      deliveryContactNumber: '0917 000 0000'
    };
    expect(_test.resolveDeliveryContact(body, {}, 'Delivery')).toEqual(body);
    expect(_test.resolveDeliveryContact({}, {}, 'Customer Pickup')).toEqual({
      deliveryAddress: '',
      deliveryContactPerson: '',
      deliveryContactNumber: ''
    });
    expect(() => _test.resolveDeliveryContact({ ...body, deliveryAddress: '  ' }, {}, 'Delivery'))
      .toThrow('Enter the delivery address for this replacement');
    expect(() => _test.resolveDeliveryContact({ ...body, deliveryContactNumber: '' }, {}, 'Delivery'))
      .toThrow('Enter the contact number for this delivery');
  });

  test('a completion reuses the contact already stored by scheduling', () => {
    const stored = {
      deliveryAddress: '9 Rizal Ave, Barangay Dos, Angeles City',
      deliveryContactPerson: 'Ben Cruz',
      deliveryContactNumber: '0918 111 1111'
    };
    expect(_test.resolveDeliveryContact({}, stored, 'Delivery')).toEqual(stored);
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
