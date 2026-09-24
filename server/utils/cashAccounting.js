const roundCurrency = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const isCompletedSale = (sale) => String(sale?.status || '').trim().toLowerCase() === 'completed';
const isCashSale = (sale) => isCompletedSale(sale)
  && String(sale?.paymentMethod || 'Cash').trim().toLowerCase() === 'cash';

const summarizeSales = (sales = []) => {
  const completed = sales.filter(isCashSale);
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

const summarizeSettlements = (settlements = []) => ({
  exchangePayments: roundCurrency(settlements
    .filter((settlement) => settlement.paymentMethod === 'Cash' && settlement.direction === 'payment')
    .reduce((sum, settlement) => sum + Number(settlement.amount || 0), 0)),
  exchangeRefunds: roundCurrency(settlements
    .filter((settlement) => settlement.paymentMethod === 'Cash' && settlement.direction === 'refund')
    .reduce((sum, settlement) => sum + Number(settlement.amount || 0), 0))
});

const calculateDrawerPosition = ({ openingAmount = 0, sales = [], adjustments = [], settlements = [], supplierPayments = [] }) => {
  const saleSummary = summarizeSales(sales);
  const adjustmentSummary = summarizeAdjustments(adjustments.filter(item => !item.supplierPayment));
  const supplierCashOut = roundCurrency(supplierPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
    + adjustments.filter(item => item.supplierPayment && !supplierPayments.some(payment => String(payment._id) === String(item.supplierPayment))).reduce((sum, item) => sum + Number(item.amount || 0), 0));
  const settlementSummary = summarizeSettlements(settlements);
  const cashIn = roundCurrency(saleSummary.cashSales + settlementSummary.exchangePayments + adjustmentSummary.adjustmentsIn);
  const cashOut = roundCurrency(settlementSummary.exchangeRefunds + adjustmentSummary.adjustmentsOut + supplierCashOut);
  return {
    ...saleSummary,
    ...settlementSummary,
    ...adjustmentSummary,
    supplierCashOut,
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
  isCashSale,
  isCompletedSale,
  reconciliationStatus,
  roundCurrency,
  summarizeAdjustments,
  summarizeSettlements,
  summarizeSales
};
