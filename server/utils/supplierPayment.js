const mongoose = require('mongoose');
const SupplierPayment = require('../models/SupplierPayment');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const Sale = require('../models/Sale');
const CashAdjustment = require('../models/CashAdjustment');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const { getBusinessDateKey, getBusinessDayBoundsFromKey } = require('./businessTime');
const { roundCurrency, calculateDrawerPosition } = require('./cashAccounting');
const { logAudit } = require('./auditLog');
const { actorFromRequest } = require('./notifications');

const fail = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };
const paymentSummary = (order) => {
  const amountPaid = roundCurrency(order.amountPaid || 0);
  const remainingBalance = roundCurrency(Math.max(0, order.total - amountPaid));
  return { amountPaid, remainingBalance, paymentStatus: amountPaid > 0 && remainingBalance === 0 ? 'Paid' : 'Unpaid', legacyPartialPayment: amountPaid > 0 && remainingBalance > 0 };
};

// Called inside the PO/receiving transaction; the PO write serializes all payment entry points.
const recordFullPayment = async ({ req, order, session, clientRequestId, notes = '' }) => {
  const userId = req.user.effectiveUserId;
  const owner = String(req.user.id) === String(userId) && ['admin', 'owner'].includes(req.user.role);
  if (!owner && req.user.permissions?.paymentsCash !== true) fail('Payments & Cash permission is required. Nothing was changed.', 403);
  if (order.archived || order.status === 'Cancelled') fail('Archived or cancelled orders cannot be paid.');
  const summary = paymentSummary(order);
  const existing = await SupplierPayment.findOne({ userId, purchaseOrder: order._id, fullPayment: true }).session(session);
  if (existing) return existing;
  if (summary.paymentStatus === 'Paid') return SupplierPayment.findOne({ userId, purchaseOrder: order._id }).session(session);
  if (summary.legacyPartialPayment) fail('This historical order has a partial payment. Reconcile its existing payment records before recording a full payment. No cash was deducted.');
  const amount = roundCurrency(order.total);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999) fail('The purchase order has an invalid payment total.', 400);
  const businessDate = getBusinessDateKey(new Date());
  const opening = await CashOpeningBalance.findOneAndUpdate({ userId, effectiveDate: businessDate }, { $inc: { paymentRevision: 1 } }, { session, new: true });
  if (!opening) fail('Set opening cash before recording a supplier cash payment. Nothing was changed.');
  if (await CashReconciliation.exists({ userId, businessDate }).session(session)) fail('The cash drawer is already reconciled for today. Nothing was changed.');
  const bounds = getBusinessDayBoundsFromKey(businessDate);
  const filter = { userId, createdAt: { $gte: bounds.start, $lt: bounds.end } };
  const sales = await Sale.find(filter).session(session).lean();
  const adjustments = await CashAdjustment.find(filter).session(session).lean();
  const settlements = await ExchangeSettlement.find({ userId, processedAt: filter.createdAt }).session(session).lean();
  const supplierPayments = await SupplierPayment.find(filter).session(session).lean();
  const position = calculateDrawerPosition({ openingAmount: opening.amount, sales, adjustments, settlements, supplierPayments });
  if (position.expectedCash < amount) fail('There is not enough cash in the drawer for the full PO payment. Nothing was changed.');
  const actor = actorFromRequest(req);
  const [payment] = await SupplierPayment.create([{
    _id: new mongoose.Types.ObjectId(), userId, purchaseOrder: order._id,
    supplier: order.supplierId, supplierName: order.supplier, poNumber: order.poNumber,
    amount, clientRequestId, notes, recordedBy: actor.actorName, recordedById: req.user.id, fullPayment: true
  }], { session });
  order.amountPaid = amount;
  order.paymentStatus = 'Paid';
  order.paidAt = payment.createdAt;
  order.paidBy = req.user.id;
  order.supplierPayment = payment._id;
  await order.save({ session });
  await logAudit({ req, session, entity: 'SupplierPayment', action: 'Create', details: { payment, ...paymentSummary(order) } });
  return payment;
};

module.exports = { paymentSummary, recordFullPayment };
