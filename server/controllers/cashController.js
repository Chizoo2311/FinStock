const { visibleCashLedger } = require('../utils/historyVisibility');
const SupplierPayment = require('../models/SupplierPayment');
const CashAdjustment = require('../models/CashAdjustment');
const mongoose = require('mongoose');
const CashBalance = require('../models/CashBalance');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const Sale = require('../models/Sale');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const { actorFromRequest, createForAuthorizedUsers, formatMoney } = require('../utils/notifications');
const { logSuspicious } = require('../utils/suspicious');
const { drawerCashToday } = require('../utils/drawerCash');
const {
  getBusinessDateKey,
  getBusinessDayBounds,
  getBusinessDayBoundsFromKey,
  resolveDateRange,
  getBusinessTimeZone
} = require('../utils/businessTime');
const {
  calculateDrawerPosition,
  isCashSale,
  reconciliationStatus,
  roundCurrency
} = require('../utils/cashAccounting');
const {
  normalizeCustomerLabel,
  isAnonymousCustomer,
  enrichSalesWithRecordedCashiers
} = require('../utils/salePresentation');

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

const formatBusinessDateLabel = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return String(value || '');
  return new Intl.DateTimeFormat('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
};

const mapAdjustment = (adjustment) => ({
  id: String(adjustment?._id || ''),
  dateTime: adjustment?.createdAt || null,
  type: adjustment?.type === 'remove' ? 'Cash Out' : 'Cash In',
  typeKey: adjustment?.type === 'remove' ? 'remove' : 'add',
  reason: adjustment?.reason || 'Other',
  amount: roundCurrency(adjustment?.amount || 0),
  remarks: adjustment?.notes || '',
  adjustedBy: adjustment?.adjustedBy || '',
  referenceNo: adjustment?.referenceNo || '',
  relatedModule: adjustment?.relatedModule || '',
  linkedTransactionId: String(adjustment?.linkedTransaction || ''),
  linkedTransactionCode: adjustment?.linkedTransactionCode || '',
  createdAt: adjustment?.createdAt || null
});

const mapSettlement = (settlement) => ({
  id: String(settlement?._id || ''),
  replacementId: String(settlement?.replacement || ''),
  saleId: String(settlement?.sale || ''),
  replacementCode: settlement?.replacementCode || `REP-${String(settlement?.replacement || '').slice(-8).toUpperCase()}`,
  transactionCode: settlement?.transactionCode || `TXN-${String(settlement?.sale || '').slice(-8).toUpperCase()}`,
  dateTime: settlement?.processedAt || settlement?.createdAt || null,
  type: settlement?.activity || (settlement?.direction === 'refund' ? 'Exchange Refund' : 'Exchange Payment'),
  typeKey: settlement?.direction === 'refund' ? 'remove' : 'add',
  amount: roundCurrency(settlement?.amount || 0),
  paymentMethod: settlement?.paymentMethod || 'Cash',
  description: settlement?.description || '',
  processedBy: settlement?.processedBy || ''
});

const buildSalesActivity = (sales, search = '') => {
  const searchValue = String(search || '').trim().toLowerCase();

  return sales
    .filter((sale) => isCashSale(sale))
    .map((sale) => {
      const idText = String(sale?._id || '');
      const transactionNo = `TXN-${String(sale?.createdAt ? new Date(sale.createdAt).getFullYear() : new Date().getFullYear())}-${idText.slice(-4).toUpperCase() || '0000'}`;
      const customer = normalizeCustomerLabel(sale?.customerName);
      return {
        id: idText,
        transactionNo,
        dateTime: sale?.createdAt || null,
        customer,
        saleTotal: roundCurrency(sale?.total || 0),
        amountTendered: roundCurrency(sale?.amountTendered || sale?.total || 0),
        changeGiven: roundCurrency(sale?.changeAmount || 0),
        netCashAdded: roundCurrency(sale?.total || 0),
        itemCount: (sale?.items || []).reduce((sum, item) => sum + Number(item?.quantity || 0), 0),
        items: (sale?.items || []).map((item) => ({
          name: item?.name || 'Unnamed item',
          quantity: Number(item?.quantity || 0),
          total: roundCurrency(item?.total || 0)
        })),
        paymentMethod: sale?.paymentMethod || 'Cash',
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

const buildSalesAnalytics = (sales = [], timeZone = getBusinessTimeZone()) => {
  const completed = sales.filter(isCashSale);
  const totalCashSales = roundCurrency(completed.reduce((sum, sale) => sum + Number(sale?.total || 0), 0));
  const walkIn = completed.filter((sale) => isAnonymousCustomer(sale?.customerName));
  const customer = completed.filter((sale) => !isAnonymousCustomer(sale?.customerName));
  const totalItems = completed.reduce((sum, sale) => (
    sum + (sale?.items || []).reduce((lineSum, item) => lineSum + Number(item?.quantity || 0), 0)
  ), 0);
  const hourGroups = new Map();
  const itemGroups = new Map();
  completed.forEach((sale) => {
    const date = new Date(sale?.createdAt || 0);
    const hourText = Number.isNaN(date.getTime()) ? '00' : new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hour12: false
    }).format(date);
    const hour = Number(hourText) % 24;
    hourGroups.set(hour, roundCurrency((hourGroups.get(hour) || 0) + Number(sale?.total || 0)));
    (sale?.items || []).forEach((item) => {
      const key = String(item?.name || 'Unnamed item').trim();
      itemGroups.set(key, (itemGroups.get(key) || 0) + Number(item?.quantity || 0));
    });
  });
  return {
    totalCashSales,
    transactionCount: completed.length,
    averageTransaction: completed.length ? roundCurrency(totalCashSales / completed.length) : 0,
    totalItems,
    walkInSales: roundCurrency(walkIn.reduce((sum, sale) => sum + Number(sale?.total || 0), 0)),
    walkInTransactions: walkIn.length,
    customerSales: roundCurrency(customer.reduce((sum, sale) => sum + Number(sale?.total || 0), 0)),
    customerTransactions: customer.length,
    salesByHour: Array.from(hourGroups.entries()).sort((a, b) => a[0] - b[0]).map(([hour, amount]) => ({
      hour,
      label: `${hour % 12 || 12}${hour < 12 ? 'AM' : 'PM'}`,
      amount
    })),
    topItems: Array.from(itemGroups.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
      .slice(0, 5),
    paymentBreakdown: completed.length ? [{ method: 'Cash', amount: totalCashSales, percentage: 100 }] : []
  };
};

const buildLedger = ({ sales, adjustments, settlements, supplierPayments = [], openingEntries, search, activityType, timeZone }) => {
  const rows = [];
  openingEntries.forEach((openingEntry) => {
    const remarks = String(openingEntry.remarks || openingEntry.reason || '').trim();
    rows.push({
      dateTime: openingEntry.enteredAt || openingEntry.businessDayStart,
      reference: `OPN-${String(openingEntry.effectiveDate || '').replace(/-/g, '')}`,
      type: 'Opening Cash',
      description: `Opening cash for ${openingEntry.effectiveDate}${remarks ? ` · ${remarks}` : ''}`,
      cashIn: roundCurrency(openingEntry.amount || 0),
      cashOut: 0,
      openingAmount: roundCurrency(openingEntry.amount || 0),
      businessDate: openingEntry.effectiveDate,
      recordedBy: openingEntry.enteredBy || '',
      sourceId: String(openingEntry._id || ''),
      sourceType: 'opening_cash',
      stableId: String(openingEntry._id || openingEntry.enteredAt || openingEntry.effectiveDate)
    });
  });

  sales
    .filter((sale) => isCashSale(sale))
    .forEach((sale) => {
      rows.push({
        dateTime: sale.createdAt,
        reference: `TXN-${new Date(sale.createdAt || Date.now()).getFullYear()}-${String(sale._id || '').slice(-4).toUpperCase() || '0000'}`,
        type: 'Cash Sale',
        description: normalizeCustomerLabel(sale.customerName),
        cashIn: roundCurrency(sale.total || 0),
        cashOut: 0,
        businessDate: getBusinessDateKey(sale.createdAt, timeZone),
        recordedBy: sale.processedBy || '',
        sourceId: String(sale._id || ''),
        sourceType: 'sale',
        stableId: String(sale._id || '')
      });
    });

  supplierPayments.forEach((payment) => rows.push({
    dateTime: payment.createdAt, reference: payment.poNumber, type: 'Purchase Order',
    description: `Purchase Order payment${payment.supplierName ? ' - ' + payment.supplierName : ''}`,
    cashIn: 0, cashOut: roundCurrency(payment.amount), businessDate: getBusinessDateKey(payment.createdAt, timeZone),
    recordedBy: payment.recordedBy, sourceId: String(payment.purchaseOrder), sourceType: 'supplier_payment', stableId: String(payment._id)
  }));
  adjustments.filter(item => !supplierPayments.some(payment => String(payment._id) === String(item.supplierPayment))).forEach((adjustment) => {
    rows.push({
      dateTime: adjustment.createdAt,
      reference: adjustment.supplierPayment ? adjustment.referenceNo : `ADJ-${String(adjustment._id || '').slice(-4).toUpperCase() || '0000'}`,
      type: adjustment.supplierPayment ? 'Purchase Order' : adjustment.type === 'remove' ? 'Manual Cash Out' : 'Manual Cash In',
      description: `${adjustment.reason || 'Cash adjustment'}${adjustment.referenceNo ? ` · Ref ${adjustment.referenceNo}` : ''}${adjustment.linkedTransactionCode ? ` · ${adjustment.linkedTransactionCode}` : ''}`,
      cashIn: adjustment.type === 'remove' ? 0 : roundCurrency(adjustment.amount || 0),
      cashOut: adjustment.type === 'remove' ? roundCurrency(adjustment.amount || 0) : 0,
      businessDate: getBusinessDateKey(adjustment.createdAt, timeZone),
      recordedBy: adjustment.adjustedBy || '',
      sourceId: String(adjustment.purchaseOrder || adjustment._id || ''),
      sourceType: adjustment.supplierPayment ? 'supplier_payment' : 'adjustment',
      stableId: String(adjustment._id || '')
    });
  });

  settlements
    .filter((settlement) => settlement.paymentMethod === 'Cash')
    .forEach((settlement) => {
      const isRefund = settlement.direction === 'refund';
      rows.push({
        dateTime: settlement.processedAt || settlement.createdAt,
        reference: settlement.replacementCode || `REP-${String(settlement.replacement || '').slice(-8).toUpperCase() || '00000000'}`,
        type: settlement.activity || (isRefund ? 'Exchange Refund' : 'Exchange Payment'),
        description: `${settlement.description || (isRefund ? 'Cash returned for item exchange' : 'Additional payment for item exchange')}${settlement.transactionCode ? ` · Original ${settlement.transactionCode}` : ''}`,
        cashIn: isRefund ? 0 : roundCurrency(settlement.amount || 0),
        cashOut: isRefund ? roundCurrency(settlement.amount || 0) : 0,
        businessDate: getBusinessDateKey(settlement.processedAt || settlement.createdAt, timeZone),
        recordedBy: settlement.processedBy || '',
        sourceId: String(settlement.replacement || ''),
        sourceType: 'replacement',
        stableId: String(settlement._id || '')
      });
    });

  const searchValue = String(search || '').trim().toLowerCase();
  const ordered = rows
    .sort((a, b) => {
      const dateDiff = String(a.businessDate || '').localeCompare(String(b.businessDate || ''));
      if (dateDiff !== 0) return dateDiff;
      if (a.type === 'Opening Cash' && b.type !== 'Opening Cash') return -1;
      if (b.type === 'Opening Cash' && a.type !== 'Opening Cash') return 1;
      const timeDiff = new Date(a.dateTime || 0).getTime() - new Date(b.dateTime || 0).getTime();
      if (timeDiff !== 0) return timeDiff;
      return String(a.stableId).localeCompare(String(b.stableId));
    });

  let runningBalance = null;
  let activeBusinessDate = null;
  return ordered.map((row) => {
    if (activeBusinessDate !== row.businessDate) {
      activeBusinessDate = row.businessDate;
      runningBalance = null;
    }
    if (row.type === 'Opening Cash') {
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
    if (type === 'opening' && row.type !== 'Opening Cash') return false;
    if (type === 'sales' && row.type !== 'Cash Sale') return false;
    if (type === 'adjustments' && !row.type.startsWith('Manual Cash')) return false;
    if (type === 'exchanges' && !row.type.startsWith('Exchange')) return false;
    if (!searchValue) return true;
    return [row.reference, row.type, row.description, row.sourceId, row.recordedBy]
      .some((value) => String(value || '').toLowerCase().includes(searchValue));
  // Compute balances chronologically, then present newest entries first for
  // both the paginated ledger and CSV export. Reverse supplies stable tie order.
  }).reverse().sort((a, b) => new Date(b.dateTime || 0).getTime() - new Date(a.dateTime || 0).getTime());
};

const buildCashChart = ({ sales, adjustments, settlements, supplierPayments = [], range, timeZone }) => {
  const activity = [
    ...sales.filter(isCashSale).map((sale) => ({ dateTime: sale.createdAt, cashIn: Number(sale.total || 0), cashOut: 0 })),
    ...supplierPayments.map(payment => ({ dateTime: payment.createdAt, cashIn: 0, cashOut: Number(payment.amount) })),
    ...adjustments.filter(item => !supplierPayments.some(payment => String(payment._id) === String(item.supplierPayment))).map((adjustment) => ({
      dateTime: adjustment.createdAt,
      cashIn: adjustment.type === 'remove' ? 0 : Number(adjustment.amount || 0),
      cashOut: adjustment.type === 'remove' ? Number(adjustment.amount || 0) : 0
    })),
    ...settlements.filter((settlement) => settlement.paymentMethod === 'Cash').map((settlement) => ({
      dateTime: settlement.processedAt || settlement.createdAt,
      cashIn: settlement.direction === 'payment' ? Number(settlement.amount || 0) : 0,
      cashOut: settlement.direction === 'refund' ? Number(settlement.amount || 0) : 0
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
  const [opening, sales, adjustments, settlements, supplierPayments] = await Promise.all([
    CashOpeningBalance.findOne({ userId, effectiveDate: businessDate }).sort({ enteredAt: -1 }).lean(),
    Sale.find({ userId, createdAt: { $gte: bounds.start, $lt: end } }).lean(),
    CashAdjustment.find({ userId, createdAt: { $gte: bounds.start, $lt: end } }).lean(),
    ExchangeSettlement.find({ userId, processedAt: { $gte: bounds.start, $lt: end } }).lean(),
    SupplierPayment.find({ userId, createdAt: { $gte: bounds.start, $lt: end } }).lean()
  ]);
  return {
    opening,
    sales,
    adjustments,
    settlements,
    position: calculateDrawerPosition({ openingAmount: opening?.amount || 0, sales, adjustments, settlements, supplierPayments })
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
        hasOpeningCash: Boolean(openingEntry || legacyAmount || (record?.updatedAt && getBusinessDateKey(record.updatedAt, timeZone) === todayKey)),
        businessDate: todayKey,
        effectiveDate: openingEntry?.effectiveDate || todayKey,
        enteredBy: openingEntry?.enteredBy || '',
        recordedByUserId: openingEntry?.recordedByUserId || null,
        remarks: openingEntry?.remarks || openingEntry?.reason || '',
        enteredAt: openingEntry?.enteredAt || null,
        updatedAt: record?.updatedAt || null
      }
    });
  } catch (error) {
    next(error);
  }
};

// ===== SET OPENING CASH =====
// Opening cash is an immutable business-day fact. Corrections require a
// separately governed workflow; this endpoint never overwrites the first count.
const setOpeningCash = async (req, res, next) => {
  let session;
  try {
    const replay = await findCashReplay(CashOpeningBalance, req);
    if (replay) return res.status(200).json(openingResult(replay, true));
    const openingBalance = Number(req.body?.openingAmount ?? req.body?.openingBalance);
    const timeZone = getBusinessTimeZone();
    const effectiveDate = getBusinessDateKey(new Date(), timeZone);
    const remarks = String(req.body?.remarks ?? req.body?.reason ?? '').trim();
    if (Number.isNaN(openingBalance) || openingBalance < 0) {
      return res.status(400).json({ message: 'Opening amount must be a non-negative number' });
    }
    if (openingBalance > 99999999) {
      return res.status(400).json({ message: 'Opening amount must be 99,999,999 or less' });
    }

    const existingEntry = await CashOpeningBalance.findOne({
      userId: req.user.effectiveUserId,
      effectiveDate
    }).sort({ enteredAt: -1 }).lean();
    if (existingEntry) {
      return res.status(409).json({
        message: 'Opening cash has already been set for this business day and cannot be overwritten'
      });
    }

    const actorId = String(req.user?.id || req.user?._id || '');
    let historyEntry;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      [historyEntry] = await CashOpeningBalance.create([{
        clientRequestId: req.body?.clientRequestId || undefined,
        userId: req.user.effectiveUserId,
        amount: openingBalance,
        effectiveDate,
        sourceType: 'opening_cash',
        recordedByUserId: /^[0-9a-fA-F]{24}$/.test(actorId) ? actorId : null,
        locked: true,
        previousAmount: null,
        action: 'create',
        reason: remarks,
        remarks,
        enteredBy: getActorLabel(req),
        enteredAt: new Date()
      }], { session });

      // Maintain the legacy balance document for read compatibility. The dated
      // opening record above remains the accounting source of truth.
      await CashBalance.findOneAndUpdate(
        { userId: req.user.effectiveUserId },
        { openingBalance, updatedAt: new Date() },
        { new: true, upsert: true, setDefaultsOnInsert: true, session }
      );

      await logAudit({
        req,
        session,
        entity: 'CashOpeningBalance',
        action: 'Create',
        details: {
          detail: 'opening_cash_create',
          openingCash: historyEntry,
          businessDate: effectiveDate,
          amount: openingBalance,
          remarks
        }
      });
    });
    logSuspicious(req, 'sensitive_action', 'opening_cash_create', {
      entityId: historyEntry?._id?.toString?.() || null,
      openingBalance
    });
    await createForAuthorizedUsers({
      ownerId: req.user.effectiveUserId,
      permissionKey: 'paymentsCash',
      actionPermissionKey: 'paymentsCash',
      category: 'sales',
      eventType: 'opening_cash_recorded',
      relatedModule: 'Payments & Cash',
      severity: 'info',
      title: 'Opening Cash Recorded',
      description: `${formatMoney(openingBalance)} opening cash was recorded for ${formatBusinessDateLabel(effectiveDate)}.`,
      route: `/owner/sales/payments-cash?tab=ledger&opening=${encodeURIComponent(effectiveDate)}`,
      actionRoute: `/owner/sales/payments-cash?tab=ledger&opening=${encodeURIComponent(effectiveDate)}`,
      actionLabel: 'View cash ledger',
      entityType: 'CashOpeningBalance',
      entityId: String(historyEntry._id),
      reference: `OPN-${effectiveDate.replace(/-/g, '')}`,
      context: effectiveDate,
      ...actorFromRequest(req),
      metadata: { amount: openingBalance, businessDate: effectiveDate, remarks },
      dedupeKey: `opening-cash:${historyEntry._id}`
    }).catch(() => null);

    res.status(201).json({
      success: true,
      balance: {
        openingBalance: historyEntry.amount,
        hasOpeningCash: true,
        businessDate: effectiveDate,
        effectiveDate,
        enteredBy: historyEntry.enteredBy,
        recordedByUserId: historyEntry.recordedByUserId || null,
        remarks: historyEntry.remarks || '',
        enteredAt: historyEntry.enteredAt
      }
    });
  } catch (error) {
    if (error?.code === 11000) {
      const replay = await findCashReplay(CashOpeningBalance, req);
      if (replay) return res.status(200).json(openingResult(replay, true));
      return res.status(409).json({
        message: 'Opening cash has already been set for this business day and cannot be overwritten'
      });
    }
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) return res.status(503).json({ message: 'Safe transaction processing is unavailable. No opening cash was recorded.' });
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

const updateCashBalance = setOpeningCash;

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

    const [sales, adjustments, settlements, periodOpeningRecords, todayOpening, legacyBalance] = await Promise.all([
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
      ExchangeSettlement.find({
        userId: req.user.effectiveUserId,
        processedAt: { $gte: range.start, $lt: range.end }
      })
        .sort({ processedAt: -1 })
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
    const [currentAdjustments, currentSettlements] = await Promise.all([
      CashAdjustment.find({
        userId: req.user.effectiveUserId,
        createdAt: { $gte: todayBounds.start, $lt: now }
      }).lean(),
      ExchangeSettlement.find({
        userId: req.user.effectiveUserId,
        processedAt: { $gte: todayBounds.start, $lt: now }
      }).lean()
    ]);
    const salesWithCashiers = await enrichSalesWithRecordedCashiers(sales, req.user.effectiveUserId);

    const supplierPayments = await SupplierPayment.find({ userId: req.user.effectiveUserId, createdAt: { $gte: range.start, $lt: range.end } }).lean();
    const currentSupplierPayments = await SupplierPayment.find({ userId: req.user.effectiveUserId, createdAt: { $gte: todayBounds.start, $lt: now } }).lean();
    const periodPosition = calculateDrawerPosition({ sales, adjustments, settlements, supplierPayments });
    const currentPosition = calculateDrawerPosition({
      openingAmount: currentOpening?.amount || 0,
      sales: currentSales,
      adjustments: currentAdjustments,
      supplierPayments: currentSupplierPayments,
      settlements: currentSettlements
    });

    const searchValue = String(req.query?.search || '').trim().toLowerCase();
    const cashierValue = String(req.query?.cashier || '').trim().toLowerCase();
    const matchingSales = salesWithCashiers.filter((sale) => {
      if (cashierValue && String(sale?.processedBy || '').trim().toLowerCase() !== cashierValue) return false;
      if (!searchValue) return true;
      const idText = String(sale?._id || '');
      const transactionNo = `TXN-${String(sale?.createdAt ? new Date(sale.createdAt).getFullYear() : new Date().getFullYear())}-${idText.slice(-4).toUpperCase() || '0000'}`;
      return [transactionNo, sale?.customerName, sale?.processedBy, sale?.status]
        .some((value) => String(value || '').toLowerCase().includes(searchValue));
    });
    const salesActivity = buildSalesActivity(matchingSales);
    const salesAnalytics = buildSalesAnalytics(matchingSales, timeZone);
    const adjustedByValue = String(req.query?.adjustedBy || '').trim().toLowerCase();
    const adjustmentHistory = adjustments.filter(item => !item.supplierPayment)
      .map(mapAdjustment)
      .filter((row) => {
        const type = String(req.query?.adjustmentType || 'all');
        if (type === 'add') return row.typeKey === 'add';
        if (type === 'remove') return row.typeKey === 'remove';
        return true;
      })
      .filter((row) => !adjustedByValue || String(row.adjustedBy || '').trim().toLowerCase() === adjustedByValue)
      .filter((row) => !searchValue || [row.id, row.type, row.reason, row.remarks, row.adjustedBy, row.referenceNo, row.relatedModule, row.linkedTransactionCode]
        .some((value) => String(value || '').toLowerCase().includes(searchValue)));
    const settlementHistory = settlements
      .map(mapSettlement)
      .filter((row) => !searchValue || [row.replacementId, row.saleId, row.replacementCode, row.transactionCode, row.type, row.description, row.processedBy]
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
      sales: salesWithCashiers,
      adjustments,
      settlements,
      supplierPayments,
      openingEntries: periodOpenings,
      search: req.query?.search,
      activityType: req.query?.activityType,
      timeZone
    });
    const chart = buildCashChart({ sales, adjustments, settlements, supplierPayments, range, timeZone });

    return res.json({
      success: true,
      timeZone,
      currentPosition: {
        asOf: new Date(),
        businessDate: todayKey,
        openingBalance: currentOpening
          ? {
            amount: roundCurrency(currentOpening.amount || 0),
            effectiveDate: currentOpening.effectiveDate,
            enteredBy: currentOpening.enteredBy || '',
            recordedByUserId: currentOpening.recordedByUserId || null,
            remarks: currentOpening.remarks || currentOpening.reason || '',
            enteredAt: currentOpening.enteredAt
          }
          : null,
        hasOpeningCash: Boolean(currentOpening),
        cashSalesReceived: currentPosition.cashSales,
        exchangeCashPayments: currentPosition.exchangePayments,
        exchangeCashRefunds: currentPosition.exchangeRefunds,
        cashAdjustmentsIn: currentPosition.adjustmentsIn,
        cashAdjustmentsOut: currentPosition.adjustmentsOut,
        supplierCashOut: currentPosition.supplierCashOut,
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
      salesAnalytics,
      adjustmentAnalytics: {
        totalIn: roundCurrency(adjustmentHistory.filter((row) => row.typeKey === 'add').reduce((sum, row) => sum + row.amount, 0)),
        totalOut: roundCurrency(adjustmentHistory.filter((row) => row.typeKey === 'remove').reduce((sum, row) => sum + row.amount, 0)),
        net: roundCurrency(adjustmentHistory.reduce((sum, row) => sum + (row.typeKey === 'remove' ? -row.amount : row.amount), 0)),
        count: adjustmentHistory.length,
        lastAdjustment: adjustmentHistory[0] || null
      },
      filterOptions: {
        cashiers: [...new Set(salesWithCashiers.map((sale) => String(sale?.processedBy || '').trim()).filter(Boolean))].sort(),
        adjusters: [...new Set(adjustments.map((adjustment) => String(adjustment?.adjustedBy || '').trim()).filter(Boolean))].sort()
      },
      salesActivity,
      settlementHistory,
      adjustmentHistory,
      cashLedger: visibleCashLedger(ledger),
      hiddenLedgerCount: ledger.length - visibleCashLedger(ledger).length,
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

    const adjustments = await CashAdjustment.find({ ...filter, supplierPayment: null })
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

// Optional transaction links provide context only. They never convert a manual
// adjustment into a sale, refund, or exchange movement.
const getLinkableTransactions = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query?.limit || 20)));
    const search = String(req.query?.search || '').trim().toLowerCase();
    const candidates = await Sale.find({ userId: req.user.effectiveUserId })
      .sort({ createdAt: -1 })
      .limit(search ? 100 : limit)
      .select('_id createdAt customerName total status processedBy paymentMethod')
      .lean();
    const candidatesWithCashiers = await enrichSalesWithRecordedCashiers(candidates, req.user.effectiveUserId);
    const transactions = candidatesWithCashiers.map((sale) => {
      const id = String(sale?._id || '');
      const year = sale?.createdAt ? new Date(sale.createdAt).getFullYear() : new Date().getFullYear();
      return {
        id,
        transactionCode: `TXN-${year}-${id.slice(-4).toUpperCase() || '0000'}`,
        dateTime: sale?.createdAt || null,
        customer: normalizeCustomerLabel(sale?.customerName),
        total: roundCurrency(sale?.total || 0),
        status: sale?.status || 'Completed',
        processedBy: sale?.processedBy || '',
        paymentMethod: sale?.paymentMethod || 'Cash'
      };
    }).filter((sale) => !search || [sale.transactionCode, sale.customer, sale.processedBy]
      .some((value) => String(value || '').toLowerCase().includes(search)))
      .slice(0, limit);
    res.json({ success: true, transactions });
  } catch (error) {
    next(error);
  }
};

// ===== CREATE CASH ADJUSTMENT =====
const createCashAdjustment = async (req, res, next) => {
  try {
    const { type, amount, reason, notes, linkedTransactionId, referenceNo, relatedModule, clientRequestId } = req.body || {};
    const normalizedType = type === 'remove' ? 'remove' : 'add';
    // Money is kept to centavos.
    const normalizedAmount = Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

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

    const normalizedRequestId = String(clientRequestId || '').trim();
    if (normalizedRequestId) {
      const existing = await CashAdjustment.findOne({
        userId: req.user.effectiveUserId,
        clientRequestId: normalizedRequestId
      }).lean();
      if (existing) return res.json({ success: true, adjustment: existing, duplicate: true });
    }

    const timeZone = getBusinessTimeZone();
    const todayKey = getBusinessDateKey(new Date(), timeZone);
    const [todayOpening, legacyBalance] = await Promise.all([
      CashOpeningBalance.findOne({
        userId: req.user.effectiveUserId,
        effectiveDate: todayKey
      }).sort({ enteredAt: -1 }).lean(),
      CashBalance.findOne({ userId: req.user.effectiveUserId }).lean()
    ]);
    const hasLegacyOpening = legacyBalance?.updatedAt
      && getBusinessDateKey(legacyBalance.updatedAt, timeZone) === todayKey;
    if (!todayOpening && !hasLegacyOpening) {
      return res.status(409).json({
        message: 'Set opening cash before recording a manual cash adjustment'
      });
    }

    // Cash cannot be taken out beyond what the drawer holds today.
    if (normalizedType === 'remove' && todayOpening) {
      const { expectedCash } = await drawerCashToday({ userId: req.user.effectiveUserId });
      if (expectedCash < normalizedAmount) {
        return res.status(409).json({
          message: `The drawer holds ${formatMoney(Math.max(0, expectedCash))}, which is less than this cash-out. Reduce the amount. Nothing was recorded.`
        });
      }
    }

    let linkedTransaction = null;
    let linkedTransactionCode = '';
    if (linkedTransactionId) {
      linkedTransaction = await Sale.findOne({
        _id: linkedTransactionId,
        userId: req.user.effectiveUserId
      }).select('_id createdAt').lean();
      if (!linkedTransaction) return res.status(400).json({ message: 'Linked transaction was not found' });
      const year = linkedTransaction.createdAt ? new Date(linkedTransaction.createdAt).getFullYear() : new Date().getFullYear();
      linkedTransactionCode = `TXN-${year}-${String(linkedTransaction._id).slice(-4).toUpperCase() || '0000'}`;
    }

    const created = await CashAdjustment.create({
      type: normalizedType,
      amount: normalizedAmount,
      reason: String(reason).trim(),
      notes: String(notes || '').trim(),
      adjustedBy: getActorLabel(req),
      linkedTransaction: linkedTransaction?._id || null,
      linkedTransactionCode,
      referenceNo: String(referenceNo || '').trim(),
      relatedModule: String(relatedModule || '').trim(),
      ...(normalizedRequestId ? { clientRequestId: normalizedRequestId } : {}),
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
    const adjustmentReference = `ADJ-${String(created._id).slice(-8).toUpperCase()}`;
    const movementLabel = created.type === 'remove' ? 'cash-out' : 'cash-in';
    await createForAuthorizedUsers({
      ownerId: req.user.effectiveUserId,
      permissionKey: 'paymentsCash',
      actionPermissionKey: 'paymentsCash',
      category: 'sales',
      eventType: 'cash_adjustment_recorded',
      relatedModule: 'Payments & Cash',
      severity: 'info',
      title: 'Cash Adjustment Recorded',
      description: `${formatMoney(created.amount)} manual ${movementLabel} adjustment was recorded for ${created.reason}.`,
      route: `/owner/sales/payments-cash?tab=adjustments&adjustment=${encodeURIComponent(created._id)}&date=${encodeURIComponent(getBusinessDateKey(created.createdAt || new Date()))}`,
      actionRoute: `/owner/sales/payments-cash?tab=adjustments&adjustment=${encodeURIComponent(created._id)}&date=${encodeURIComponent(getBusinessDateKey(created.createdAt || new Date()))}`,
      actionLabel: 'View adjustment',
      entityType: 'CashAdjustment',
      entityId: String(created._id),
      reference: adjustmentReference,
      context: created.reason,
      ...actorFromRequest(req),
      metadata: {
        amount: Number(created.amount || 0),
        adjustmentType: created.type,
        reason: created.reason,
        remarks: created.notes || '',
        linkedTransaction: created.linkedTransactionCode || '',
        referenceNo: created.referenceNo || ''
      },
      dedupeKey: `cash-adjustment:${created._id}`
    }).catch(() => null);

    res.status(201).json({
      success: true,
      adjustment: created
    });
  } catch (error) {
    if (error?.code === 11000 && req.body?.clientRequestId) {
      const existing = await CashAdjustment.findOne({
        userId: req.user.effectiveUserId,
        clientRequestId: String(req.body.clientRequestId).trim()
      }).lean();
      if (existing) return res.json({ success: true, adjustment: existing, duplicate: true });
    }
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
  let session;
  try {
    const replay = await findCashReplay(CashReconciliation, req);
    if (replay) return res.status(200).json({ success: true, duplicate: true, reconciliation: replay });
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

    let reconciliation;
    let expectedCash;
    let difference;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const opening = await CashOpeningBalance.findOneAndUpdate({ userId: req.user.effectiveUserId, effectiveDate: businessDate }, { $inc: { paymentRevision: 1 } }, { session, new: true });
      if (!opening) throw Object.assign(new Error('Set opening cash before confirming the daily cash count'), { statusCode: 400 });
      const bounds = getBusinessDayBoundsFromKey(businessDate, timeZone);
      const filter = { userId: req.user.effectiveUserId, createdAt: { $gte: bounds.start, $lt: new Date() } };
      const sales = await Sale.find(filter).session(session).lean();
      const adjustments = await CashAdjustment.find(filter).session(session).lean();
      const settlements = await ExchangeSettlement.find({ userId: req.user.effectiveUserId, processedAt: filter.createdAt }).session(session).lean();
      const supplierPayments = await SupplierPayment.find(filter).session(session).lean();
      expectedCash = calculateDrawerPosition({ openingAmount: opening.amount, sales, adjustments, settlements, supplierPayments }).expectedCash;
      difference = roundCurrency(actualCash - expectedCash);
      if (difference !== 0 && !notes) {
        throw Object.assign(new Error('Explain the cash shortage or overage before confirming'), { statusCode: 400 });
      }

      [reconciliation] = await CashReconciliation.create([{
        clientRequestId: req.body?.clientRequestId || undefined,
        userId: req.user.effectiveUserId,
        businessDate,
        expectedCash,
        actualCash,
        difference,
        status: reconciliationStatus(difference),
        notes,
        reconciledBy: getActorLabel(req),
        reconciledAt: new Date()
      }], { session });
      await logAudit({ req, session, entity: 'CashReconciliation', action: 'Create', details: { reconciliation } });
    });
    logSuspicious(req, 'sensitive_action', 'cash_reconciliation_create', {
      entityId: reconciliation?._id?.toString?.() || null,
      businessDate,
      expectedCash,
      actualCash,
      difference
    });
    const reconciliationTitle = reconciliation.status === 'short'
      ? 'Cash Shortage Recorded'
      : reconciliation.status === 'over'
        ? 'Cash Overage Recorded'
        : 'Cash Reconciliation Completed';
    const reconciliationDescription = reconciliation.status === 'balanced'
      ? `The cash drawer was balanced successfully for ${formatBusinessDateLabel(businessDate)}.`
      : `End-of-day reconciliation recorded a ${formatMoney(Math.abs(difference))} cash ${reconciliation.status === 'short' ? 'shortage' : 'overage'} for ${formatBusinessDateLabel(businessDate)}.`;
    await createForAuthorizedUsers({
      ownerId: req.user.effectiveUserId,
      permissionKey: 'paymentsCash',
      actionPermissionKey: 'paymentsCash',
      category: 'sales',
      eventType: `cash_reconciliation_${reconciliation.status}`,
      relatedModule: 'Payments & Cash',
      severity: reconciliation.status === 'balanced' ? 'success' : 'warning',
      title: reconciliationTitle,
      description: reconciliationDescription,
      route: `/owner/sales/payments-cash?tab=ledger&reconciliation=${encodeURIComponent(reconciliation._id)}&date=${encodeURIComponent(businessDate)}`,
      actionRoute: `/owner/sales/payments-cash?tab=ledger&reconciliation=${encodeURIComponent(reconciliation._id)}&date=${encodeURIComponent(businessDate)}`,
      actionLabel: 'View reconciliation',
      entityType: 'CashReconciliation',
      entityId: String(reconciliation._id),
      reference: businessDate,
      context: `${formatBusinessDateLabel(businessDate)} • ${reconciliation.status === 'balanced' ? 'Balanced' : `${reconciliation.status === 'short' ? 'Short' : 'Over'} by ${formatMoney(Math.abs(difference))}`}`,
      ...actorFromRequest(req),
      metadata: {
        businessDate,
        expectedCash,
        actualCash,
        difference,
        status: reconciliation.status,
        notes
      },
      dedupeKey: `cash-reconciliation:${reconciliation._id}`
    }).catch(() => null);
    res.status(201).json({ success: true, reconciliation });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    if (error?.code === 11000) {
      const replay = await findCashReplay(CashReconciliation, req);
      if (replay) return res.status(200).json({ success: true, duplicate: true, reconciliation: replay });
      return res.status(409).json({ message: 'This business day already has a finalized cash count' });
    }
    if (/Transaction numbers are only allowed|replica set/i.test(error.message || '')) return res.status(503).json({ message: 'Safe transaction processing is unavailable. No cash reconciliation was recorded.' });
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// ===== EXPORTS =====
const findCashReplay = (Model, req) => req.body?.clientRequestId
  ? Model.findOne({ userId: req.user.effectiveUserId, clientRequestId: req.body.clientRequestId }).lean()
  : null;

const openingResult = (entry, duplicate = false) => ({
  success: true,
  duplicate,
  balance: {
    openingBalance: entry.amount,
    hasOpeningCash: true,
    businessDate: entry.effectiveDate,
    effectiveDate: entry.effectiveDate,
    enteredBy: entry.enteredBy,
    recordedByUserId: entry.recordedByUserId || null,
    remarks: entry.remarks || '',
    enteredAt: entry.enteredAt
  }
});

module.exports = {
  getCashBalance,
  setOpeningCash,
  updateCashBalance,
  getCashSummary,
  getCashAdjustments,
  getLinkableTransactions,
  createCashAdjustment,
  getCashReconciliations,
  createCashReconciliation,
  _test: {
    buildLedger,
    getBusinessDayPosition,
    buildSalesAnalytics
  }
};
