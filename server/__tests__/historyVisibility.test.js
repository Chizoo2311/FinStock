const { hiddenPoReferences, visibleCashLedger } = require('../utils/historyVisibility');
const { calculateDrawerPosition } = require('../utils/cashAccounting');
test('only the two selected purchase-order references are hidden', () => {
  const rows = [
    ...hiddenPoReferences.map((reference, i) => ({ type: 'Purchase Order', reference, cashOut: i ? 30 : 8100, runningBalance: i ? 10470 : 2370 })),
    { type: 'Purchase Order', reference: 'PO-2026-OTHER-LONG-REFERENCE', cashOut: 50, runningBalance: 2320 },
    { type: 'Cash Sale', reference: hiddenPoReferences[0], cashIn: 20, runningBalance: 2340 }
  ];
  const original = JSON.stringify(rows);
  expect(visibleCashLedger(rows)).toEqual(rows.slice(2));
  expect(JSON.stringify(rows)).toBe(original);
  expect(visibleCashLedger([])).toEqual([]);
});
test('cash-out and balance retain hidden payments', () => {
  const payments = [{ amount: 8100 }, { amount: 30 }];
  const before = calculateDrawerPosition({ openingAmount: 10500, supplierPayments: payments });
  visibleCashLedger(hiddenPoReferences.map(reference => ({ reference, type: 'Purchase Order' })));
  expect(calculateDrawerPosition({ openingAmount: 10500, supplierPayments: payments })).toEqual(before);
  expect(before.expectedCash).toBe(2370);
  expect(before.supplierCashOut).toBe(8130);
});
