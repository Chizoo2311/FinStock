const CashAdjustment = require('../models/CashAdjustment');
const CashBalance = require('../models/CashBalance');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const Sale = require('../models/Sale');
const { safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const {
  getBusinessDateKey,
  getBusinessDayBounds,
  getBusinessDayBoundsFromKey,
  resolveDateRange,
  getBusinessTimeZone
} = require('../utils/businessTime');
const {
  calculateDrawerPosition,
  isCompletedSale,
  reconciliationStatus,
  roundCurrency
} = require('../utils/cashAccounting');

const getActorLabel = (req) => (
  String(
    req?.user?.fullName
    || req?.user?.name
    || req?.user?.email
    || req?.user?.ownerEmailAddress
    || req?.user?.businessEmail
    || 'Unknown user'
  ).trim()
);

const mapAdjustment = (adjustment) => ({
  id: String(adjustment?._id || ''),
  dateTime: adjustment?.createdAt || null,
  type: adjustment?.type === 'remove' ? 'Cash Out' : 'Cash In',
  typeKey: adjustment?.type === 'remove' ? 'remove' : 'add',
  reason: adjustment?.reason || 'Other',
  amount: roundCurrency(adjustment?.amount || 0),
  remarks: adjustment?.notes || '',
  adjustedBy: adjustment?.adjustedBy || '',
  createdAt: adjustment?.createdAt || null
});

const buildSalesActivity = (sales, search = '') => {
  const searchValue = String(search || '').trim().toLowerCase();

  return sales
    .filter((sale) => isCompletedSale(sale))
    .map((sale) => {
      const idText = String(sale?._id || '');
      const transactionNo = `TXN-${String(sale?.createdAt ? new Date(sale.createdAt).getFullYear() : new Date().getFullYear())}-${idText.slice(-4).toUpperCase() || '0000'}`;
      const customer = String(sale?.customerName || '').trim() || 'Walk-in Customer';
      return {
        id: idText,
        transactionNo,
        dateTime: sale?.createdAt || null,
        customer,
        saleTotal: roundCurrency(sale?.total || 0),
        amountTendered: roundCurrency(sale?.amountTendered || sale?.total || 0),
        changeGiven: roundCurrency(sale?.changeAmount || 0),
        netCashAdded: roundCurrency(sale?.total || 0),
        processedBy: sale?.processedBy || '',
        status: sale?.status || 'Completed'
      };
    })
    .filter((row) => {
      if (!searchValue) return true;
      return [
        row.transactionNo,
        row.customer,
        row.processedBy,
        row.status
      ].some((value) => String(value || '').toLowerCase().includes(searchValue));
    })
    .sort((a, b) => new Date(b.dateTime || 0).getTime() - new Date(a.dateTime || 0).getTime());
};

const buildLedger = ({ sales, adjustments, openingEntries, search, activityType, timeZone }) => {
  const rows = [];
  openingEntries.forEach((openingEntry) => {
    rows.push({
      dateTime: openingEntry.businessDayStart,
      reference: `OPEN-${openingEntry.effectiveDate}`,
      type: 'Opening Balance',
      description: `Opening cash for ${openingEntry.effectiveDate}`,
      cashIn: roundCurrency(openingEntry.amount || 0),
      cashOut: 0,
      openingAmount: roundCurrency(openingEntry.amount || 0),
      businessDate: openingEntry.effectiveDate,
      stableId: String(openingEntry._id || openingEntry.enteredAt || openingEntry.effectiveDate)
    });
  });

  sales
    .filter((sale) => isCompletedSale(sale))
    .forEach((sale) => {
      rows.push({
        dateTime: sale.createdAt,
        reference: `TXN-${String(sale._id || '').slice(-4).toUpperCase() || '0000'}`,
        type: 'Cash Sale',
        description: String(sale.customerName || '').trim() || 'Walk-in Customer',
        cashIn: roundCurrency(sale.total || 0),
        cashOut: 0,
        businessDate: getBusinessDateKey(sale.createdAt, timeZone),
        stableId: String(sale._id || '')
      });
    });

  adjustments.forEach((adjustment) => {
    rows.push({
      dateTime: adjustment.createdAt,
      reference: `ADJ-${String(adjustment._id || '').slice(-4).toUpperCase() || '0000'}`,
      type: adjustment.type === 'remove' ? 'Cash Adjustment Out' : 'Cash Adjustment In',
      description: adjustment.reason || 'Cash adjustment',
      cashIn: adjustment.type === 'remove' ? 0 : roundCurrency(adjustment.amount || 0),
      cashOut: adjustment.type === 'remove' ? roundCurrency(adjustment.amount || 0) : 0,
      businessDate: getBusinessDateKey(adjustment.createdAt, timeZone),
      stableId: String(adjustment._id || '')
    });
  });

  const searchValue = String(search || '').trim().toLowerCase();
  const ordered = rows
    .sort((a, b) => {
      const timeDiff = new Date(a.dateTime || 0).getTime() - new Date(b.dateTime || 0).getTime();
      if (timeDiff !== 0) return timeDiff;
      if (a.type === 'Opening Balance' && b.type !== 'Opening Balance') return -1;
      if (b.type === 'Opening Balance' && a.type !== 'Opening Balance') return 1;
      return String(a.stableId).localeCompare(String(b.stableId));
    });

  let runningBalance = null;
  let activeBusinessDate = null;
  return ordered.map((row) => {
    if (activeBusinessDate !== row.businessDate) {
      activeBusinessDate = row.businessDate;
      runningBalance = null;
    }
    if (row.type === 'Opening Balance') {
      runningBalance = row.openingAmount;
    } else if (runningBalance !== null) {
      runningBalance = roundCurrency(runningBalance + row.cashIn - row.cashOut);
    }
    const { openingAmount, stableId, ...ledgerRow } = row;
    return { ...ledgerRow, runningBalance };
  }).filter((row) => {
    const type = String(activityType || 'all');
    if (type === 'in' && !row.cashIn) return false;
    if (type === 'out' && !row.cashOut) return false;
    if (type === 'opening' && row.type !== 'Opening Balance') return false;
    if (type === 'sales' && row.type !== 'Cash Sale') return false;
    if (type === 'adjustments' && !row.type.startsWith('Cash Adjustment')) return false;
    if (!searchValue) return true;
    return [row.reference, row.type, row.description].some((value) => String(value || '').toLowerCase().includes(searchValue));
  });
};

const buildCashChart = ({ sales, adjustments, range, timeZone }) => {
  const activity = [
    ...sales.filter(isCompletedSale).map((sale) => ({ dateTime: sale.createdAt, cashIn: Number(sale.total || 0), cashOut: 0 })),
    ...adjustments.map((adjustment) => ({
      dateTime: adjustment.createdAt,
      cashIn: adjustment.type === 'remove' ? 0 : Number(adjustment.amount || 0),
      cashOut: adjustment.type === 'remove' ? Number(adjustment.amount || 0) : 0
    }))
  ];
  if (!activity.length) return { resolution: range.startKey === range.endKey ? 'hourly' : 'daily', points: [] };

  const hourly = range.startKey === range.endKey;
  const groups = new Map();
  activity.forEach((event) => {
    const date = new Date(event.dateTime);
    const key = hourly
      ? new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hour12: false }).format(date)
      : getBusinessDateKey(date, timeZone);
    const current = groups.get(key) || { key, cashIn: 0, cashOut: 0 };
    current.cashIn = roundCurrency(current.cashIn + event.cashIn);
    current.cashOut = roundCurrency(current.cashOut + event.cashOut);
    groups.set(key, current);
  });

  const points = Array.from(groups.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((item) => ({
      date: hourly ? `${String(Number(item.key) % 24).padStart(2, '0')}:00` : item.key,
      cashIn: item.cashIn,
      cashOut: item.cashOut,
      netCashMovement: roundCurrency(item.cashIn - item.cashOut)
    }));
  return { resolution: hourly ? 'hourly' : 'daily', points };
};

const getBusinessDayPosition = async ({ userId, businessDate, timeZone, through = null }) => {
  const bounds = getBusinessDayBoundsFromKey(businessDate, timeZone);
  if (!bounds) return null;
  const end = through && through < bounds.end ? through : bounds.end;
  const [opening, sales, adjustments] = await Promise.all([
    CashOpeningBalance.findOne({ userId, effectiveDate: businessDate }).sort({ enteredAt: -1 }).lean(),
    Sale.find({ userId, createdAt: { $gte: bounds.start, $lt: end } }).lean(),
    CashAdjustment.find({ userId, createdAt: { $gte: bounds.start, $lt: end } }).lean()
  ]);
  return {
    opening,
    sales,
    adjustments,
    position: calculateDrawerPosition({ openingAmount: opening?.amount || 0, sales, adjustments })
  };
};

// ===== GET CASH BALANCE =====
const getCashBalance = async (req, res, next) => {
  try {
    const timeZone = getBusinessTimeZone();
    const todayKey = getBusinessDateKey(new Date(), timeZone);
    const openingEntry = await CashOpeningBalance.findOne({
      userId: req.user.effectiveUserId,
      effectiveDate: todayKey
    })
      .sort({ enteredAt: -1 })
      .lean();
    const record = await CashBalance.findOne({ userId: req.user.effectiveUserId }).lean();
    const legacyAmount = record?.updatedAt && getBusinessDateKey(record.updatedAt, timeZone) === todayKey
      ? record.openingBalance
      : 0;
    res.json({
      success: true,
      balance: {
        openingBalance: openingEntry?.amount ?? legacyAmount,
        effectiveDate: openingEntry?.effectiveDate || todayKey,
        enteredBy: openingEntry?.enteredBy || '',
        enteredAt: openingEntry?.enteredAt || null,
        updatedAt: record?.updatedAt || null
      }
    });
  } catch (error) {
    next(error);
  }
};

// ===== UPDATE CASH BALANCE =====
const updateCashBalance = async (req, res, next) => {
  try {
    const openingBalance = Number(req.body?.openingBalance);
    const timeZone = getBusinessTimeZone();
    // Opening cash is a business-day snapshot, never a back-dated filtered report value.
    const effectiveDate = getBusinessDateKey(new Date(), timeZone);
    const reason = String(req.body?.reason || '').trim();
    if (Number.isNaN(openingBalance) || openingBalance < 0) {
      return res.status(400).json({ message: 'Opening balance must be a non-negative number' });
    }
    if (openingBalance > 99999999) {
      return res.status(400).json({ message: 'Opening balance must be 99,999,999 or less' });
    }

    const previousEntry = await CashOpeningBalance.findOne({
      userId: req.user.effectiveUserId,
      effectiveDate
    }).sort({ enteredAt: -1 });
    if (previousEntry && !reason) {
      return res.status(400).json({ message: 'A reason is required when updating opening cash' });
    }

    const updated = await CashBalance.findOneAndUpdate(
      { userId: req.user.effectiveUserId },
      { openingBalance },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const historyEntry = await CashOpeningBalance.create({
      userId: req.user.effectiveUserId,
      amount: openingBalance,
      effectiveDate,
      previousAmount: previousEntry ? Number(previousEntry.amount || 0) : null,
      action: previousEntry ? 'update' : 'create',
      reason,
      enteredBy: getActorLabel(req),
      enteredAt: new Date()
    });

    await safeAuditLog({
      req,
      entity: 'CashBalance',
      action: previousEntry ? 'Update' : 'Create',
      details: {
        balance: updated,
        effectiveDate,
        previousAmount: previousEntry ? Number(previousEntry.amount || 0) : null,
        reason
      }
    });
    logSuspicious(req, 'sensitive_action', 'cash_balance_update', {
      entityId: updated?._id?.toString?.() || null,
      openingBalance: updated?.openingBalance || 0
    });

    res.json({
      success: true,
      balance: {
        openingBalance: updated.openingBalance,
        effectiveDate,
        enteredBy: historyEntry.enteredBy,
        enteredAt: historyEntry.enteredAt
      }
    });
  } catch (error) {
    next(error);
  }
};

const getCashSummary = async (req, res, next) => {
  try {
    const timeZone = getBusinessTimeZone();
    const now = new Date();
    const todayKey = getBusinessDateKey(now, timeZone);
    const todayBounds = getBusinessDayBounds(now, timeZone);
    const range = resolveDateRange({
      preset: req.query?.preset,
      startDate: req.query?.startDate,
      endDate: req.query?.endDate,
      now,
      timeZone
    });

    if (!range) {
      return res.status(400).json({ message: 'Invalid date range' });
    }

    const [sales, adjustments, periodOpeningRecords, todayOpening, legacyBalance] = await Promise.all([
      Sale.find({
        userId: req.user.effectiveUserId,
        createdAt: { $gte: range.start, $lt: range.end }
      }).lean(),
      CashAdjustment.find({
        userId: req.user.effectiveUserId,
        createdAt: { $gte: range.start, $lt: range.end }
      })
        .sort({ createdAt: -1 })
        .lean(),
      CashOpeningBalance.find({
        userId: req.user.effectiveUserId,
        effectiveDate: { $gte: range.startKey, $lte: range.endKey }
      })
        .sort({ effectiveDate: 1, enteredAt: -1 })
        .lean(),
      CashOpeningBalance.findOne({ userId: req.user.effectiveUserId, effectiveDate: todayKey })
        .sort({ enteredAt: -1 })
        .lean(),
      CashBalance.findOne({ userId: req.user.effectiveUserId })
        .lean()
    ]);

    const legacyUpdatedToday = legacyBalance?.updatedAt
      && getBusinessDateKey(legacyBalance.updatedAt, timeZone) === todayKey;
    const currentOpening = todayOpening || (legacyUpdatedToday
      ? {
        amount: legacyBalance.openingBalance || 0,
        effectiveDate: todayKey,
        enteredBy: '',
        enteredAt: legacyBalance.updatedAt || todayBounds.start,
        businessDayStart: todayBounds.start
      }
      : null);
    const currentSales = await Sale.find({
      userId: req.user.effectiveUserId,
      createdAt: { $gte: todayBounds.start, $lt: now }
    }).lean();
    const currentAdjustments = await CashAdjustment.find({
      userId: req.user.effectiveUserId,
      createdAt: { $gte: todayBounds.start, $lt: now }
    }).lean();

    const periodPosition = calculateDrawerPosition({ sales, adjustments });
    const currentPosition = calculateDrawerPosition({
      openingAmount: currentOpening?.amount || 0,
      sales: currentSales,
      adjustments: currentAdjustments
    });

    const salesActivity = buildSalesActivity(sales, req.query?.search);
    const searchValue = String(req.query?.search || '').trim().toLowerCase();
    const adjustmentHistory = adjustments
      .map(mapAdjustment)
      .filter((row) => {
        const type = String(req.query?.adjustmentType || 'all');
        if (type === 'add') return row.typeKey === 'add';
        if (type === 'remove') return row.typeKey === 'remove';
        return true;
      })
      .filter((row) => !searchValue || [row.id, row.type, row.reason, row.remarks, row.adjustedBy]
        .some((value) => String(value || '').toLowerCase().includes(searchValue)));
    const seenOpeningDates = new Set();
    const periodOpenings = periodOpeningRecords
      .filter((entry) => {
        if (seenOpeningDates.has(entry.effectiveDate)) return false;
        seenOpeningDates.add(entry.effectiveDate);
        return true;
      })
      .map((entry) => ({
        ...entry,
        businessDayStart: getBusinessDayBoundsFromKey(entry.effectiveDate, timeZone).start
      }));
    if (!periodOpenings.length && legacyUpdatedToday && range.startKey <= todayKey && range.endKey >= todayKey) {
      periodOpenings.push({ ...currentOpening, businessDayStart: todayBounds.start });
    }
    const ledger = buildLedger({
      sales,
      adjustments,
      openingEntries: periodOpenings,
      search: req.query?.search,
      activityType: req.query?.activityType,
      timeZone
    });
    const chart = buildCashChart({ sales, adjustments, range, timeZone });

    return res.json({
      success: true,
      timeZone,
      currentPosition: {
        asOf: new Date(),
        openingBalance: currentOpening
          ? {
            amount: roundCurrency(currentOpening.amount || 0),
            effectiveDate: currentOpening.effectiveDate,
            enteredBy: currentOpening.enteredBy || '',
            enteredAt: currentOpening.enteredAt
          }
          : null,
        hasOpeningCash: Boolean(currentOpening),
        cashSalesReceived: currentPosition.cashSales,
        cashAdjustmentsIn: currentPosition.adjustmentsIn,
        cashAdjustmentsOut: currentPosition.adjustmentsOut,
        totalCashIn: currentPosition.totalCashIn,
        totalCashOut: currentPosition.totalCashOut,
        currentCashBalance: currentPosition.expectedCash
      },
      period: {
        preset: range.preset,
        startDate: range.startKey,
        endDate: range.endKey
      },
      periodSummary: periodPosition,
      salesActivity,
      adjustmentHistory,
      cashLedger: ledger,
      chart: chart.points,
      chartResolution: chart.resolution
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
      adjustedBy: getActorLabel(req),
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

// A reconciliation records accountability only; it never creates a drawer movement.
const getCashReconciliations = async (req, res, next) => {
  try {
    const timeZone = getBusinessTimeZone();
    const range = resolveDateRange({
      preset: req.query?.preset,
      startDate: req.query?.startDate,
      endDate: req.query?.endDate,
      now: new Date(),
      timeZone
    });
    if (!range) return res.status(400).json({ message: 'Invalid date range' });

    const reconciliations = await CashReconciliation.find({
      userId: req.user.effectiveUserId,
      businessDate: { $gte: range.startKey, $lte: range.endKey }
    }).sort({ businessDate: -1, reconciledAt: -1 }).lean();
    res.json({ success: true, reconciliations });
  } catch (error) {
    next(error);
  }
};

const createCashReconciliation = async (req, res, next) => {
  try {
    const timeZone = getBusinessTimeZone();
    const todayKey = getBusinessDateKey(new Date(), timeZone);
    const businessDate = String(req.body?.businessDate || todayKey).trim();
    const actualCash = roundCurrency(req.body?.actualCash);
    const notes = String(req.body?.notes || '').trim();

    if (businessDate !== todayKey) {
      return res.status(400).json({ message: 'Cash counts can only be confirmed for the current business day' });
    }
    if (!Number.isFinite(actualCash) || actualCash < 0 || actualCash > 99999999) {
      return res.status(400).json({ message: 'Actual counted cash must be between 0 and 99,999,999' });
    }
    const existing = await CashReconciliation.findOne({ userId: req.user.effectiveUserId, businessDate }).lean();
    if (existing) return res.status(409).json({ message: 'This business day already has a finalized cash count' });

    const daily = await getBusinessDayPosition({ userId: req.user.effectiveUserId, businessDate, timeZone, through: new Date() });
    if (!daily?.opening) return res.status(400).json({ message: 'Set opening cash before confirming the daily cash count' });

    const expectedCash = daily.position.expectedCash;
    const difference = roundCurrency(actualCash - expectedCash);
    if (difference !== 0 && !notes) {
      return res.status(400).json({ message: 'Explain the cash shortage or overage before confirming' });
    }

    const reconciliation = await CashReconciliation.create({
      userId: req.user.effectiveUserId,
      businessDate,
      expectedCash,
      actualCash,
      difference,
      status: reconciliationStatus(difference),
      notes,
      reconciledBy: getActorLabel(req),
      reconciledAt: new Date()
    });
    await safeAuditLog({ req, entity: 'CashReconciliation', action: 'Create', details: { reconciliation } });
    logSuspicious(req, 'sensitive_action', 'cash_reconciliation_create', {
      entityId: reconciliation?._id?.toString?.() || null,
      businessDate,
      expectedCash,
      actualCash,
      difference
    });
    res.status(201).json({ success: true, reconciliation });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This business day already has a finalized cash count' });
    next(error);
  }
};

// ===== EXPORTS =====
module.exports = {
  getCashBalance,
  updateCashBalance,
  getCashSummary,
  getCashAdjustments,
  createCashAdjustment,
  getCashReconciliations,
  createCashReconciliation
};
