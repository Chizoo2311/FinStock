const {
  calculateSalePricing,
  validateDiscount
} = require('../utils/salePricing');

describe('sale pricing', () => {
  it('calculates a percentage discount before VAT', () => {
    expect(calculateSalePricing({
      subtotal: 4980,
      discountType: 'percent',
      discountValue: 10,
      taxRate: 0.12
    })).toMatchObject({
      subtotal: 4980,
      discountAmount: 498,
      taxableAmount: 4482,
      taxAmount: 537.84,
      total: 5019.84
    });
  });

  it('calculates a fixed discount and delivery fee', () => {
    expect(calculateSalePricing({
      subtotal: 1000,
      discountType: 'amount',
      discountValue: 125.55,
      taxRate: 0.12,
      deliveryFee: 50
    })).toMatchObject({
      discountAmount: 125.55,
      taxableAmount: 874.45,
      taxAmount: 104.93,
      total: 1029.38
    });
  });

  it('supports no discount and a full discount', () => {
    expect(calculateSalePricing({ subtotal: 100, discountValue: 0 }).total).toBe(112);
    expect(calculateSalePricing({ subtotal: 100, discountValue: 100 }).total).toBe(0);
  });

  it('rejects negative, over-100 percent, and excessive fixed discounts', () => {
    expect(validateDiscount({ subtotal: 100, discountType: 'percent', discountValue: -1 })).toBeTruthy();
    expect(validateDiscount({ subtotal: 100, discountType: 'percent', discountValue: 101 })).toBeTruthy();
    expect(validateDiscount({ subtotal: 100, discountType: 'amount', discountValue: 101 })).toBeTruthy();
  });
});
