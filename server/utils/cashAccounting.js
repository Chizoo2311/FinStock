const roundCurrency = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const isCompletedSale = (sale) => String(sale?.status || '').trim().toLowerCase() === 'completed';

const summarizeSales = (sales = []) => {
  const completed = sales.filter(isCompletedSale);
  return {
    cashSalesTransactions: completed.length,
    cashSales: roundCurrency(completed.reduce((sum, sale) => sum + Number(sale?.total || 0), 0))
  };
};

const summarizeAdjustments = (adjustments = []) => ({
  adjustmentsIn: roundCurrency(adjustments
    .filter((adjustment) => adjustment.type !== 'remove')
    .reduce((sum, adjustment) => sum + Number(adjustment.amount || 0), 0)),
  adjustmentsOut: roundCurrency(adjustments
    .filter((adjustment) => adjustment.type === 'remove')
    .reduce((sum, adjustment) => sum + Number(adjustment.amount || 0), 0))
});

const calculateDrawerPosition = ({ openingAmount = 0, sales = [], adjustments = [] }) => {
  const saleSummary = summarizeSales(sales);
  const adjustmentSummary = summarizeAdjustments(adjustments);
  const cashIn = roundCurrency(saleSummary.cashSales + adjustmentSummary.adjustmentsIn);
  const cashOut = adjustmentSummary.adjustmentsOut;
  return {
    ...saleSummary,
    ...adjustmentSummary,
    openingCash: roundCurrency(openingAmount),
    totalCashIn: cashIn,
    totalCashOut: cashOut,
    netCashMovement: roundCurrency(cashIn - cashOut),
    expectedCash: roundCurrency(Number(openingAmount || 0) + cashIn - cashOut)
  };
};

const reconciliationStatus = (difference) => {
  const value = roundCurrency(difference);
  if (value === 0) return 'balanced';
  return value < 0 ? 'short' : 'over';
};

module.exports = {
  calculateDrawerPosition,
  isCompletedSale,
  reconciliationStatus,
  roundCurrency,
  summarizeAdjustments,
  summarizeSales
};
