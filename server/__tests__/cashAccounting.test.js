const {
  calculateDrawerPosition,
  reconciliationStatus,
  roundCurrency,
  summarizeSales
} = require('../utils/cashAccounting');

describe('cash accounting', () => {
  test('supplier cash out is separate from corrections and legacy links are counted once', () => {
    const result = calculateDrawerPosition({ openingAmount: 1000,
      supplierPayments: [{ _id: 'payment-1', amount: 100 }],
      adjustments: [{ supplierPayment: 'payment-1', type: 'remove', amount: 100 }, { type: 'remove', amount: 25 }]
    });
    expect(result.supplierCashOut).toBe(100);
    expect(result.adjustmentsOut).toBe(25);
    expect(result.expectedCash).toBe(875);
  });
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
      ],
      settlements: [
        { paymentMethod: 'Cash', direction: 'payment', amount: 150 },
        { paymentMethod: 'Cash', direction: 'refund', amount: 110 }
      ]
    });

    expect(result).toEqual({
      openingCash: 5000,
      supplierCashOut: 0,
      cashSalesTransactions: 1,
      cashSales: 1000,
      exchangePayments: 150,
      exchangeRefunds: 110,
      adjustmentsIn: 500,
      adjustmentsOut: 200,
      totalCashIn: 1650,
      totalCashOut: 310,
      netCashMovement: 1340,
      expectedCash: 6340
    });
  });

  test('includes completed cash sales and excludes non-cash or invalid sales', () => {
    const result = summarizeSales([
      { status: 'Completed', paymentMethod: 'Cash', total: 1000 },
      { status: 'Completed', total: 250 },
      { status: 'Completed', paymentMethod: 'GCash', total: 800 },
      { status: 'Cancelled', paymentMethod: 'Cash', total: 500 }
    ]);

    expect(result).toEqual({ cashSalesTransactions: 2, cashSales: 1250 });
  });

  test('does not include opening cash in operating net movement', () => {
    const result = calculateDrawerPosition({ openingAmount: 5000, sales: [], adjustments: [] });
    expect(result.netCashMovement).toBe(0);
    expect(result.expectedCash).toBe(5000);
  });

  test('keeps non-cash exchange settlements out of the physical drawer', () => {
    const result = calculateDrawerPosition({
      openingAmount: 1000,
      settlements: [
        { paymentMethod: 'GCash', direction: 'payment', amount: 250 },
        { paymentMethod: 'Card', direction: 'refund', amount: 100 }
      ]
    });
    expect(result.exchangePayments).toBe(0);
    expect(result.exchangeRefunds).toBe(0);
    expect(result.expectedCash).toBe(1000);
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
