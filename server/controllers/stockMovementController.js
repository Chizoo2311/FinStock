const mongoose = require('mongoose');
const StockMovement = require('../models/StockMovement');
const Product = require('../models/Product');
const User = require('../models/User');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const { notifyInventoryStateChange } = require('../utils/notifications');

const MOVEMENT_REFERENCE_PREFIX = {
  'Stock In': 'SI',
  'Stock Out': 'SO',
  Adjustment: 'ADJ'
};

const formatReferenceDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '00000000';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

const buildMovementReference = ({ type, date, id, fallbackSeed }) => {
  const prefix = MOVEMENT_REFERENCE_PREFIX[type] || 'MOV';
  const normalizedId = String(id || fallbackSeed || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = normalizedId ? normalizedId.slice(-6) : '000000';
  return `${prefix}-${formatReferenceDate(date)}-${suffix}`;
};

const resolveMovementReference = (movement) => {
  const existingReference = String(movement?.reference || '').trim();
  if (existingReference) return existingReference;

  return buildMovementReference({
    type: movement?.type,
    date: movement?.date,
    id: movement?._id || movement?.id,
    fallbackSeed: movement?.product?._id || movement?.product || movement?.performedBy
  });
};

const getActorDisplayName = async (req) => {
  const tokenName = String(req?.user?.fullName || '').trim();
  if (tokenName) return tokenName;

  const actorId = req?.user?.id || req?.user?._id;
  if (actorId) {
    const actor = await User.findById(actorId).select('fullName ownerEmailAddress businessEmail').lean();
    const actorName = String(actor?.fullName || '').trim();
    if (actorName) return actorName;
  }

  return '';
};

const enrichPerformerNames = async (movements) => {
  const movementList = Array.isArray(movements) ? movements : [];
  const performerEmails = Array.from(new Set(
    movementList
      .filter((movement) => !String(movement?.performedByName || '').trim())
      .map((movement) => String(movement?.performedBy || '').trim().toLowerCase())
      .filter((value) => value.includes('@'))
  ));

  if (!performerEmails.length) return movementList;

  const users = await User.find({
    $or: [
      { ownerEmailAddress: { $in: performerEmails } },
      { businessEmail: { $in: performerEmails } }
    ]
  }).select('fullName ownerEmailAddress businessEmail').lean();

  const nameByEmail = new Map();
  users.forEach((user) => {
    const fullName = String(user?.fullName || '').trim();
    if (!fullName) return;

    const ownerEmail = String(user?.ownerEmailAddress || '').trim().toLowerCase();
    const businessEmail = String(user?.businessEmail || '').trim().toLowerCase();
    if (ownerEmail) nameByEmail.set(ownerEmail, fullName);
    if (businessEmail) nameByEmail.set(businessEmail, fullName);
  });

  return movementList.map((movement) => {
    const performerEmail = String(movement?.performedBy || '').trim().toLowerCase();
    const performedByName = String(movement?.performedByName || nameByEmail.get(performerEmail) || '').trim();
    const enrichedMovement = {
      ...movement,
      reference: resolveMovementReference(movement)
    };
    return performedByName ? { ...enrichedMovement, performedByName } : enrichedMovement;
  });
};

// ===== CREATE STOCK MOVEMENT =====
const createMovement = async (req, res, next) => {
  let session;
  try {
    const {
      clientRequestId,
      product,
      type,
      direction,
      quantity,
      reason,
      batch,
      supplier,
      reference,
      notes
    } = req.body;

    // Validation
    if (!product || !type || quantity === undefined) {
      return res.status(400).json({ message: 'Product, type, and quantity are required' });
    }

    if (!['Stock In', 'Stock Out', 'Adjustment'].includes(type)) {
      return res.status(400).json({ message: 'Invalid movement type' });
    }
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0 || parsedQuantity > 99999) {
      return res.status(400).json({ message: 'Quantity must be a whole number between 1 and 99,999' });
    }
    if (type === 'Adjustment' && !['increase', 'decrease'].includes(direction)) {
      return res.status(400).json({ message: 'Choose whether the adjustment increases or decreases stock' });
    }

    const requestKey = String(clientRequestId || '').trim();
    if (requestKey) {
      const existing = await StockMovement.findOne({ userId: req.user.effectiveUserId, clientRequestId: requestKey })
        .populate('product', 'name sku');
      if (existing) {
        return res.status(200).json({ success: true, duplicate: true, message: 'Stock movement was already recorded', movement: existing });
      }
    }

    const actorDisplayName = await getActorDisplayName(req);
    let movement;
    let productAfter;
    let previousStatus;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const prod = await Product.findOne({
        _id: product,
        userId: req.user.effectiveUserId,
        archived: { $ne: true }
      }).session(session);
      if (!prod) {
        throw Object.assign(new Error('This product is no longer available. Refresh the product list and select another item.'), { statusCode: 404 });
      }

      const decreasesStock = type === 'Stock Out' || (type === 'Adjustment' && direction === 'decrease');
      if (decreasesStock && Number(prod.stock || 0) < parsedQuantity) {
        throw Object.assign(new Error(`Only ${Number(prod.stock || 0).toLocaleString()} units of ${prod.name} are available. Reduce the quantity or refresh the record.`), { statusCode: 409 });
      }

      previousStatus = prod.status;
      prod.stock = Number(prod.stock || 0) + (decreasesStock ? -parsedQuantity : parsedQuantity);
      if (type === 'Stock Out' && ['Damage', 'Return'].includes(reason)) {
        prod.condition = reason === 'Damage' ? 'Damaged' : 'Returned';
      }
      await prod.save({ session });
      productAfter = prod;

      const movementDate = new Date();
      movement = new StockMovement({
        clientRequestId: requestKey || undefined,
        product,
        type,
        direction: type === 'Adjustment' ? direction : '',
        quantity: parsedQuantity,
        reason: reason || '',
        batch: batch || '',
        supplier: supplier || '',
        reference: String(reference || '').trim(),
        notes: notes || '',
        performedBy: req.user.email || 'User',
        performedByName: actorDisplayName,
        date: movementDate,
        currentStock: prod.stock,
        userId: req.user.effectiveUserId
      });

      if (!movement.reference) {
        movement.reference = buildMovementReference({
          type,
          date: movementDate,
          fallbackSeed: `${product}${req.user.effectiveUserId}${parsedQuantity}${requestKey}`
        });
      }
      await movement.save({ session });
      await logAudit({
        req,
        session,
        entity: 'StockMovement',
        action: 'Create',
        details: { movement }
      });
    });

    // Populate product details for response
    await movement.populate('product', 'name sku');
    movement.reference = resolveMovementReference(movement);

    logSuspicious(req, 'sensitive_action', 'stock_movement_create', {
      entityId: movement._id?.toString?.() || null,
      productId: movement.product?._id?.toString?.() || movement.product?.toString?.() || product
    });
    await notifyInventoryStateChange({
      ownerId: req.user.effectiveUserId,
      product: productAfter,
      previousStatus
    }).catch(() => null);

    res.status(201).json({
      success: true,
      message: 'Stock movement recorded',
      movement
    });
  } catch (error) {
    if (error?.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (error?.code === 11000 && req.body?.clientRequestId) {
      const existing = await StockMovement.findOne({
        userId: req.user.effectiveUserId,
        clientRequestId: req.body.clientRequestId
      }).populate('product', 'name sku');
      if (existing) return res.status(200).json({ success: true, duplicate: true, message: 'Stock movement was already recorded', movement: existing });
    }
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) {
      return res.status(503).json({
        message: 'Stock updates are temporarily unavailable because safe transaction processing is not ready. Inventory was not changed. Try again later.'
      });
    }
    next(error);
  } finally {
    if (session) session.endSession();
  }
};

// ===== GET ALL MOVEMENTS =====
const getAllMovements = async (req, res, next) => {
  try {
    const { type, startDate, endDate } = req.query;

    // Build filter
    const filter = { userId: req.user.effectiveUserId };

    if (type && type !== 'all') {
      filter.type = type;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        filter.date.$gte = new Date(startDate);
      }
      if (endDate) {
        filter.date.$lte = new Date(endDate);
      }
    }

    const movements = await StockMovement.find(filter)
      .populate('product', 'name sku category')
      .sort({ date: -1 })
      .lean();
    const enrichedMovements = await enrichPerformerNames(movements);

    res.json({
      success: true,
      movements: enrichedMovements,
      count: enrichedMovements.length
    });
  } catch (error) {
    next(error);
  }
};

// ===== GET SINGLE MOVEMENT =====
const getMovement = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid movement ID' });
    }

    const movement = await StockMovement.findOne({
      _id: id,
      userId: req.user.effectiveUserId
    }).populate('product', 'name sku');

    if (!movement) {
      return res.status(404).json({ message: 'Movement not found' });
    }

    res.json({
      success: true,
      movement
    });
  } catch (error) {
    next(error);
  }
};

// ===== DELETE MOVEMENT =====
const deleteMovement = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid movement ID' });
    }

    const movement = await StockMovement.findOneAndDelete({
      _id: id,
      userId: req.user.effectiveUserId
    });

    if (!movement) {
      return res.status(404).json({ message: 'Movement not found' });
    }

    await safeAuditLog({
      req,
      entity: 'StockMovement',
      action: 'Delete',
      details: { movement }
    });
    logSuspicious(req, 'sensitive_action', 'stock_movement_delete', {
      entityId: movement._id?.toString?.() || null,
      productId: movement.product?._id?.toString?.() || movement.product?.toString?.() || null
    });

    res.json({
      success: true,
      message: 'Movement deleted'
    });
  } catch (error) {
    next(error);
  }
};

// ===== GET STATISTICS =====
const getStatsSummary = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await StockMovement.aggregate([
      {
        $match: {
          userId: mongoose.Types.ObjectId(req.user.effectiveUserId),
          date: { $gte: today }
        }
      },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$quantity' }
        }
      }
    ]);

    const summary = {
      stockIn: 0,
      stockOut: 0,
      adjustments: 0
    };

    stats.forEach(stat => {
      if (stat._id === 'Stock In') summary.stockIn = stat.total;
      else if (stat._id === 'Stock Out') summary.stockOut = stat.total;
      else if (stat._id === 'Adjustment') summary.adjustments = stat.total;
    });

    res.json({
      success: true,
      stats: summary,
      netChange: summary.stockIn - summary.stockOut
    });
  } catch (error) {
    next(error);
  }
};

// ===== EXPORTS =====
module.exports = {
  createMovement,
  getAllMovements,
  getMovement,
  deleteMovement,
  getStatsSummary
};
