const { resolveArchiveNames } = require('../utils/archiveNames');
const purchaseUnitCost = require('../utils/purchaseUnitCost');
const mongoose = require('mongoose');
const { generatePoNumber } = require('../utils/purchaseOrderNumber');
const Receiving = require('../models/Receiving');
const Product = require('../models/Product');
const PurchaseOrder = require('../models/PurchaseOrder');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const { paymentSummary, recordFullPayment } = require('../utils/supplierPayment');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const { actorFromRequest, createForAuthorizedUsers, formatMoney, notifyInventoryStateChange } = require('../utils/notifications');

// ===== HELPER FUNCTION =====
const getStartOfToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

const roundCurrency = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

// ===== GET ALL PURCHASE ORDERS =====
const getAllPurchaseOrders = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const purchaseOrders = await PurchaseOrder.find({ userId, archived: { $ne: true } }).sort({ createdAt: -1 }).lean();
    res.json({ purchaseOrders: purchaseOrders.map(order => ({ ...order, ...paymentSummary(order) })) });
  } catch (error) {
    next(error);
  }
};

// ===== CREATE PURCHASE ORDER =====
const createPurchaseOrder = async (req, res, next) => {
  let session;
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const { supplier, supplierId, itemDetails, expectedDelivery, notes } = req.body;
    const paymentArrangement = req.body.paymentArrangement || 'Pay Upon Receiving';
    if (!['Pay Now', 'Pay Upon Receiving'].includes(paymentArrangement)) return res.status(400).json({ message: 'Invalid payment arrangement' });
    if (paymentArrangement === 'Pay Now' && !req.body.clientRequestId) return res.status(400).json({ message: 'A request key is required for Pay Now.' });
    const clientRequestId = String(req.body?.clientRequestId || '').trim();
    if (clientRequestId) {
      const existingPurchaseOrder = await PurchaseOrder.findOne({ userId, clientRequestId }).lean();
      if (existingPurchaseOrder) {
        return res.status(200).json({ duplicate: true, purchaseOrder: existingPurchaseOrder });
      }
    }
    if (!supplier || !supplierId || !Array.isArray(itemDetails) || itemDetails.length === 0) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const selectedSupplier = await Supplier.findOne({
      _id: supplierId,
      userId,
      status: 'Active',
      archived: { $ne: true }
    }).select('_id company').lean();
    if (!selectedSupplier || selectedSupplier.company !== supplier) {
      return res.status(400).json({ message: 'The selected supplier is unavailable' });
    }

    const productIds = [...new Set(itemDetails.map((item) => String(item.productId || '')))];
    if (productIds.length !== itemDetails.length || itemDetails.some((item) => !Number.isSafeInteger(item.quantity) || item.quantity <= 0)) {
      return res.status(400).json({ message: 'Order items must be unique products with positive whole quantities' });
    }
    if (productIds.some((productId) => !mongoose.Types.ObjectId.isValid(productId))) {
      return res.status(400).json({ message: 'One or more selected products are invalid' });
    }

    const catalogProducts = await Product.find({
      _id: { $in: productIds },
      userId,
      archived: { $ne: true }
    }).select('_id name sku cost supplierName suppliers').lean();
    const productMap = new Map(catalogProducts.map((product) => [String(product._id), product]));

    if (productMap.size !== productIds.length) {
      return res.status(400).json({ message: 'One or more selected products are unavailable in Product Catalog' });
    }

    const supplierName = selectedSupplier.company.trim().toLowerCase();
    const unassociatedProducts = catalogProducts.filter((product) => {
      const hasAssociation = (product.suppliers || []).some((association) => (
        String(association.supplierId || '') === String(selectedSupplier._id)
        || String(association.name || '').trim().toLowerCase() === supplierName
      ));
      const hasLegacyAssociation = String(product.supplierName || '').trim().toLowerCase() === supplierName;
      return !hasAssociation && !hasLegacyAssociation;
    });
    if (unassociatedProducts.length > 0) {
      return res.status(400).json({
        message: `${unassociatedProducts.map((product) => product.name).join(', ')} cannot be ordered from ${selectedSupplier.company}`
      });
    }

    const normalizedItemDetails = itemDetails.map((item) => {
      const product = productMap.get(String(item.productId));
      const supplierAssociation = (product.suppliers || []).find((association) => (
        String(association.supplierId || '') === String(selectedSupplier._id)
        || String(association.name || '').trim().toLowerCase() === selectedSupplier.company.trim().toLowerCase()
      ));
      const quantity = item.quantity;
      // A supplier link without its own cost uses the product's catalog cost, as the order form shows.
      const unitCost = roundCurrency(purchaseUnitCost(product, supplierAssociation));
      return {
        productId: String(product._id),
        productName: product.name,
        sku: product.sku || '',
        quantity,
        unitCost
      };
    });
    const productsWithoutCost = normalizedItemDetails.filter((item) => item.unitCost <= 0);
    if (productsWithoutCost.length > 0) {
      return res.status(400).json({
        message: `Add a valid Product Catalog cost for: ${productsWithoutCost.map((item) => item.productName).join(', ')}`
      });
    }

    const items = normalizedItemDetails.reduce((sum, item) => sum + item.quantity, 0);
    const total = roundCurrency(normalizedItemDetails.reduce(
      (sum, item) => sum + (item.unitCost * item.quantity),
      0
    ));
    if (!Number.isSafeInteger(items) || !Number.isSafeInteger(Math.round(total * 100)) || total > 99999999) {
      return res.status(400).json({ message: 'Purchase order total must be 99,999,999 or less with valid whole quantities' });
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
    const poNumber = await generatePoNumber();
    const { actorId, actorName } = actorFromRequest(req);
    const purchaseOrderPayload = {
      clientRequestId: clientRequestId || undefined,
      userId,
      createdByName: actorName,
      createdById: actorId,
      poNumber,
      supplier,
      supplierId: selectedSupplier._id,
      items,
      itemDetails: normalizedItemDetails,
      total,
      paymentArrangement,
      expectedDelivery: expectedDelivery ? new Date(expectedDelivery) : undefined,
      notes: String(notes || '').trim(),
      actualReceivedDate: null,
      status: 'Pending'
    };
    let purchaseOrder;
    session = await mongoose.startSession();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await session.withTransaction(async () => {
          [purchaseOrder] = await PurchaseOrder.create([purchaseOrderPayload], { session });
          if (paymentArrangement === 'Pay Now') await recordFullPayment({ req, order: purchaseOrder, session, clientRequestId: `po:${clientRequestId}` });
          await logAudit({ req, session, entity: 'PurchaseOrder', action: 'Create', details: { purchaseOrder } });
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.poNumber || attempt === 2) throw error;
        purchaseOrderPayload.poNumber = await generatePoNumber();
      }
    }
    logSuspicious(req, 'sensitive_action', 'purchase_order_create', {
      entityId: purchaseOrder._id?.toString?.() || null,
      poNumber: purchaseOrder.poNumber
    });
    await createForAuthorizedUsers({
      ownerId: userId,
      permissionKey: 'supplyProcurement',
      actionPermissionKey: 'supplyProcurement',
      category: 'inventory',
      eventType: 'purchase_order_created',
      relatedModule: 'Supply & Procurement',
      severity: 'info',
      title: 'Purchase Order Created',
      description: `${purchaseOrder.poNumber} for ${purchaseOrder.supplier} was created for ${formatMoney(purchaseOrder.total)}.`,
      route: `/owner/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(purchaseOrder._id)}`,
      actionRoute: `/owner/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(purchaseOrder._id)}`,
      actionLabel: 'View purchase order',
      entityType: 'PurchaseOrder',
      entityId: String(purchaseOrder._id),
      reference: purchaseOrder.poNumber,
      context: purchaseOrder.supplier,
      ...actorFromRequest(req),
      metadata: {
        supplier: purchaseOrder.supplier,
        itemCount: Number(purchaseOrder.items || 0),
        amount: Number(purchaseOrder.total || 0),
        status: purchaseOrder.status,
        expectedDelivery: purchaseOrder.expectedDelivery || null
      },
      dedupeKey: `purchase-order-created:${purchaseOrder._id}`
    }).catch(() => null);
    res.status(201).json({ purchaseOrder });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (error?.code === 11000 && req.body?.clientRequestId) {
      const existingPurchaseOrder = await PurchaseOrder.findOne({
        userId: req.user?.effectiveUserId,
        clientRequestId: req.body.clientRequestId
      }).lean();
      if (existingPurchaseOrder) {
        return res.status(200).json({ duplicate: true, purchaseOrder: existingPurchaseOrder });
      }
    }
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) {
      return res.status(503).json({
        message: 'Purchase order creation is temporarily unavailable because safe transaction processing is not ready. No purchase order was created. Try again later.'
      });
    }
    next(error);
  } finally {
    if (session) session.endSession();
  }
};

// ===== UPDATE PURCHASE ORDER =====
const updatePurchaseOrder = async (req, res, next) => {
  let session;
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const updates = { ...(req.body || {}) };
    if (!Object.keys(updates).length || Object.keys(updates).some((key) => !['notes', 'expectedDelivery', 'status'].includes(key))) {
      return res.status(400).json({ message: 'Only notes, expected delivery, or cancellation can be changed. Create a new order to change order lines.' });
    }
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
    if (updates.status && updates.status !== 'Cancelled') {
      return res.status(400).json({ message: 'Purchase order fulfillment status is calculated from receiving records' });
    }
    let purchaseOrder;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      purchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, userId }).session(session);
      if (!purchaseOrder) throw Object.assign(new Error('Purchase order not found'), { statusCode: 404 });
      if (purchaseOrder.archived || purchaseOrder.status !== 'Pending') {
        throw Object.assign(new Error('Only active pending purchase orders can be edited or cancelled. No records changed.'), { statusCode: 409 });
      }
      if (updates.status === 'Cancelled' && purchaseOrder.amountPaid > 0) {
        throw Object.assign(new Error('An order with supplier payments cannot be cancelled.'), { statusCode: 409 });
      }
      const receipt = await Receiving.exists({ userId, $or: [{ purchaseOrderId: purchaseOrder._id }, { poNumber: purchaseOrder.poNumber }] }).session(session);
      if (receipt) throw Object.assign(new Error('Receiving has already begun. The order cannot be changed.'), { statusCode: 409 });
      Object.assign(purchaseOrder, updates);
      await purchaseOrder.save({ session });
      await logAudit({ req, session, entity: 'PurchaseOrder', action: updates.status === 'Cancelled' ? 'Cancel' : 'Update', details: { purchaseOrder } });
    });
    logSuspicious(req, 'sensitive_action', 'purchase_order_update', {
      entityId: purchaseOrder._id?.toString?.() || null,
      poNumber: purchaseOrder.poNumber
    });
    res.json({ purchaseOrder });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) {
      return res.status(503).json({ message: 'Safe transaction processing is unavailable. No purchase order was changed. Try again later.' });
    }
    next(error);
  } finally {
    if (session) await session.endSession();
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
  let session;
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }
    const { poNumber, receivedDate, receivedItems, supplierDocumentReference, notes } = req.body;
    if (req.body.recordFullPayment && !req.body.clientRequestId) return res.status(400).json({ message: 'A request key is required when recording payment.' });
    const clientRequestId = String(req.body?.clientRequestId || '').trim();
    if (clientRequestId) {
      const existingReceiving = await Receiving.findOne({ userId, clientRequestId }).lean();
      if (existingReceiving) {
        const existingPurchaseOrder = await PurchaseOrder.findOne({ _id: existingReceiving.purchaseOrderId, userId }).lean();
        return res.status(200).json({ duplicate: true, receiving: existingReceiving, purchaseOrder: existingPurchaseOrder });
      }
    }
    if (!poNumber || !receivedDate || !Array.isArray(receivedItems)) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    const parsedReceivedDate = new Date(receivedDate);
    if (Number.isNaN(parsedReceivedDate.getTime())) {
      return res.status(400).json({ message: 'Invalid received date' });
    }
    const now = new Date();
    if (parsedReceivedDate > now) {
      return res.status(400).json({ message: 'Received date and time cannot be in the future. No items were received.' });
    }
    const actorName = String(req.user?.fullName || '').trim();
    if (!actorName) {
      return res.status(400).json({ message: 'Update your account full name before receiving items. Nothing was changed.' });
    }
    if ((notes || '').trim().length > 200) {
      return res.status(400).json({ message: 'Notes must be 200 characters or less' });
    }
    let receiving;
    let purchaseOrder;
    let inventoryStateChanges = [];

    session = await mongoose.startSession();
    await session.withTransaction(async () => {
        inventoryStateChanges = [];
        purchaseOrder = await PurchaseOrder.findOne({ poNumber, userId }).session(session);
        if (!purchaseOrder) throw Object.assign(new Error('Purchase order not found'), { statusCode: 404 });
        const orderCreatedAt = new Date(purchaseOrder.createdAt);
        if (!purchaseOrder.createdAt || Number.isNaN(orderCreatedAt.getTime())) throw Object.assign(new Error('Purchase order creation time is unavailable. No items were received.'), { statusCode: 409 });
        if (parsedReceivedDate < orderCreatedAt) throw Object.assign(new Error('Received date and time cannot be earlier than purchase order creation. No items were received.'), { statusCode: 400 });
        if (purchaseOrder.archived) throw Object.assign(new Error('Archived purchase orders cannot receive items'), { statusCode: 409 });
        if (purchaseOrder.status === 'Cancelled') throw Object.assign(new Error('Cancelled purchase orders cannot receive items'), { statusCode: 400 });
        if (purchaseOrder.status === 'Received') throw Object.assign(new Error('This purchase order is already fully received'), { statusCode: 400 });

        const orderedByProduct = new Map(purchaseOrder.itemDetails.map((item) => [String(item.productId), item]));
        const priorReceipts = await Receiving.aggregate([
          { $match: { userId: new mongoose.Types.ObjectId(userId), $or: [{ purchaseOrderId: purchaseOrder._id }, { poNumber: purchaseOrder.poNumber }] } },
          { $unwind: '$receivedItems' },
          { $group: { _id: '$receivedItems.productId', quantity: { $sum: '$receivedItems.receivedQty' } } }
        ]).session(session);
        const previouslyReceived = new Map(priorReceipts.map((item) => [String(item._id), item.quantity]));
        const submittedProductIds = new Set();
        const normalizedItems = receivedItems.map((item) => {
          const productId = String(item.productId || '');
          const orderedItem = orderedByProduct.get(productId);
          const quantity = Number(item.receivedQty);
          if (!orderedItem || !Number.isInteger(quantity) || quantity <= 0 || submittedProductIds.has(productId)) {
            throw Object.assign(new Error('Receipt items must be unique purchase order products with valid quantities'), { statusCode: 400 });
          }
          submittedProductIds.add(productId);
          const previousQty = previouslyReceived.get(productId) || 0;
          const remainingQty = Number(orderedItem.quantity) - previousQty;
          if (quantity > remainingQty) throw Object.assign(new Error(`${orderedItem.productName} exceeds the remaining quantity`), { statusCode: 400 });
          return { productId, productName: orderedItem.productName, sku: orderedItem.sku || '', orderedQty: orderedItem.quantity, previousReceivedQty: previousQty, receivedQty: quantity, remainingQty: remainingQty - quantity };
        });
        if (!normalizedItems.length) throw Object.assign(new Error('Receive at least one item'), { statusCode: 400 });

        const movements = [];
        for (const item of normalizedItems) {
          const product = await Product.findOne({ _id: item.productId, userId, archived: { $ne: true } }).session(session);
          if (!product) throw Object.assign(new Error(`${item.productName} is no longer available`), { statusCode: 400 });
          const previousStatus = product.status;
          product.stock += item.receivedQty;
          await product.save({ session });
          inventoryStateChanges.push({ product, previousStatus });
          movements.push({ product: product._id, type: 'Stock In', quantity: item.receivedQty, reason: 'Purchase Order Receiving', supplier: purchaseOrder.supplier, reference: purchaseOrder.poNumber, notes: `Receiving for ${purchaseOrder.poNumber}`, performedBy: req.user?.email || '', performedByName: actorName, date: parsedReceivedDate, currentStock: product.stock, userId });
        }

        const cumulativeReceived = new Map(previouslyReceived);
        normalizedItems.forEach((item) => cumulativeReceived.set(item.productId, (cumulativeReceived.get(item.productId) || 0) + item.receivedQty));
        const isComplete = purchaseOrder.itemDetails.every((item) => (cumulativeReceived.get(String(item.productId)) || 0) >= item.quantity);
        purchaseOrder.status = isComplete ? 'Received' : 'Partial';
        purchaseOrder.actualReceivedDate = isComplete ? parsedReceivedDate : null;
        await purchaseOrder.save({ session });
        if ((isComplete || req.body.recordFullPayment) && paymentSummary(purchaseOrder).paymentStatus !== 'Paid') {
          if (!clientRequestId) throw Object.assign(new Error('A request key is required when recording payment. Nothing was changed.'), { statusCode: 400 });
          await recordFullPayment({ req, order: purchaseOrder, session, clientRequestId: `receiving:${clientRequestId}` });
        }

        [receiving] = await Receiving.create([{ clientRequestId: clientRequestId || undefined, userId, poNumber: purchaseOrder.poNumber, purchaseOrderId: purchaseOrder._id, supplier: purchaseOrder.supplier, receivedDate: parsedReceivedDate, receivedBy: actorName, items: normalizedItems.reduce((sum, item) => sum + item.receivedQty, 0), receivedItems: normalizedItems, supplierDocumentReference: String(supplierDocumentReference || '').trim(), notes: (notes || '').trim() }], { session });
        await StockMovement.insertMany(movements, { session });
        await logAudit({
          req,
          session,
          entity: 'Receiving',
          action: 'Create',
          details: { receiving }
        });
    });
    logSuspicious(req, 'sensitive_action', 'receiving_create', {
      entityId: receiving._id?.toString?.() || null,
      poNumber: receiving.poNumber
    });
    await Promise.all(inventoryStateChanges.map(({ product, previousStatus }) => (
      notifyInventoryStateChange({ ownerId: userId, product, previousStatus }).catch(() => null)
    )));
    await createForAuthorizedUsers({
      ownerId: userId,
      permissionKey: 'supplyProcurement',
      actionPermissionKey: 'supplyProcurement',
      category: 'inventory',
      eventType: purchaseOrder.status === 'Received' ? 'purchase_order_fully_received' : 'purchase_order_partially_received',
      relatedModule: 'Supply & Procurement',
      severity: purchaseOrder.status === 'Received' ? 'success' : 'info',
      title: purchaseOrder.status === 'Received' ? 'Purchase Order Fully Received' : 'Purchase Order Partially Received',
      description: purchaseOrder.status === 'Received'
        ? `${purchaseOrder.poNumber} from ${purchaseOrder.supplier} was fully received. ${receiving.items} units were recorded in this receipt.`
        : `${purchaseOrder.poNumber} from ${purchaseOrder.supplier} was partially received. ${receiving.items} units were recorded and some items remain outstanding.`,
      route: `/owner/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(purchaseOrder._id)}`,
      actionRoute: `/owner/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(purchaseOrder._id)}`,
      actionLabel: 'View purchase order',
      entityType: 'PurchaseOrder',
      entityId: String(purchaseOrder._id),
      reference: purchaseOrder.poNumber,
      context: purchaseOrder.supplier,
      ...actorFromRequest(req),
      metadata: {
        supplier: purchaseOrder.supplier,
        receivedQuantity: Number(receiving.items || 0),
        status: purchaseOrder.status,
        receivingId: String(receiving._id),
        receivedBy: receiving.receivedBy,
        receivedAt: receiving.receivedDate
      },
      dedupeKey: `purchase-order-${purchaseOrder.status.toLowerCase()}:${purchaseOrder._id}`
    }).catch(() => null);
    res.status(201).json({ receiving, purchaseOrder });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (error?.code === 11000 && req.body?.clientRequestId) {
      const existingReceiving = await Receiving.findOne({
        userId: req.user?.effectiveUserId,
        clientRequestId: req.body.clientRequestId
      }).lean();
      if (existingReceiving) {
        const existingPurchaseOrder = await PurchaseOrder.findOne({
          _id: existingReceiving.purchaseOrderId,
          userId: req.user?.effectiveUserId
        }).lean();
        return res.status(200).json({ duplicate: true, receiving: existingReceiving, purchaseOrder: existingPurchaseOrder });
      }
    }
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) {
      return res.status(503).json({
        message: 'Receiving is temporarily unavailable because safe transaction processing is not ready. Inventory was not changed. Try again later.'
      });
    }
    next(error);
  } finally {
    if (session) session.endSession();
  }
};

const getArchivedPurchaseOrders = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    const purchaseOrders = await PurchaseOrder.find({ userId, archived: true, archiveDeletedAt: null }).sort({ archivedAt: -1 }).lean();
    res.json({ purchaseOrders: (await resolveArchiveNames(purchaseOrders, userId)).map(order => ({ ...order, ...paymentSummary(order) })) });
  } catch (error) { next(error); }
};

const restorePurchaseOrder = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    const purchaseOrder = await PurchaseOrder.findOneAndUpdate({ _id: req.params.id, userId, archived: true, archiveDeletedAt: null }, { $set: { archived: false, archivedAt: null, archivedBy: '' } }, { new: true }).lean();
    if (!purchaseOrder) return res.status(404).json({ message: 'Archived purchase order not found' });
    res.json({ purchaseOrder });
  } catch (error) { next(error); }
};

// ===== EXPORTS =====
const deletePurchaseOrder = async (req, res, next) => {
  try {
    const userId = req.user?.effectiveUserId;
    if (!userId) return res.status(401).json({ message: 'Invalid user token' });
    const po = await PurchaseOrder.findOneAndUpdate(
      { _id: req.params.id, userId, archived: { $ne: true } },
      { $set: { archived: true, archivedAt: new Date(), archivedBy: req.user?.fullName || req.user?.email || 'Unknown user' } },
      { new: true }
    );
    if (!po) return res.status(404).json({ message: 'Purchase order not found' });
    await safeAuditLog({
      req,
      entity: 'PurchaseOrder',
      action: 'Archive',
      details: { po }
    });
    logSuspicious(req, 'sensitive_action', 'purchase_order_delete', {
      entityId: po._id?.toString?.() || null,
      poNumber: po.poNumber
    });
    res.json({ success: true, purchaseOrder: po });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllPurchaseOrders,
  getArchivedPurchaseOrders,
  restorePurchaseOrder,
  createPurchaseOrder,
  updatePurchaseOrder,
  getAllReceivings,
  createReceiving,
  deletePurchaseOrder
};
