const mongoose = require('mongoose');
const PurchaseOrder = require('../models/PurchaseOrder');
const SupplierPayment = require('../models/SupplierPayment');
const CashAdjustment = require('../models/CashAdjustment');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const { getBusinessDateKey } = require('../utils/businessTime');
const { roundCurrency } = require('../utils/cashAccounting');
const { logAudit } = require('../utils/auditLog');
const { actorFromRequest, createForAuthorizedUsers } = require('../utils/notifications');

const fail = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };
const paymentSummary = (order) => {
  const amountPaid = roundCurrency(order.amountPaid || 0);
  const remainingBalance = roundCurrency(Math.max(0, order.total - amountPaid));
  return { amountPaid, remainingBalance, paymentStatus: remainingBalance === 0 ? 'Paid' : amountPaid > 0 ? 'Partially Paid' : 'Unpaid' };
};

exports.list = async (req, res, next) => {
  try {
    const userId = req.user.effectiveUserId;
    const order = await PurchaseOrder.findOne({ _id: req.params.id, userId }).lean();
    if (!order) return res.status(404).json({ message: 'Purchase order not found' });
    const payments = await SupplierPayment.find({ userId, purchaseOrder: order._id }).sort({ createdAt: -1 }).lean();
    const owner = String(req.user.id) === String(userId) && ['admin', 'owner'].includes(String(req.user.role).toLowerCase());
    res.json({ ...paymentSummary(order), payments, canPay: owner || Boolean(req.user.permissions?.paymentsCash) });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  let session;
  const userId = req.user.effectiveUserId;
  const clientRequestId = req.body.clientRequestId;
  const replay = () => SupplierPayment.findOne({ userId, clientRequestId }).lean();
  try {
    const existing = await replay();
    if (existing) {
      if (String(existing.purchaseOrder) !== req.params.id) fail('This payment key belongs to another purchase order.');
      return res.json({ duplicate: true, payment: existing });
    }
    const amount = roundCurrency(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999) fail('Enter a valid payment amount.', 400);
    const actor = actorFromRequest(req);
    let payment;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const order = await PurchaseOrder.findOne({ _id: req.params.id, userId }).session(session);
      if (!order) fail('Purchase order not found', 404);
      if (order.archived || order.status === 'Cancelled') fail('Archived or cancelled orders cannot be paid. No payment recorded.');
      const remaining = paymentSummary(order).remainingBalance;
      if (amount > remaining) fail('Payment exceeds the remaining purchase order balance. Refresh the order.');
      const businessDate = getBusinessDateKey(new Date());
      // Serialize supplier payments for this drawer and require its opening record.
      const opening = await CashOpeningBalance.findOneAndUpdate(
        { userId, effectiveDate: businessDate }, { $inc: { paymentRevision: 1 } }, { session, new: true }
      );
      if (!opening) fail('Set opening cash before recording a supplier cash payment.');
      if (await CashReconciliation.exists({ userId, businessDate }).session(session)) fail('The cash drawer is already reconciled for today.');
      const paymentId = new mongoose.Types.ObjectId();
      const adjustmentId = new mongoose.Types.ObjectId();
      const notes = String(req.body.notes || '').trim();
      [payment] = await SupplierPayment.create([{
        _id: paymentId, userId, purchaseOrder: order._id, supplier: order.supplierId,
        poNumber: order.poNumber, amount, cashAdjustment: adjustmentId, clientRequestId,
        notes, recordedBy: actor.actorName
      }], { session });
      await CashAdjustment.create([{
        _id: adjustmentId, userId, type: 'remove', amount, reason: 'Supplier payment',
        notes, adjustedBy: actor.actorName, referenceNo: order.poNumber,
        relatedModule: 'Supply & Procurement', clientRequestId: `supplier:${paymentId}`,
        supplierPayment: paymentId, purchaseOrder: order._id
      }], { session });
      order.amountPaid = roundCurrency((order.amountPaid || 0) + amount);
      await order.save({ session });
      await logAudit({ req, session, entity: 'SupplierPayment', action: 'Create', details: { payment, ...paymentSummary(order) } });
    });
    await createForAuthorizedUsers({
      ownerId: userId, permissionKey: 'supplyProcurement', actionPermissionKey: 'supplyProcurement',
      category: 'inventory', eventType: 'supplier_payment_recorded', relatedModule: 'Supply & Procurement',
      severity: 'info', title: 'Supplier Payment Recorded', description: `${payment.poNumber}: cash payment ${amount.toFixed(2)} recorded.`,
      route: `/owner/inventory/supply-procurement?purchaseOrder=${req.params.id}`,
      entityType: 'PurchaseOrder', entityId: req.params.id, reference: payment.poNumber,
      ...actor, dedupeKey: `supplier-payment:${payment._id}`
    }).catch(() => null);
    res.status(201).json({ payment });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await replay();
      if (existing && String(existing.purchaseOrder) === req.params.id) return res.json({ duplicate: true, payment: existing });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) {
      return res.status(503).json({ message: 'Safe transaction processing is unavailable. No payment or cash movement was recorded.' });
    }
    next(error);
  } finally { if (session) await session.endSession(); }
};
