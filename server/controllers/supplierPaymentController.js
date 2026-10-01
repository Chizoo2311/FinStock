const mongoose = require('mongoose');
const PurchaseOrder = require('../models/PurchaseOrder');
const SupplierPayment = require('../models/SupplierPayment');
const { paymentSummary, recordFullPayment } = require('../utils/supplierPayment');
const { actorFromRequest, createForAuthorizedUsers } = require('../utils/notifications');

const fail = (message, statusCode = 409) => { throw Object.assign(new Error(message), { statusCode }); };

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

// Project source records rather than creating a second transaction copy.
exports.transactions = async (req, res, next) => {
  try {
    const userId = req.user.effectiveUserId;
    const [orders, payments] = await Promise.all([
      PurchaseOrder.find({ userId }).select('poNumber supplier total amountPaid createdAt createdByName status').lean(),
      SupplierPayment.find({ userId }).lean()
    ]);
    const orderMap = new Map(orders.map(order => [String(order._id), order]));
    const transactions = orders.map(order => ({
      _id: String(order._id), purchaseOrderId: String(order._id), poNumber: order.poNumber,
      supplier: order.supplier, total: order.total, paymentStatus: paymentSummary(order).paymentStatus,
      createdAt: order.createdAt, recordedBy: order.createdByName || '', kind: 'purchase-order', cashOut: 0
    }));
    for (const payment of payments) {
      const order = orderMap.get(String(payment.purchaseOrder));
      transactions.push({ _id: String(payment._id), purchaseOrderId: String(payment.purchaseOrder), poNumber: payment.poNumber,
        supplier: payment.supplierName || order?.supplier || '', total: payment.amount,
        paymentStatus: order ? paymentSummary(order).paymentStatus : 'Paid', createdAt: payment.createdAt,
        recordedBy: payment.recordedBy, kind: 'supplier-payment', typeLabel: 'Purchase Order', cashOut: payment.amount });
    }
    res.json({ transactions });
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
    const actor = actorFromRequest(req);
    let payment;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const order = await PurchaseOrder.findOne({ _id: req.params.id, userId }).session(session);
      if (!order) fail('Purchase order not found', 404);
      if (req.body.amount !== undefined && Number(req.body.amount) !== Number(order.total)) fail('Only the full purchase order amount may be paid.', 400);
      payment = await recordFullPayment({ req, order, session, clientRequestId, notes: String(req.body.notes || '').trim() });
      if (!payment) fail('This purchase order is already paid. No additional cash was deducted.');
    });
    await createForAuthorizedUsers({
      ownerId: userId, permissionKey: 'supplyProcurement', actionPermissionKey: 'supplyProcurement',
      category: 'inventory', eventType: 'supplier_payment_recorded', relatedModule: 'Supply & Procurement',
      severity: 'info', title: 'Supplier Payment Recorded', description: `${payment.poNumber}: cash payment ${payment.amount.toFixed(2)} recorded.`,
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
