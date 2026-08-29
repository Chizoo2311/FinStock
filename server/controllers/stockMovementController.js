const mongoose = require('mongoose');
const StockMovement = require('../models/StockMovement');
const Product = require('../models/Product');
const User = require('../models/User');
const { safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');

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
  try {
    const {
      product,
      type,
      quantity,
      reason,
      batch,
      supplier,
      reference,
      notes,
      currentStock
    } = req.body;

    // Validation
    if (!product || !type || quantity === undefined) {
      return res.status(400).json({ message: 'Product, type, and quantity are required' });
    }

    if (!['Stock In', 'Stock Out', 'Adjustment'].includes(type)) {
      return res.status(400).json({ message: 'Invalid movement type' });
    }

    // Verify product exists
    const prod = await Product.findOne({
      _id: product,
      userId: req.user.effectiveUserId
    });

    if (!prod) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const actorDisplayName = await getActorDisplayName(req);

    // Create movement
    const movementDate = new Date();
    const movement = new StockMovement({
      product,
      type,
      quantity: parseInt(quantity),
      reason: reason || '',
      batch: batch || '',
      supplier: supplier || '',
      reference: String(reference || '').trim(),
      notes: notes || '',
      performedBy: req.user.email || 'User',
      performedByName: actorDisplayName,
      date: movementDate,
      currentStock: parseInt(currentStock) || 0,
      userId: req.user.effectiveUserId
    });

    if (!movement.reference) {
      movement.reference = buildMovementReference({
        type,
        date: movementDate,
        fallbackSeed: `${product}${req.user.effectiveUserId}${quantity}`
      });
    }

    const saved = await movement.save();

    if (type === 'Stock Out' && ['Damage', 'Return'].includes(reason)) {
      prod.condition = reason === 'Damage' ? 'Damaged' : 'Returned';
      await prod.save();
    }

    // Populate product details for response
    await saved.populate('product', 'name sku');
    saved.reference = resolveMovementReference(saved);

    await safeAuditLog({
      req,
      entity: 'StockMovement',
      action: 'Create',
      details: { movement: saved }
    });
    logSuspicious(req, 'sensitive_action', 'stock_movement_create', {
      entityId: saved._id?.toString?.() || null,
      productId: saved.product?._id?.toString?.() || saved.product?.toString?.() || product
    });

    res.status(201).json({
      success: true,
      message: 'Stock movement recorded',
      movement: saved
    });
  } catch (error) {
    next(error);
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
