const CashAdjustment = require('../models/CashAdjustment');
const CashBalance = require('../models/CashBalance');
const { safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');

// ===== GET CASH BALANCE =====
const getCashBalance = async (req, res, next) => {
  try {
    const record = await CashBalance.findOne({ userId: req.user.effectiveUserId }).lean();
    res.json({
      success: true,
      balance: record || { openingBalance: 0 }
    });
  } catch (error) {
    next(error);
  }
};

// ===== UPDATE CASH BALANCE =====
const updateCashBalance = async (req, res, next) => {
  try {
    const openingBalance = Number(req.body?.openingBalance);
    if (Number.isNaN(openingBalance) || openingBalance < 0) {
      return res.status(400).json({ message: 'Opening balance must be a non-negative number' });
    }
    if (openingBalance > 99999999) {
      return res.status(400).json({ message: 'Opening balance must be 99,999,999 or less' });
    }

    const updated = await CashBalance.findOneAndUpdate(
      { userId: req.user.effectiveUserId },
      { openingBalance },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await safeAuditLog({
      req,
      entity: 'CashBalance',
      action: 'Update',
      details: { balance: updated }
    });
    logSuspicious(req, 'sensitive_action', 'cash_balance_update', {
      entityId: updated?._id?.toString?.() || null,
      openingBalance: updated?.openingBalance || 0
    });

    res.json({
      success: true,
      balance: updated
    });
  } catch (error) {
    next(error);
  }
};

// ===== GET CASH ADJUSTMENTS =====
const getCashAdjustments = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const filter = { userId: req.user.effectiveUserId };

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const adjustments = await CashAdjustment.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      adjustments
    });
  } catch (error) {
    next(error);
  }
};

// ===== CREATE CASH ADJUSTMENT =====
const createCashAdjustment = async (req, res, next) => {
  try {
    const { type, amount, reason, notes } = req.body || {};
    const normalizedType = type === 'remove' ? 'remove' : 'add';
    const normalizedAmount = Number(amount);

    if (Number.isNaN(normalizedAmount) || normalizedAmount <= 0) {
      return res.status(400).json({ message: 'Amount must be greater than zero' });
    }
    if (normalizedAmount > 99999999) {
      return res.status(400).json({ message: 'Amount must be 99,999,999 or less' });
    }

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'Reason is required' });
    }
    if (String(notes || '').trim().length > 500) {
      return res.status(400).json({ message: 'Notes must be 500 characters or less' });
    }

    const created = await CashAdjustment.create({
      type: normalizedType,
      amount: normalizedAmount,
      reason: String(reason).trim(),
      notes: String(notes || '').trim(),
      userId: req.user.effectiveUserId
    });

    await safeAuditLog({
      req,
      entity: 'CashAdjustment',
      action: 'Create',
      details: { adjustment: created }
    });
    logSuspicious(req, 'sensitive_action', 'cash_adjustment_create', {
      entityId: created?._id?.toString?.() || null,
      amount: created?.amount || 0,
      type: created?.type || ''
    });

    res.status(201).json({
      success: true,
      adjustment: created
    });
  } catch (error) {
    next(error);
  }
};

// ===== EXPORTS =====
module.exports = {
  getCashBalance,
  updateCashBalance,
  getCashAdjustments,
  createCashAdjustment
};
