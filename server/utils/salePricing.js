const DEFAULT_TAX_RATE = 0.12;
// Change must stay below the largest peso bill: an amount received that leaves PHP 1,000 or more in change
// is almost always a typing mistake (for example 10000 instead of 1000), so the sale is not accepted.
const MAX_CHANGE = 1000;

const roundCurrency = (value) => (
  Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
);

const normalizeDiscountType = (type) => (type === 'amount' ? 'amount' : 'percent');

const validateDiscount = ({ subtotal, discountType, discountValue }) => {
  const eligibleSubtotal = roundCurrency(Math.max(0, Number(subtotal || 0)));
  const type = normalizeDiscountType(discountType);
  const value = Number(discountValue || 0);

  if (!Number.isFinite(value) || value < 0) {
    return 'Discount value must be zero or greater.';
  }
  if (type === 'percent' && value > 100) {
    return 'Percentage discount cannot exceed 100%.';
  }
  if (type === 'amount' && roundCurrency(value) > eligibleSubtotal) {
    return 'Fixed discount cannot exceed the order subtotal.';
  }
  return '';
};

const calculateSalePricing = ({
  subtotal,
  discountType = 'percent',
  discountValue = 0,
  taxRate = DEFAULT_TAX_RATE,
  deliveryFee = 0
}) => {
  const normalizedSubtotal = roundCurrency(Math.max(0, Number(subtotal || 0)));
  const normalizedType = normalizeDiscountType(discountType);
  const normalizedValue = Number(discountValue || 0);
  const normalizedTaxRate = Math.max(0, Number.isFinite(Number(taxRate)) ? Number(taxRate) : DEFAULT_TAX_RATE);
  const normalizedDeliveryFee = roundCurrency(Math.max(0, Number(deliveryFee || 0)));
  const validationError = validateDiscount({
    subtotal: normalizedSubtotal,
    discountType: normalizedType,
    discountValue: normalizedValue
  });

  if (validationError) {
    const error = new Error(validationError);
    error.code = 'INVALID_DISCOUNT';
    throw error;
  }

  const rawDiscount = normalizedType === 'percent'
    ? normalizedSubtotal * (normalizedValue / 100)
    : normalizedValue;
  const discountAmount = roundCurrency(rawDiscount);
  const taxableAmount = roundCurrency(Math.max(0, normalizedSubtotal - discountAmount));
  const taxAmount = roundCurrency(taxableAmount * normalizedTaxRate);
  const total = roundCurrency(taxableAmount + taxAmount + normalizedDeliveryFee);

  return {
    subtotal: normalizedSubtotal,
    discountType: normalizedType,
    discountValue: normalizedValue,
    discountAmount,
    taxableAmount,
    taxRate: normalizedTaxRate,
    taxAmount,
    deliveryFee: normalizedDeliveryFee,
    total
  };
};

module.exports = {
  DEFAULT_TAX_RATE,
  MAX_CHANGE,
  roundCurrency,
  normalizeDiscountType,
  validateDiscount,
  calculateSalePricing
};
