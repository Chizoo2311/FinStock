// Single source of truth for how a completed replacement is presented as an
// exchange. Both the Item Replacement receipt and the Transactions exchange
// detail read from here so the two views can never disagree on quantities,
// values, or the settlement direction.

export const replacementProductName = (item) => item?.name || item?.productName || 'Unknown Product';

// A replacement line may swap for a different product, and an exchange line may
// release a different number of units than were returned.
const buildLine = (item, exchanged) => {
  const quantity = Number((exchanged ? item.exchangeQuantity : item.quantity) || item.quantity || 0);
  const price = Number((exchanged ? item.exchangePrice : item.price) || 0);
  return {
    key: `${exchanged ? 'replacement' : 'original'}-${item.originalLineIndex}`,
    name: exchanged ? (item.exchangeName || replacementProductName(item)) : replacementProductName(item),
    quantity,
    price,
    total: price * quantity
  };
};

export const exchangeReceiptLines = (replacement) => {
  const lines = replacement?.items || [];
  const original = lines.map((item) => buildLine(item, false));
  const replacementItems = lines.map((item) => buildLine(item, item.resolution === 'exchange'));
  const sum = (rows) => rows.reduce((total, row) => total + row.total, 0);
  return { original, replacementItems, originalValue: sum(original), replacementValue: sum(replacementItems) };
};

// The completed record already carries the final settlement, so the direction
// and amount are read back rather than recalculated. `signedAmount` is positive
// when the customer pays and negative when the business refunds, which is what
// Transactions shows in its Amount column.
export const exchangeSettlement = (replacement) => {
  const settlement = replacement?.settlementRecord;
  const difference = Number(replacement?.priceDifference || 0);
  const direction = settlement?.direction || (difference > 0 ? 'payment' : difference < 0 ? 'refund' : '');
  const amount = Number(settlement?.amount ?? Math.abs(difference));
  return {
    difference,
    direction,
    amount,
    signedAmount: direction === 'refund' ? -amount : direction === 'payment' ? amount : 0,
    settlementLabel: direction === 'payment' ? 'Additional Amount Paid by Customer'
      : direction === 'refund' ? 'Amount Returned to Customer' : 'No Price Difference',
    // Shorter wording for the compact exchange receipt in Transactions.
    resultLabel: direction === 'payment' ? 'AMOUNT DUE' : direction === 'refund' ? 'REFUND' : 'NO BALANCE',
    amountRowLabel: direction === 'refund' ? 'Amount Returned' : 'Amount Paid'
  };
};
