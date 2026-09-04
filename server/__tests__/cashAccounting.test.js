const {
  calculateDrawerPosition,
  reconciliationStatus,
  roundCurrency,
  summarizeSales
} = require('../utils/cashAccounting');

describe('cash accounting', () => {
  test('calculates the expected drawer from opening cash, completed sales, and adjustments', () => {
    const result = calculateDrawerPosition({
      openingAmount: 5000,
      sales: [
        { status: 'Completed', total: 1000 },
        { status: 'Cancelled', total: 900 },
        { status: 'Pending', total: 400 }
      ],
      adjustments: [
        { type: 'add', amount: 500 },
        { type: 'remove', amount: 200 }
      ]
    });

    expect(result).toEqual({
      openingCash: 5000,
      cashSalesTransactions: 1,
      cashSales: 1000,
      adjustmentsIn: 500,
      adjustmentsOut: 200,
      totalCashIn: 1500,
      totalCashOut: 200,
      netCashMovement: 1300,
      expectedCash: 6300
    });
  });

  test('treats every completed POS sale as cash', () => {
    const result = summarizeSales([
      { status: 'Completed', total: 1000 },
      { status: 'Completed', total: 250 },
      { status: 'Cancelled', total: 500 }
    ]);

    expect(result).toEqual({ cashSalesTransactions: 2, cashSales: 1250 });
  });

  test('does not include opening cash in operating net movement', () => {
    const result = calculateDrawerPosition({ openingAmount: 5000, sales: [], adjustments: [] });
    expect(result.netCashMovement).toBe(0);
    expect(result.expectedCash).toBe(5000);
  });

  test.each([
    [0, 'balanced'],
    [-50, 'short'],
    [100, 'over']
  ])('maps a %s difference to %s', (difference, expected) => {
    expect(reconciliationStatus(difference)).toBe(expected);
  });

  test('rounds cash values to centavos', () => {
    expect(roundCurrency(10.005)).toBe(10.01);
  });
});
