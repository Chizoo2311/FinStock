export const DEFAULT_TAX_RATE = 0.12;
// Change must stay below the largest peso bill: an amount received that leaves PHP 1,000 or more in change
// is almost always a typing mistake (for example 10000 instead of 1000), so the sale is not accepted.
export const MAX_CHANGE = 1000;

export const roundCurrency = (value) => (
  Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
);

export const normalizeDiscountType = (type) => (type === 'amount' ? 'amount' : 'percent');

export const validateDiscount = ({ subtotal, discountType, discountValue }) => {
  const eligibleSubtotal = roundCurrency(Math.max(0, Number(subtotal || 0)));
  const type = normalizeDiscountType(discountType);
  const value = Number(discountValue);

  if (!Number.isFinite(value) || value < 0) return 'Enter a valid discount value.';
  if (type === 'percent' && value > 100) return 'Percentage discount cannot exceed 100%.';
  if (type === 'amount' && roundCurrency(value) > eligibleSubtotal) {
    return 'Fixed discount cannot exceed the order subtotal.';
  }
  return '';
};

export const calculateSalePricing = ({
  subtotal,
  discountType = 'percent',
  discountValue = 0,
  taxRate = DEFAULT_TAX_RATE,
  deliveryFee = 0
}) => {
  const normalizedSubtotal = roundCurrency(Math.max(0, Number(subtotal || 0)));
  const normalizedType = normalizeDiscountType(discountType);
  const normalizedValue = Math.max(0, Number(discountValue || 0));
  const normalizedTaxRate = Math.max(0, Number.isFinite(Number(taxRate)) ? Number(taxRate) : DEFAULT_TAX_RATE);
  const normalizedDeliveryFee = roundCurrency(Math.max(0, Number(deliveryFee || 0)));
  const rawDiscount = normalizedType === 'percent'
    ? normalizedSubtotal * (normalizedValue / 100)
    : normalizedValue;
  const discountAmount = roundCurrency(Math.min(normalizedSubtotal, rawDiscount));
  const taxableAmount = roundCurrency(Math.max(0, normalizedSubtotal - discountAmount));
  const taxAmount = roundCurrency(taxableAmount * normalizedTaxRate);

  return {
    subtotal: normalizedSubtotal,
    discountType: normalizedType,
    discountValue: normalizedValue,
    discountAmount,
    taxableAmount,
    taxRate: normalizedTaxRate,
    taxAmount,
    deliveryFee: normalizedDeliveryFee,
    total: roundCurrency(taxableAmount + taxAmount + normalizedDeliveryFee)
  };
};

export const formatDiscountLabel = (discountType, discountValue) => (
  normalizeDiscountType(discountType) === 'percent'
    ? `${Number(discountValue || 0).toFixed(2).replace(/\.00$/, '')}%`
    : `Fixed ₱${roundCurrency(discountValue).toFixed(2)}`
);
