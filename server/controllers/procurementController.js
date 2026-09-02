const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const Product = require('../models/Product');
const { safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');

// ===== HELPER FUNCTION =====
const generatePoNumber = () => {
  const now = new Date();
  const year = now.getFullYear();
  const random = Math.floor(1000 + Math.random() * 9000);
  return `PO-${year}-${random}`;
};

const getStartOfToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

const RECEIVER_NAME_REGEX = /^[A-Za-z\s]+$/;

// ===== GET ALL PURCHASE ORDERS =====
const getAllPurchaseOrders = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const purchaseOrders = await PurchaseOrder.find({ userId }).sort({ createdAt: -1 }).lean();
    res.json({ purchaseOrders });
  } catch (error) {
    next(error);
  }
};

// ===== CREATE PURCHASE ORDER =====
const createPurchaseOrder = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const { supplier, items, total, itemDetails, expectedDelivery, status } = req.body;
    if (!supplier || !items || !total) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (expectedDelivery) {
      const parsedExpectedDelivery = new Date(expectedDelivery);
      if (Number.isNaN(parsedExpectedDelivery.getTime())) {
        return res.status(400).json({ message: 'Invalid expected delivery date' });
      }
      parsedExpectedDelivery.setHours(0, 0, 0, 0);
      if (parsedExpectedDelivery < getStartOfToday()) {
        return res.status(400).json({ message: 'Expected delivery date cannot be earlier than today' });
      }
    }
    let poNumber = req.body.poNumber;
    if (!poNumber) {
      poNumber = generatePoNumber();
    }
    const purchaseOrder = new PurchaseOrder({
      userId,
      poNumber,
      supplier,
      items,
      itemDetails: itemDetails || [],
      total,
      expectedDelivery: expectedDelivery ? new Date(expectedDelivery) : undefined,
      actualReceivedDate: status === 'Received' ? new Date() : undefined,
      status: status || 'Pending'
    });
    await purchaseOrder.save();
    await safeAuditLog({
      req,
      entity: 'PurchaseOrder',
      action: 'Create',
      details: { purchaseOrder }
    });
    logSuspicious(req, 'sensitive_action', 'purchase_order_create', {
      entityId: purchaseOrder._id?.toString?.() || null,
      poNumber: purchaseOrder.poNumber
    });
    res.status(201).json({ purchaseOrder });
  } catch (error) {
    next(error);
  }
};

// ===== UPDATE PURCHASE ORDER =====
const updatePurchaseOrder = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const updates = { ...(req.body || {}) };
    if (updates.expectedDelivery !== undefined) {
      const parsedExpectedDelivery = new Date(updates.expectedDelivery);
      if (Number.isNaN(parsedExpectedDelivery.getTime())) {
        return res.status(400).json({ message: 'Invalid expected delivery date' });
      }
      parsedExpectedDelivery.setHours(0, 0, 0, 0);
      if (parsedExpectedDelivery < getStartOfToday()) {
        return res.status(400).json({ message: 'Expected delivery date cannot be earlier than today' });
      }
    }
    if (updates.status === 'Received') {
      const existingPurchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, userId })
        .select('actualReceivedDate')
        .lean();
      if (!existingPurchaseOrder) {
        return res.status(404).json({ message: 'Purchase order not found' });
      }
      if (!existingPurchaseOrder.actualReceivedDate) {
        updates.actualReceivedDate = new Date();
      }
    }
    const purchaseOrder = await PurchaseOrder.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: updates },
      { new: true }
    ).lean();
    if (!purchaseOrder) {
      return res.status(404).json({ message: 'Purchase order not found' });
    }
    await safeAuditLog({
      req,
      entity: 'PurchaseOrder',
      action: 'Update',
      details: { purchaseOrder }
    });
    logSuspicious(req, 'sensitive_action', 'purchase_order_update', {
      entityId: purchaseOrder._id?.toString?.() || null,
      poNumber: purchaseOrder.poNumber
    });
    res.json({ purchaseOrder });
  } catch (error) {
    next(error);
  }
};

// ===== GET ALL RECEIVINGS =====
const getAllReceivings = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const receivings = await Receiving.find({ userId }).sort({ receivedDate: -1 }).lean();
    res.json({ receivings });
  } catch (error) {
    next(error);
  }
};

// ===== CREATE RECEIVING =====
const createReceiving = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const { poNumber, receivedDate, receivedBy, items, receivedItems, notes } = req.body;
    if (!poNumber || !receivedDate || !receivedBy || !items) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    const parsedReceivedDate = new Date(receivedDate);
    if (Number.isNaN(parsedReceivedDate.getTime())) {
      return res.status(400).json({ message: 'Invalid received date' });
    }
    const receivedDateOnly = new Date(parsedReceivedDate);
    receivedDateOnly.setHours(0, 0, 0, 0);
    if (receivedDateOnly < getStartOfToday()) {
      return res.status(400).json({ message: 'Received date cannot be earlier than today' });
    }
    const trimmedReceivedBy = receivedBy.trim();
    if (trimmedReceivedBy.length > 64) {
      return res.status(400).json({ message: 'Received by must be 64 characters or less' });
    }
    if (!RECEIVER_NAME_REGEX.test(trimmedReceivedBy)) {
      return res.status(400).json({ message: 'Received by must contain letters and spaces only' });
    }
    if ((notes || '').trim().length > 200) {
      return res.status(400).json({ message: 'Notes must be 200 characters or less' });
    }
    const receiving = new Receiving({
      userId,
      poNumber,
      receivedDate: parsedReceivedDate,
      receivedBy: trimmedReceivedBy,
      items,
      receivedItems: receivedItems || [],
      notes: (notes || '').trim()
    });
    await receiving.save();

    // Increment product stock for each received item
    if (receivedItems && receivedItems.length > 0) {
      for (const item of receivedItems) {
        if (item.productId && item.receivedQty > 0) {
          const product = await Product.findById(item.productId);
          if (product && product.userId.toString() === userId) {
            product.stock = (product.stock || 0) + item.receivedQty;
            await product.save(); // triggers pre-save hook to update status
          }
        }
      }
    }
    await safeAuditLog({
      req,
      entity: 'Receiving',
      action: 'Create',
      details: { receiving }
    });
    logSuspicious(req, 'sensitive_action', 'receiving_create', {
      entityId: receiving._id?.toString?.() || null,
      poNumber: receiving.poNumber
    });
    res.status(201).json({ receiving });
  } catch (error) {
    next(error);
  }
};

// ===== EXPORTS =====
const deletePurchaseOrder = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) return res.status(401).json({ message: 'Invalid user token' });
    const po = await PurchaseOrder.findOneAndDelete({ _id: req.params.id, userId });
    if (!po) return res.status(404).json({ message: 'Purchase order not found' });
    await safeAuditLog({
      req,
      entity: 'PurchaseOrder',
      action: 'Delete',
      details: { po }
    });
    logSuspicious(req, 'sensitive_action', 'purchase_order_delete', {
      entityId: po._id?.toString?.() || null,
      poNumber: po.poNumber
    });
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllPurchaseOrders,
  createPurchaseOrder,
  updatePurchaseOrder,
  getAllReceivings,
  createReceiving,
  deletePurchaseOrder
};
