const mongoose = require('mongoose');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Replacement = require('../models/Replacement');
const { hasOwnerRole } = require('../middleware/auth');
const { attributeSuppliers } = require('../utils/replacementSuppliers');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const StockMovement = require('../models/StockMovement');
const AuditLog = require('../models/AuditLog');
const {
  actorFromRequest,
  createForAuthorizedUsers,
  formatMoney,
  notifyInventoryStateChange
} = require('../utils/notifications');
const {
  getBusinessDateKey,
  getBusinessDayBoundsFromKey,
  resolveDateRange,
  getBusinessTimeZone
} = require('../utils/businessTime');
const { roundCurrency } = require('../utils/cashAccounting');
const { drawerCashToday } = require('../utils/drawerCash');
const {
  REPLACEMENT_REASON_OPTIONS,
  normalizeVerificationMethod,
  buildReplacementPolicySnapshot
} = require('../utils/replacementPolicy');
const {
  normalizeCustomerLabel,
  enrichSalesWithRecordedCashiers
} = require('../utils/salePresentation');
const { containsRegex, escapeRegex } = require('../utils/querySafety');

const RETURN_HANDLING_OPTIONS = [
  'Return to Sellable Stock',
  'Defective — Do Not Return to Sellable Stock',
  'Damaged — Do Not Return to Sellable Stock',
  'Broken — Do Not Return to Sellable Stock',
  'For Supplier Return',
  'Other'
];

// Approving a pending request is a business decision: the owner, a Manager or a Supervisor only.
// The staff role name is read from the account on the server, never from the request.
const APPROVER_ROLES = ['manager', 'supervisor'];
const canApproveReplacements = (user) => hasOwnerRole(user)
  || APPROVER_ROLES.includes(String(user?.customRoleName || '').trim().toLowerCase());

const fail = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};
const actor = (req) => req.user.fullName || req.user.name || req.user.email || 'Employee';
const transactionCode = (sale) => `TXN-${new Date(sale.createdAt).getFullYear()}-${String(sale._id).slice(-4).toUpperCase()}`;
const replacementCode = (replacement) => `REP-${new Date(replacement.createdAt || Date.now()).getFullYear()}-${String(replacement._id || '').slice(-4).toUpperCase()}`;
const activity = (req, action, remarks = '') => ({ action, actor: actor(req), at: new Date(), remarks });
const pageOptions = (query) => ({
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.min(100, Math.max(1, Number(query.limit) || 12))
});
const availableReplacementQuantity = (purchased, completed = 0, reserved = 0) => (
  Math.max(0, Number(purchased || 0) - Number(completed || 0) - Number(reserved || 0))
);
const settlementForDifference = (difference) => {
  const amount = Math.abs(roundCurrency(difference));
  if (!amount) return null;
  const direction = Number(difference) > 0 ? 'payment' : 'refund';
  return {
    direction,
    amount,
    activity: direction === 'payment' ? 'Exchange Payment' : 'Exchange Refund',
    description: direction === 'payment'
      ? 'Additional customer payment for item exchange'
      : 'Cash returned to customer for lower-value item exchange'
  };
};
const buildInventoryPlan = (items = []) => ({
  outgoing: items.map((line) => ({
    product: line.resolution === 'exchange' ? line.exchangeProduct : line.product,
    quantity: Number(line.resolution === 'exchange' ? line.exchangeQuantity : line.quantity),
    line
  })),
  incoming: items.filter((line) => line.resolution !== 'shortage' && line.physicalReturn && line.returnHandling === 'Return to Sellable Stock')
    .map((line) => ({ product: line.product, quantity: Number(line.quantity || 0), line })),
  nonSellableReturns: items.filter((line) => line.resolution !== 'shortage' && line.physicalReturn && line.returnHandling !== 'Return to Sellable Stock')
    .map((line) => ({ product: line.product, quantity: Number(line.quantity || 0), line }))
});
const notifyReplacementStatus = async (req, item, status, detail, severity = 'success') => {
  const sale = await Sale.findOne({ _id: item.sale, userId: item.userId }).select('customerName createdAt').lean();
  const code = replacementCode(item);
  const customer = normalizeCustomerLabel(sale?.customerName);
  const normalizedStatus = String(status || '').toLowerCase();
  const titleByStatus = {
    approved: 'Item Replacement Approved',
    rejected: 'Item Replacement Rejected',
    scheduled: 'Replacement Delivery Scheduled',
    completed: 'Item Replacement Completed'
  };
  const descriptionByStatus = {
    approved: `${code} for ${customer} was approved and is ready for fulfillment.`,
    rejected: `${code} for ${customer} was rejected${detail ? `. Reason: ${detail}` : '.'}`,
    scheduled: `${code} for ${customer} was scheduled for ${item.fulfillmentMethod || 'fulfillment'}.`,
    completed: `${code} for ${customer} was completed successfully.`
  };
  const route = `/sales/returns-refunds?replacement=${encodeURIComponent(item._id)}`;
  return createForAuthorizedUsers({
    ownerId: req.user.effectiveUserId,
    permissionKey: 'returnsRefunds',
    actionPermissionKey: 'returnsRefunds',
    category: 'sales',
    eventType: `replacement_${normalizedStatus}`,
    relatedModule: 'Item Replacements',
    severity,
    title: titleByStatus[normalizedStatus] || 'Item Replacement Updated',
    description: (descriptionByStatus[normalizedStatus] || String(detail || 'The item replacement was updated.')).slice(0, 280),
    route,
    actionRoute: route,
    actionLabel: 'View replacement',
    entityType: 'Replacement',
    entityId: String(item._id),
    reference: code,
    context: customer,
    ...actorFromRequest(req),
    metadata: {
      status: item.status,
      customer,
      itemCount: item.items?.length || 0,
      originalTransaction: sale ? transactionCode(sale) : '',
      reason: normalizedStatus === 'rejected' ? String(detail || '') : '',
      fulfillmentMethod: item.fulfillmentMethod || '',
      scheduledDeliveryDate: item.scheduledDeliveryDate || null
    },
    dedupeKey: `replacement-status:${item._id}:${normalizedStatus.replace(/\s+/g, '-')}`
  });
};

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (/Transaction numbers are only allowed|replica set/i.test(error.message)) {
      return res.status(503).json({ message: 'Replacement changes require a MongoDB replica set so inventory, settlement, and status can be saved together. No changes were committed.' });
    }
    if (error.name === 'VersionError' || error.code === 11000) {
      return res.status(409).json({ message: 'This replacement was already processed or changed. Refresh to view its current status.' });
    }
    if (error.status) return res.status(error.status).json({ message: error.message });
    return next(error);
  }
};

const inTransaction = async (fn) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await fn(session); });
    return result;
  } finally {
    await session.endSession();
  }
};

const record = async (req, id, session) => {
  const replacement = await Replacement.findOne({ _id: id, userId: req.user.effectiveUserId }).session(session || null);
  if (!replacement) fail('Replacement request not found', 404);
  return replacement;
};

const present = async (input, req) => {
  const result = input?.toObject ? input.toObject() : { ...input };
  const rawSale = await Sale.findOne({ _id: result.sale, userId: result.userId }).lean();
  const [sale] = await enrichSalesWithRecordedCashiers(rawSale ? [rawSale] : [], result.userId);
  const productIds = [
    ...(result.items || []).flatMap((line) => [line.product, line.exchangeProduct]),
    ...(sale?.items || []).map((line) => line.product)
  ].filter(Boolean);
  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds }, userId: result.userId }).select('name sku stock productImages archived').lean()
    : [];
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const items = (result.items || []).map((line) => {
    const original = productMap.get(String(line.product));
    const exchange = productMap.get(String(line.exchangeProduct));
    return {
      ...line,
      image: original?.productImages?.[0] || '',
      currentStock: Number(original?.stock || 0),
      exchangeImage: exchange?.productImages?.[0] || '',
      exchangeStock: Number(exchange?.stock || 0)
    };
  });
  const originalItems = (sale?.items || []).map((line) => ({
    ...line,
    image: productMap.get(String(line.product))?.productImages?.[0] || ''
  }));
  const settlement = result.settlement
    ? await ExchangeSettlement.findOne({ _id: result.settlement, userId: result.userId }).lean()
    : null;
  return {
    ...result,
    items,
    code: result._id ? replacementCode(result) : '',
    canApprove: canApproveReplacements(req?.user),
    settlementRecord: settlement,
    originalSale: sale ? {
      ...sale,
      items: originalItems,
      transactionNumber: transactionCode(sale),
      customerLabel: normalizeCustomerLabel(sale.customerName),
      paymentMethod: sale.paymentMethod || 'Cash'
    } : null
  };
};

// Incrementing the sale revision serializes request writers so two requests
// cannot reserve the same purchased quantity concurrently.
const loadSale = async (req, session, lock = false) => {
  const query = { _id: req.body.saleId, userId: req.user.effectiveUserId };
  const sale = lock
    ? await Sale.findOneAndUpdate(query, { $inc: { replacementRevision: 1 } }, { new: true, session })
    : await Sale.findOne(query).session(session || null);
  if (!sale) fail('Original transaction not found', 404);
  if (!['Completed', 'Returned', 'Partial Return'].includes(sale.status)) {
    fail('Only completed transactions can be used for an item replacement');
  }
  return sale;
};

const quantities = async (sale, session) => {
  const requests = await Replacement.find({
    sale: sale._id,
    userId: sale.userId,
    status: { $in: ['Pending', 'Approved', 'Completed'] }
  }).session(session || null).lean();
  const completed = {};
  const reserved = {};
  for (const request of requests) {
    for (const line of request.items || []) {
      const target = request.status === 'Completed' ? completed : reserved;
      target[line.originalLineIndex] = (target[line.originalLineIndex] || 0) + Number(line.quantity || 0);
    }
  }
  // Count legacy embedded replacements until those records are migrated.
  if (!requests.some((request) => request.legacySale)
    && (sale.returnStockAppliedAt || ['Returned', 'Partial Return'].includes(sale.status))) {
    for (const line of sale.replacementItems || []) {
      const index = line.originalLineIndex ?? sale.items.findIndex((item) => String(item.product) === String(line.product));
      if (index >= 0) completed[index] = (completed[index] || 0) + Number(line.quantity || 0);
    }
  }
  return { completed, reserved };
};

// For the transaction picker: how many units of each listed sale can still be replaced, using the same
// counting as quantities() (open and completed requests, plus legacy replacements stored on the sale),
// with one query for the whole page.
const replacementAvailability = async (sales, userId) => {
  if (!sales.length) return new Map();
  const requests = await Replacement.find({
    sale: { $in: sales.map((sale) => sale._id) },
    userId,
    status: { $in: ['Pending', 'Approved', 'Completed'] }
  }).select('sale status items.originalLineIndex items.quantity legacySale').lean();
  const bySale = new Map();
  for (const request of requests) {
    const key = String(request.sale);
    if (!bySale.has(key)) bySale.set(key, []);
    bySale.get(key).push(request);
  }
  const result = new Map();
  for (const sale of sales) {
    const saleRequests = bySale.get(String(sale._id)) || [];
    const completed = {};
    const reserved = {};
    for (const request of saleRequests) {
      for (const line of request.items || []) {
        const target = request.status === 'Completed' ? completed : reserved;
        target[line.originalLineIndex] = (target[line.originalLineIndex] || 0) + Number(line.quantity || 0);
      }
    }
    if (!saleRequests.some((request) => request.legacySale)
      && (sale.returnStockAppliedAt || ['Returned', 'Partial Return'].includes(sale.status))) {
      for (const line of sale.replacementItems || []) {
        const index = line.originalLineIndex ?? (sale.items || []).findIndex((item) => String(item.product) === String(line.product));
        if (index >= 0) completed[index] = (completed[index] || 0) + Number(line.quantity || 0);
      }
    }
    const remaining = (sale.items || []).reduce((sum, item, index) => sum + availableReplacementQuantity(item.quantity, completed[index], reserved[index]), 0);
    const reservedTotal = Object.values(reserved).reduce((sum, value) => sum + value, 0);
    result.set(String(sale._id), { remaining, state: remaining > 0 ? 'available' : reservedTotal > 0 ? 'request-open' : 'fully-replaced' });
  }
  return result;
};

const quote = async (req, session, lock = false) => {
  const sale = await loadSale(req, session, lock);
  const verificationMethod = normalizeVerificationMethod(req.body.verificationMethod);
  if (!verificationMethod) fail('Choose a purchase verification method');
  const reported = getBusinessDayBoundsFromKey(req.body.issueReportedDate)?.start;
  if (!reported || getBusinessDateKey(reported) !== req.body.issueReportedDate || reported > new Date()) {
    fail('Enter a valid Issue Reported Date that is not in the future');
  }

  const { completed, reserved } = await quantities(sale, session);
  const requestedItems = Array.isArray(req.body.items) ? req.body.items : [];
  const ids = [
    ...sale.items.map((item) => item.product),
    ...requestedItems.filter((item) => item.exchangeProduct).map((item) => item.exchangeProduct)
  ];
  const products = await Product.find({ _id: { $in: ids }, userId: req.user.effectiveUserId }).session(session || null).lean();
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const seen = new Set();
  const exchangeDemand = new Map();

  const items = requestedItems.map((input) => {
    const index = Number(input.originalLineIndex);
    const original = sale.items[index];
    if (!original || seen.has(index)) fail('Select each original transaction item only once');
    seen.add(index);
    const remaining = availableReplacementQuantity(original.quantity, completed[index], reserved[index]);
    if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > remaining) {
      fail(`Maximum replaceable quantity is ${Math.max(0, remaining)} pcs. (${original.name})`);
    }
    if (!REPLACEMENT_REASON_OPTIONS.includes(input.reason)) fail('Choose a replacement reason for each item');
    if (input.reason === 'Other' && !input.remarks?.trim()) fail('Please describe the issue for Other');
    if ((input.reason === 'Quantity Shortage') !== (input.resolution === 'shortage')) {
      fail('Quantity Shortage must use Fulfill Missing Quantity, and that resolution is only valid for a shortage');
    }
    const originalProduct = productMap.get(String(original.product));
    if (!originalProduct?.category) {
      fail(`Product category is missing for ${original.name}; restore its catalog record before requesting replacement`);
    }

    let exchange = {};
    if (input.resolution === 'exchange') {
      const product = productMap.get(String(input.exchangeProduct));
      if (!product || product.archived || String(product._id) === String(original.product)) {
        fail('Choose a different active product from the catalog');
      }
      // An exchange may swap one item for a different number of another
      // product, so the exchange quantity is independent of the returned
      // quantity and only has to be a positive whole number the catalog can
      // actually release.
      if (!Number.isInteger(input.exchangeQuantity) || input.exchangeQuantity < 1) {
        fail('Enter a whole exchange quantity of at least 1');
      }
      const exchangeKey = String(product._id);
      const totalExchangeQuantity = (exchangeDemand.get(exchangeKey) || 0) + input.exchangeQuantity;
      if (Number(product.stock || 0) < totalExchangeQuantity) {
        fail(`${product.name} does not have enough available stock for this exchange`);
      }
      exchangeDemand.set(exchangeKey, totalExchangeQuantity);
      exchange = {
        exchangeProduct: product._id,
        exchangeName: product.name,
        exchangeSku: product.sku,
        exchangePrice: Number(product.price || 0),
        exchangeQuantity: input.exchangeQuantity,
        priceDifference: roundCurrency(Number(product.price || 0) * input.exchangeQuantity - Number(original.price || 0) * input.quantity)
      };
    }

    return {
      product: original.product,
      name: original.name,
      sku: original.sku,
      price: Number(original.price || 0),
      quantity: input.quantity,
      total: roundCurrency(Number(original.price || 0) * input.quantity),
      originalLineIndex: index,
      category: originalProduct.category,
      quantityPurchased: Number(original.quantity || 0),
      quantityPreviouslyReplaced: completed[index] || 0,
      remainingReplaceableQuantity: remaining,
      reason: input.reason,
      remarks: input.remarks?.trim() || '',
      resolution: input.resolution,
      ...exchange
    };
  });

  const policy = buildReplacementPolicySnapshot({ sale, requestDate: reported, selectedItems: items });
  if (!policy.eligible) fail(policy.status);
  const priceDifference = roundCurrency(items.reduce((sum, item) => sum + Number(item.priceDifference || 0), 0));
  return {
    sale: sale._id,
    userId: req.user.effectiveUserId,
    items,
    issueReportedDate: reported,
    verificationMethod,
    purchaseVerified: true,
    policy,
    customerNotes: req.body.customerNotes?.trim() || '',
    priceDifference,
    settlementStatus: priceDifference ? 'Required' : 'Not Required'
  };
};

// Calendar-month visibility is independent of the seven-day replacement policy.
const transactionPickerRange = (now = new Date()) => {
  const today = getBusinessDateKey(now);
  const [year, month, day] = today.split('-').map(Number);
  const previousMonthEnd = new Date(Date.UTC(year, month - 1, 0));
  const cutoffDay = Math.min(day, previousMonthEnd.getUTCDate());
  const cutoff = `${previousMonthEnd.getUTCFullYear()}-${String(previousMonthEnd.getUTCMonth() + 1).padStart(2, '0')}-${String(cutoffDay).padStart(2, '0')}`;
  return {
    $gte: getBusinessDayBoundsFromKey(cutoff).end,
    $lt: getBusinessDayBoundsFromKey(today).end
  };
};

exports.findTransactions = handle(async (req, res) => {
  const { page, limit } = pageOptions(req.query);
  const match = {
    userId: new mongoose.Types.ObjectId(req.user.effectiveUserId),
    status: { $in: ['Completed', 'Returned', 'Partial Return'] },
    createdAt: transactionPickerRange()
  };
  const and = [];
  const addRange = (start, end) => {
    const range = {};
    if (start) range.$gte = getBusinessDayBoundsFromKey(start)?.start;
    if (end) range.$lt = getBusinessDayBoundsFromKey(end)?.end;
    if (Object.keys(range).length) and.push({ createdAt: range });
  };
  addRange(req.query.startDate, req.query.endDate);
  // The default replacement view also shows recent out-of-period sales as
  // disabled reference rows. Eligibility is still calculated and enforced
  // from Delivery Date (or transaction date) for every returned sale.
  if (req.query.quick && req.query.quick !== 'last-7') {
    const range = resolveDateRange({ preset: req.query.quick });
    addRange(range.startKey, range.endKey);
  }
  const timeZone = getBusinessTimeZone();
  if (req.query.month) and.push({ $expr: { $eq: [{ $month: { date: '$createdAt', timezone: timeZone } }, Number(req.query.month)] } });
  if (req.query.year) and.push({ $expr: { $eq: [{ $year: { date: '$createdAt', timezone: timeZone } }, Number(req.query.year)] } });
  if (and.length) match.$and = and;
  const search = String(req.query.search || '').trim();
  const pipeline = [
    { $match: match },
    { $addFields: {
      transactionNumber: { $concat: ['TXN-', { $dateToString: { date: '$createdAt', format: '%Y', timezone: timeZone } }, '-', { $toUpper: { $substrBytes: [{ $toString: '$_id' }, 20, 4] } }] },
      customerLabel: { $cond: [{ $eq: [{ $trim: { input: { $ifNull: ['$customerName', ''] } } }, ''] }, 'N/A', '$customerName'] }
    } }
  ];
  if (search) {
    const searchPattern = containsRegex(search);
    pipeline.push({ $match: { $or: [
      { transactionNumber: searchPattern },
      { customerLabel: searchPattern },
      ...(mongoose.Types.ObjectId.isValid(req.query.search) ? [{ _id: new mongoose.Types.ObjectId(req.query.search) }] : [])
    ] } });
  }
  pipeline.push(
    { $sort: { createdAt: req.query.sort === 'oldest' ? 1 : -1, _id: req.query.sort === 'oldest' ? 1 : -1 } },
    { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'total' }] } }
  );
  const [result] = await Sale.aggregate(pipeline);
  const reportDate = req.query.reportedDate ? getBusinessDayBoundsFromKey(req.query.reportedDate)?.start : new Date();
  const salesWithCashiers = await enrichSalesWithRecordedCashiers(result.rows, req.user.effectiveUserId);
  const availability = await replacementAvailability(result.rows, req.user.effectiveUserId);
  res.json({
    sales: salesWithCashiers.map((sale) => {
      const policy = buildReplacementPolicySnapshot({ sale, requestDate: reportDate });
      const replacementAvailabilityState = availability.get(String(sale._id)) || { remaining: null, state: 'available' };
      // A sale with nothing left to replace stays listed for reference but cannot be selected.
      const blocked = replacementAvailabilityState.state === 'fully-replaced'
        ? 'Every item on this transaction has already been replaced.'
        : replacementAvailabilityState.state === 'request-open'
          ? 'A replacement request already covers every remaining item on this transaction.'
          : '';
      return {
        ...sale,
        paymentMethod: sale.paymentMethod || 'Cash',
        replacementAvailability: replacementAvailabilityState,
        policy: blocked ? { ...policy, eligible: false, status: blocked } : policy
      };
    }),
    total: result.count[0]?.total || 0,
    page,
    limit
  });
});

exports.transactionItems = handle(async (req, res) => {
  const rawSale = await Sale.findOne({ _id: req.params.id, userId: req.user.effectiveUserId }).lean();
  if (!rawSale) fail('Original transaction not found', 404);
  const [sale] = await enrichSalesWithRecordedCashiers([rawSale], req.user.effectiveUserId);
  if (!['Completed', 'Returned', 'Partial Return'].includes(sale.status)) fail('Only completed transactions can be used for an item replacement');
  const { completed, reserved } = await quantities(sale);
  const products = await Product.find({ _id: { $in: sale.items.map((item) => item.product) }, userId: req.user.effectiveUserId })
    .select('category productImages stock archived').lean();
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  res.json({
    sale: {
      ...sale,
      transactionNumber: transactionCode(sale),
      customerLabel: normalizeCustomerLabel(sale.customerName),
      paymentMethod: sale.paymentMethod || 'Cash'
    },
    items: sale.items.map((item, index) => {
      const product = productMap.get(String(item.product));
      return {
        ...item,
        image: product?.productImages?.[0] || '',
        originalLineIndex: index,
        category: product?.category || '',
        currentStock: Number(product?.stock || 0),
        quantityPurchased: Number(item.quantity || 0),
        quantityPreviouslyReplaced: completed[index] || 0,
        reservedQuantity: reserved[index] || 0,
        remainingReplaceableQuantity: availableReplacementQuantity(item.quantity, completed[index], reserved[index])
      };
    })
  });
});

exports.products = handle(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const searchPattern = search ? containsRegex(search) : null;
  const products = await Product.find({
    userId: req.user.effectiveUserId,
    archived: false,
    ...(searchPattern ? { $or: [{ name: searchPattern }, { sku: searchPattern }] } : {})
  }).select('name sku price stock category productImages archived').sort({ name: 1 }).limit(50).lean();
  res.json({ products });
});

exports.preview = handle(async (req, res) => res.json({ replacement: await present(await quote(req), req) }));

exports.create = handle(async (req, res) => {
  const clientRequestId = String(req.body?.clientRequestId || '').trim();
  if (clientRequestId.length > 128) fail('The replacement request key is invalid');
  if (clientRequestId) {
    const existing = await Replacement.findOne({ userId: req.user.effectiveUserId, clientRequestId });
    if (existing) return res.status(200).json({ replacement: await present(existing, req), duplicate: true });
  }

  let created;
  let duplicateInTransaction = false;
  try {
    created = await inTransaction(async (session) => {
      duplicateInTransaction = false;
      if (clientRequestId) {
        const existing = await Replacement.findOne({ userId: req.user.effectiveUserId, clientRequestId }).session(session);
        if (existing) {
          duplicateInTransaction = true;
          return existing;
        }
      }
      const data = await quote(req, session, true);
      const [replacement] = await Replacement.create([{
        ...data,
        clientRequestId: clientRequestId || undefined,
        activity: [activity(req, 'Request submitted'), activity(req, 'Purchase verified', data.verificationMethod)]
      }], { session });
      await AuditLog.create([{
        ownerId: String(req.user.effectiveUserId),
        actorId: String(req.user.email || req.user.id || ''),
        actor: actor(req),
        entity: 'Replacement',
        action: 'RequestSubmitted',
        details: JSON.stringify({ replacementId: replacement._id, saleId: replacement.sale, clientRequestId })
      }], { session });
      return replacement;
    });
  } catch (error) {
    if (error?.code === 11000 && clientRequestId) {
      const existing = await Replacement.findOne({ userId: req.user.effectiveUserId, clientRequestId });
      if (existing) return res.status(200).json({ replacement: await present(existing, req), duplicate: true });
    }
    throw error;
  }
  if (duplicateInTransaction) return res.status(200).json({ replacement: await present(created, req), duplicate: true });
  const originalSale = await Sale.findOne({ _id: created.sale, userId: created.userId }).select('customerName createdAt').lean();
  const code = replacementCode(created);
  const customer = normalizeCustomerLabel(originalSale?.customerName);
  const route = `/sales/returns-refunds?replacement=${encodeURIComponent(created._id)}`;
  await createForAuthorizedUsers({
    ownerId: req.user.effectiveUserId,
    permissionKey: 'returnsRefunds',
    actionPermissionKey: 'returnsRefunds',
    category: 'sales',
    eventType: 'replacement_request_submitted',
    relatedModule: 'Item Replacements',
    severity: 'info',
    title: 'Item Replacement Request Submitted',
    description: `Replacement request ${code} for ${customer} was submitted and is awaiting approval.`,
    route,
    actionRoute: route,
    actionLabel: 'Review replacement',
    entityType: 'Replacement',
    entityId: String(created._id),
    reference: code,
    context: customer,
    ...actorFromRequest(req),
    metadata: {
      status: created.status,
      customer,
      itemCount: created.items.length,
      originalTransaction: originalSale ? transactionCode(originalSale) : '',
      amount: Number(created.priceDifference || 0),
      reason: created.items[0]?.reason || ''
    },
    dedupeKey: `replacement-pending:${created._id}`
  }).catch(() => null);
  res.status(201).json({ replacement: await present(created, req) });
});

exports.list = handle(async (req, res) => {
  const { page, limit } = pageOptions(req.query);
  const filter = {
    userId: req.user.effectiveUserId,
    ...(req.query.status ? { status: req.query.status } : {})
  };
  const [rows, total, statusCounts] = await Promise.all([
    Replacement.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Replacement.countDocuments(filter),
    Replacement.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(req.user.effectiveUserId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);
  const stats = statusCounts.reduce((result, entry) => ({ ...result, [entry._id]: entry.count }), {});
  res.json({ replacements: await withSuppliers(req, await Promise.all(rows.map((row) => present(row, req)))), total, page, limit, stats });
});

// Adds the supplier each requested item most likely came from (see utils/replacementSuppliers.js).
// A failure here never hides the records; they are returned without supplier details.
const withSuppliers = async (req, presented) => {
  try {
    const entries = presented.flatMap((record) => (record.items || []).map((item) => ({
      productId: item.product, sku: item.sku, soldAt: record.originalSale?.offlineOccurredAt || record.originalSale?.createdAt
    })));
    const suppliers = await attributeSuppliers(req.user.effectiveUserId, entries);
    let index = 0;
    for (const record of presented) for (const item of record.items || []) {
      const supplier = suppliers[index++];
      item.supplier = supplier?.name ? { name: supplier.name, certainty: supplier.certainty } : null;
    }
  } catch (error) {
    console.warn('Replacement supplier lookup failed', error.message);
  }
  return presented;
};

exports.get = handle(async (req, res) => res.json({ replacement: await present(await record(req, req.params.id), req) }));

exports.approve = handle(async (req, res) => {
  if (!canApproveReplacements(req.user)) {
    fail('Only the owner, a Manager or a Supervisor can approve replacement requests. Nothing was changed.', 403);
  }
  const item = await inTransaction(async (session) => {
    const replacement = await record(req, req.params.id, session);
    if (replacement.status !== 'Pending') fail('Only pending requests can be approved');
    if (!replacement.purchaseVerified || !normalizeVerificationMethod(replacement.verificationMethod)) fail('Purchase verification is required');
    if (!replacement.policy?.eligible) fail(replacement.policy?.status || 'Replacement policy must be satisfied');
    replacement.status = 'Approved';
    replacement.approvedAt = new Date();
    replacement.approvalRemarks = req.body.approvalRemarks || '';
    replacement.activity.push(activity(req, 'Approved', replacement.approvalRemarks));
    await replacement.save({ session });
    await AuditLog.create([{
      ownerId: String(req.user.effectiveUserId),
      actorId: String(req.user.email || req.user.id || ''),
      actor: actor(req),
      entity: 'Replacement',
      action: 'Approved',
      details: JSON.stringify({ replacementId: replacement._id, remarks: replacement.approvalRemarks })
    }], { session });
    return replacement;
  });
  await notifyReplacementStatus(req, item, 'approved', 'The replacement request passed business review and is ready for fulfillment.').catch(() => null);
  res.json({ replacement: await present(item, req) });
});

exports.reject = handle(async (req, res) => {
  const item = await inTransaction(async (session) => {
    const replacement = await record(req, req.params.id, session);
    if (replacement.status !== 'Pending') fail('Only pending requests can be rejected');
    replacement.status = 'Rejected';
    replacement.rejectionReason = req.body.rejectionReason;
    replacement.activity.push(activity(req, 'Rejected', replacement.rejectionReason));
    await replacement.save({ session });
    await AuditLog.create([{
      ownerId: String(req.user.effectiveUserId),
      actorId: String(req.user.email || req.user.id || ''),
      actor: actor(req),
      entity: 'Replacement',
      action: 'Rejected',
      details: JSON.stringify({ replacementId: replacement._id, reason: replacement.rejectionReason })
    }], { session });
    return replacement;
  });
  await notifyReplacementStatus(req, item, 'rejected', item.rejectionReason, 'warning').catch(() => null);
  res.json({ replacement: await present(item, req) });
});

// A delivery has to reach a named person at an address, so those details are
// required whenever the fulfilment method is Delivery and cleared otherwise.
const resolveDeliveryContact = (body, replacement, fulfillmentMethod) => {
  if (fulfillmentMethod !== 'Delivery') {
    return { deliveryAddress: '', deliveryContactPerson: '', deliveryContactNumber: '' };
  }
  const contact = {
    deliveryAddress: String(body.deliveryAddress ?? replacement.deliveryAddress ?? '').trim(),
    deliveryContactPerson: String(body.deliveryContactPerson ?? replacement.deliveryContactPerson ?? '').trim(),
    deliveryContactNumber: String(body.deliveryContactNumber ?? replacement.deliveryContactNumber ?? '').trim()
  };
  if (!contact.deliveryAddress) fail('Enter the delivery address for this replacement');
  if (!contact.deliveryContactPerson) fail('Enter the contact person for this delivery');
  if (!contact.deliveryContactNumber) fail('Enter the contact number for this delivery');
  return contact;
};
const applyDeliveryContact = (replacement, body, fulfillmentMethod) => {
  Object.assign(replacement, resolveDeliveryContact(body, replacement, fulfillmentMethod));
};

exports.schedule = handle(async (req, res) => {
  const item = await inTransaction(async (session) => {
    const replacement = await record(req, req.params.id, session);
    if (replacement.status !== 'Approved') fail('Only approved requests can be scheduled');
    replacement.fulfillmentMethod = req.body.fulfillmentMethod;
    replacement.scheduledDeliveryDate = req.body.fulfillmentMethod === 'Delivery'
      ? getBusinessDayBoundsFromKey(req.body.scheduledDeliveryDate)?.start
      : undefined;
    if (replacement.fulfillmentMethod === 'Delivery'
      && (!replacement.scheduledDeliveryDate || getBusinessDateKey(replacement.scheduledDeliveryDate) < getBusinessDateKey(new Date()))) {
      fail('Choose today or a future replacement delivery date');
    }
    replacement.deliveryNotes = req.body.deliveryNotes || '';
    applyDeliveryContact(replacement, req.body, replacement.fulfillmentMethod);
    replacement.activity.push(activity(req, 'Fulfillment scheduled', replacement.fulfillmentMethod));
    await replacement.save({ session });
    await AuditLog.create([{
      ownerId: String(req.user.effectiveUserId),
      actorId: String(req.user.email || req.user.id || ''),
      actor: actor(req),
      entity: 'Replacement',
      action: 'FulfillmentScheduled',
      details: JSON.stringify({ replacementId: replacement._id, method: replacement.fulfillmentMethod, scheduledDeliveryDate: replacement.scheduledDeliveryDate })
    }], { session });
    return replacement;
  });
  await notifyReplacementStatus(req, item, 'scheduled', `Fulfillment method: ${item.fulfillmentMethod}.`, 'info').catch(() => null);
  res.json({ replacement: await present(item, req) });
});

exports.complete = handle(async (req, res) => {
  const outcome = await inTransaction(async (session) => {
    const item = await record(req, req.params.id, session);
    if (item.status === 'Completed') return { item, alreadyCompleted: true, inventoryStateChanges: [] };
    if (item.status !== 'Approved') fail('Only approved requests can be completed');

    const fulfillmentMethod = req.body.fulfillmentMethod || item.fulfillmentMethod || 'Release Now';
    const scheduledKey = req.body.scheduledDeliveryDate
      || (item.scheduledDeliveryDate ? getBusinessDateKey(item.scheduledDeliveryDate) : '');
    const scheduledDeliveryDate = fulfillmentMethod === 'Delivery'
      ? getBusinessDayBoundsFromKey(scheduledKey)?.start
      : undefined;
    if (fulfillmentMethod === 'Delivery') {
      if (!scheduledDeliveryDate) fail('Choose a replacement delivery date');
      if (getBusinessDateKey(scheduledDeliveryDate) > getBusinessDateKey(new Date())) {
        fail('Schedule the delivery now, then complete the replacement after the delivery is released');
      }
    }
    // Resolved before any stock or settlement write so a missing delivery
    // contact is rejected without rolling back inventory work.
    const deliveryContact = resolveDeliveryContact(req.body, item, fulfillmentMethod);

    // A cash refund to the customer must be covered by today's drawer, checked before any stock is moved.
    const plannedSettlement = settlementForDifference(roundCurrency(item.items.reduce((sum, line) => sum + Number(line.priceDifference || 0), 0)));
    if (plannedSettlement?.direction === 'refund') {
      const { opening, expectedCash } = await drawerCashToday({ userId: item.userId, session });
      if (!opening) fail('Set opening cash in Payments & Cash before completing an exchange that refunds cash. Nothing was changed.', 409);
      if (expectedCash < plannedSettlement.amount) {
        fail(`The drawer holds ${formatMoney(Math.max(0, expectedCash))}, which is less than the ${formatMoney(plannedSettlement.amount)} refund for this exchange. Nothing was changed.`, 409);
      }
    }

    const returns = Array.isArray(req.body.returns) ? req.body.returns : [];
    const movements = [];
    const inventoryStateChanges = [];
    const repCode = replacementCode(item);
    const originalSale = await Sale.findOne({ _id: item.sale, userId: item.userId })
      .session(session)
      .select('createdAt');
    if (!originalSale) fail('Original transaction not found', 404);
    const saleCode = transactionCode(originalSale);
    const movement = (product, quantity, type, reason, line, notes = '') => ({
      product,
      quantity,
      type,
      reason,
      notes: [notes, `Original transaction: ${saleCode}`, `Original line: ${line.originalLineIndex}`].filter(Boolean).join(' | '),
      reference: repCode,
      performedBy: req.user.email || actor(req),
      performedByName: actor(req),
      userId: req.user.effectiveUserId,
      date: new Date()
    });

    for (const line of item.items) {
      if (line.resolution === 'shortage') {
        line.physicalReturn = false;
      } else {
        const returned = returns.find((entry) => Number(entry.originalLineIndex) === Number(line.originalLineIndex));
        if (!returned) fail(`Confirm whether ${line.name} was physically returned`);
        line.physicalReturn = Boolean(returned.physicalReturn);
        if (line.physicalReturn) {
          if (!RETURN_HANDLING_OPTIONS.includes(returned.handling)) fail('Choose what should happen to the returned item');
          if (returned.handling === 'Other' && !returned.remarks?.trim()) fail('Explain the returned item handling');
          line.returnHandling = returned.handling;
          line.returnRemarks = returned.remarks || '';
        }
      }
    }
    const inventoryPlan = buildInventoryPlan(item.items);
    for (const entry of inventoryPlan.nonSellableReturns) {
      movements.push(movement(entry.product, entry.quantity, 'Adjustment', `Replacement Return - ${entry.line.returnHandling}`, entry.line, entry.line.returnRemarks));
    }

    // Issue replacement stock before restocking a return. An unsellable returned
    // item can never fund the outgoing fulfillment.
    for (const entry of inventoryPlan.outgoing) {
      const updated = await Product.findOneAndUpdate({
        _id: entry.product,
        userId: req.user.effectiveUserId,
        archived: false,
        stock: { $gte: entry.quantity }
      }, { $inc: { stock: -entry.quantity } }, { new: true, session });
      if (!updated) fail('Insufficient available stock or an inactive product. Try again when stock is available');
      const previousStatus = updated.status;
      await updated.save({ session });
      inventoryStateChanges.push({ product: updated, previousStatus });
      movements.push({ ...movement(entry.product, entry.quantity, 'Stock Out', 'Replacement Out', entry.line), currentStock: updated.stock });
    }

    for (const entry of inventoryPlan.incoming) {
      const updated = await Product.findOneAndUpdate({
        _id: entry.product,
        userId: req.user.effectiveUserId,
        archived: false
      }, { $inc: { stock: entry.quantity } }, { new: true, session });
      if (!updated) fail('Restore the returned product in the catalog before returning it to sellable stock');
      const previousStatus = updated.status;
      await updated.save({ session });
      inventoryStateChanges.push({ product: updated, previousStatus });
      movements.push({ ...movement(entry.product, entry.quantity, 'Stock In', 'Replacement Return', entry.line), currentStock: updated.stock });
    }

    for (const entry of movements.filter((movementEntry) => movementEntry.currentStock === undefined)) {
      const product = await Product.findById(entry.product).session(session).select('stock');
      entry.currentStock = Number(product?.stock || 0);
    }
    if (movements.length) await StockMovement.insertMany(movements, { session });

    const finalDifference = roundCurrency(item.items.reduce((sum, line) => sum + Number(line.priceDifference || 0), 0));
    item.priceDifference = finalDifference;
    const settlementPlan = settlementForDifference(finalDifference);
    if (settlementPlan) {
      const method = req.body.settlementMethod || 'Cash';
      if (method !== 'Cash') fail('Cash is the only payment method currently supported by Payments & Cash');
      const [settlement] = await ExchangeSettlement.create([{
        replacement: item._id,
        sale: item.sale,
        replacementCode: repCode,
        transactionCode: saleCode,
        userId: item.userId,
        direction: settlementPlan.direction,
        amount: settlementPlan.amount,
        paymentMethod: method,
        activity: settlementPlan.activity,
        description: settlementPlan.description,
        lines: item.items.filter((line) => line.resolution === 'exchange').map((line) => ({
          originalLineIndex: line.originalLineIndex,
          originalProduct: line.product,
          exchangeProduct: line.exchangeProduct,
          amount: line.priceDifference
        })),
        processedBy: actor(req),
        processedAt: new Date()
      }], { session });
      item.settlement = settlement._id;
      item.settlementStatus = 'Settled';
      item.settlementMethod = method;
      item.settlementProcessedAt = settlement.processedAt;
      item.activity.push(activity(req, settlementPlan.direction === 'payment' ? 'Exchange payment recorded' : 'Exchange refund recorded', `${method} ${settlementPlan.amount.toFixed(2)}`));
    } else {
      item.settlementStatus = 'Not Required';
    }

    item.fulfillmentMethod = fulfillmentMethod;
    item.scheduledDeliveryDate = scheduledDeliveryDate;
    item.deliveryNotes = req.body.deliveryNotes || item.deliveryNotes || '';
    Object.assign(item, deliveryContact);
    item.status = 'Completed';
    item.completedAt = new Date();
    item.activity.push(activity(req, 'Replacement completed', fulfillmentMethod));
    await item.save({ session });
    await AuditLog.create([{
      ownerId: String(req.user.effectiveUserId),
      actorId: String(req.user.email || req.user.id || ''),
      actor: actor(req),
      entity: 'Replacement',
      action: 'Completed',
      details: JSON.stringify({
        replacementId: item._id,
        saleId: item.sale,
        settlementId: item.settlement || null,
        stockMovementCount: movements.length
      })
    }], { session });
    return { item, alreadyCompleted: false, inventoryStateChanges };
  });

  if (!outcome.alreadyCompleted) {
    await Promise.all(outcome.inventoryStateChanges.map(({ product, previousStatus }) => (
      notifyInventoryStateChange({
        ownerId: req.user.effectiveUserId,
        product,
        previousStatus
      }).catch(() => null)
    )));
    await notifyReplacementStatus(req, outcome.item, 'completed', 'Inventory and any required exchange settlement were recorded automatically.').catch(() => null);
    if (outcome.item.settlement) {
      const settlement = await ExchangeSettlement.findOne({
        _id: outcome.item.settlement,
        userId: outcome.item.userId
      }).lean();
      if (settlement) {
        const code = replacementCode(outcome.item);
        const directionLabel = settlement.direction === 'refund' ? 'refund' : 'payment';
        const title = settlement.direction === 'refund' ? 'Exchange Refund Recorded' : 'Exchange Payment Recorded';
        const settlementDate = getBusinessDateKey(settlement.processedAt || settlement.createdAt || new Date());
        const route = `/sales/payments-cash?tab=ledger&search=${encodeURIComponent(code)}&date=${encodeURIComponent(settlementDate)}`;
        await createForAuthorizedUsers({
          ownerId: req.user.effectiveUserId,
          permissionKey: 'paymentsCash',
          actionPermissionKey: 'paymentsCash',
          category: 'sales',
          eventType: `exchange_${directionLabel}_recorded`,
          relatedModule: 'Payments & Cash',
          severity: 'success',
          title,
          description: `${formatMoney(settlement.amount)} cash ${directionLabel} was recorded automatically for item exchange ${code}.`,
          route,
          actionRoute: route,
          actionLabel: 'View cash ledger',
          entityType: 'ExchangeSettlement',
          entityId: String(settlement._id),
          reference: code,
          context: settlement.transactionCode || '',
          ...actorFromRequest(req),
          metadata: {
            amount: Number(settlement.amount || 0),
            direction: settlement.direction,
            paymentMethod: settlement.paymentMethod || 'Cash',
            replacementCode: code,
            originalTransaction: settlement.transactionCode || ''
          },
          dedupeKey: `exchange-settlement:${settlement._id}`
        }).catch(() => null);
      }
    }
  }

  res.json({
    replacement: await present(outcome.item, req),
    alreadyCompleted: outcome.alreadyCompleted,
    message: outcome.alreadyCompleted ? 'Replacement was already completed' : 'Replacement completed successfully'
  });
});

exports.retiredSettlement = (req, res) => res.status(409).json({
  message: 'Exchange settlements are created automatically when the replacement is completed. Do not use Adjust Cash.'
});

exports.retired = (req, res) => res.status(410).json({
  message: 'Use the Item Replacement workflow to create and fulfill a linked request. The old sale-changing return workflow is no longer available.'
});

exports._test = {
  canApproveReplacements,
  transactionPickerRange,
  quote,
  quantities,
  escapeRegex,
  replacementCode,
  availableReplacementQuantity,
  settlementForDifference,
  buildInventoryPlan,
  resolveDeliveryContact,
  RETURN_HANDLING_OPTIONS
};

// Shared receipt presentation for the unified, owner-scoped transaction feed.
exports.presentTransactionReplacement = present;
