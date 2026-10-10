// Cash that can leave today's drawer: opening cash plus cash in, minus cash out, for the current business day.
// Used before any cash-out is recorded so the drawer can never be taken below zero.
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashAdjustment = require('../models/CashAdjustment');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const SupplierPayment = require('../models/SupplierPayment');
const Sale = require('../models/Sale');
const { calculateDrawerPosition } = require('./cashAccounting');
const { getBusinessDateKey, getBusinessDayBoundsFromKey } = require('./businessTime');

const drawerCashToday = async ({ userId, session = null }) => {
  const businessDate = getBusinessDateKey(new Date());
  const bounds = getBusinessDayBoundsFromKey(businessDate);
  const range = { $gte: bounds.start, $lt: bounds.end };
  const opening = await CashOpeningBalance.findOne({ userId, effectiveDate: businessDate }).sort({ enteredAt: -1 }).session(session).lean();
  if (!opening) return { opening: null, expectedCash: 0 };
  const sales = await Sale.find({ userId, createdAt: range }).session(session).lean();
  const adjustments = await CashAdjustment.find({ userId, createdAt: range }).session(session).lean();
  const settlements = await ExchangeSettlement.find({ userId, processedAt: range }).session(session).lean();
  const supplierPayments = await SupplierPayment.find({ userId, createdAt: range }).session(session).lean();
  const position = calculateDrawerPosition({ openingAmount: opening.amount, sales, adjustments, settlements, supplierPayments });
  return { opening, expectedCash: position.expectedCash };
};

module.exports = { drawerCashToday };
