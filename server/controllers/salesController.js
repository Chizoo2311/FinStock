const productStockStatus = require('../utils/productStockStatus');
const mongoose = require('mongoose');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const {
  actorFromRequest,
  createForAuthorizedUsers,
  formatMoney,
  notifyInventoryStateChange
} = require('../utils/notifications');
const { logSuspicious } = require('../utils/suspicious');
const { sendEmail, isValidEmail } = require('../utils/mailer');
const {
  DEFAULT_TAX_RATE,
  calculateSalePricing,
  roundCurrency
} = require('../utils/salePricing');
const {
  STANDARD_REPLACEMENT_DAYS,
  PROOF_OF_PURCHASE_METHODS,
  normalizeReplacementReason,
  normalizeVerificationMethod,
  normalizeItemCondition,
  buildReplacementPolicySnapshot
} = require('../utils/replacementPolicy');
const {
  normalizeCustomerLabel,
  enrichSalesWithRecordedCashiers
} = require('../utils/salePresentation');
const { containsRegex, exactRegex } = require('../utils/querySafety');

// ===== CONSTANTS =====
const FORECAST_LOOKBACK_DAYS = 120;
const FORECAST_CACHE_TTL_MS = Number(process.env.FORECAST_CACHE_TTL_MS || 5 * 60 * 1000);

// ===== ERROR CLASSES =====
class SaleError extends Error {
  // `code` lets the offline POS queue tell a business conflict (needs a person)
  // apart from a transport fault (safe to retry); `details` carries the
  // affected products so the cashier is told which stock changed.
  constructor(message, status, code = '', details = null) {
    super(message);
    this.status = status || 500;
    this.code = code;
    this.details = details;
  }
}

// Sales require atomic commits on every deployment.
let transactionsUnavailable = false;
const isTransactionUnsupported = (error) => {
  if (!error) return false;
  if (error.code === 20 || error.codeName === 'IllegalOperation') return true;
  return /Transaction numbers are only allowed|replica set|transactions are not supported|does not support transactions/i
    .test(String(error.message || ''));
};

// ===== HELPER FUNCTIONS =====

const canViewAllTenantSales = (req) => (
  ['admin', 'owner'].includes(req.user?.role)
  || req.user?.permissions?.salesReports === true
);

const saleReadFilter = (req, extra = {}) => {
  const filter = {
    ...extra,
    userId: req.user.effectiveUserId
  };
  if (!canViewAllTenantSales(req)) {
    const actorId = req.user?.id || req.user?._id;
    if (!mongoose.Types.ObjectId.isValid(actorId)) {
      filter.processedByUserId = null;
    } else {
      filter.processedByUserId = actorId;
    }
  }
  return filter;
};

const normalizeItems = (items) => {
  if (!Array.isArray(items)) return [];
  // Lines for the same product are added together, so stock is checked against the whole quantity.
  const merged = new Map();
  for (const entry of items) {
    const productId = String(entry?.productId || entry?.product || entry?._id || '');
    const quantity = parseInt(entry?.quantity, 10);
    if (!mongoose.Types.ObjectId.isValid(productId) || !Number.isFinite(quantity) || quantity <= 0) continue;
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }
  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
};

const invalidateSalesCache = async (userId) => {
  try {
    const { getRedisClient } = require('../utils/redisClient');
    const redisClient = getRedisClient();
    if (!redisClient) return;

    const pattern = `salesList:${userId}:*`;
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
  } catch (cacheError) {
    console.error('Sales cache invalidation error:', cacheError);
  }
};

const parseAuditDetails = (details) => {
  if (!details) return {};
  if (typeof details === 'object') return details;
  try {
    return JSON.parse(details);
  } catch (error) {
    return {};
  }
};

const resolveActorNameFromLogs = async (logs) => {
  const actorIds = Array.from(new Set(
    (logs || [])
      .map((log) => String(log?.actorId || '').trim().toLowerCase())
      .filter(Boolean)
  ));

  if (!actorIds.length) {
    return new Map();
  }

  const users = await User.find({
    $or: [
      { ownerEmailAddress: { $in: actorIds } },
      { businessEmail: { $in: actorIds } }
    ]
  })
    .select('fullName ownerEmailAddress businessEmail')
    .lean();

  const actorNameMap = new Map();
  users.forEach((user) => {
    const resolvedName = String(user?.fullName || '').trim();
    const ownerEmail = String(user?.ownerEmailAddress || '').trim().toLowerCase();
    const businessEmail = String(user?.businessEmail || '').trim().toLowerCase();

    if (resolvedName && ownerEmail) actorNameMap.set(ownerEmail, resolvedName);
    if (resolvedName && businessEmail) actorNameMap.set(businessEmail, resolvedName);
  });

  return actorNameMap;
};

const enrichSalesWithReturnActors = async (sales, ownerId) => {
  const saleList = Array.isArray(sales) ? sales : [];
  if (!saleList.length) return saleList;

  const saleIds = saleList
    .map((sale) => String(sale?._id || '').trim())
    .filter(Boolean);

  if (!saleIds.length) return saleList;

  const auditLogs = await AuditLog.find({
    ownerId: String(ownerId),
    entity: 'Sale',
    action: { $in: ['ReturnRequested', 'ReturnApproved', 'Return'] }
  })
    .sort({ createdAt: -1 })
    .lean();

  const relevantLogs = auditLogs.filter((log) => {
    const details = parseAuditDetails(log?.details);
    const saleId = String(details?.saleId || details?.sale?._id || '').trim();
    return saleIds.includes(saleId);
  });

  if (!relevantLogs.length) return saleList;

  const actorNameMap = await resolveActorNameFromLogs(relevantLogs);
  const saleActorMap = new Map();

  relevantLogs.forEach((log) => {
    const details = parseAuditDetails(log?.details);
    const saleId = String(details?.saleId || details?.sale?._id || '').trim();
    if (!saleId) return;

    const existing = saleActorMap.get(saleId) || {};
    const actorId = String(log?.actorId || '').trim().toLowerCase();
    const actorLabel = String(actorNameMap.get(actorId) || log?.actor || log?.actorId || '').trim();

    if (!actorLabel) return;

    if (log.action === 'ReturnRequested' && !existing.returnRequestedBy) {
      existing.returnRequestedBy = actorLabel;
    }
    if (log.action === 'ReturnApproved' && !existing.returnApprovedBy) {
      existing.returnApprovedBy = actorLabel;
    }
    if (log.action === 'Return' && !existing.returnProcessedBy) {
      existing.returnProcessedBy = actorLabel;
    }

    saleActorMap.set(saleId, existing);
  });

  return saleList.map((sale) => {
    const saleId = String(sale?._id || '').trim();
    const actorInfo = saleActorMap.get(saleId);
    if (!actorInfo) return sale;

    return {
      ...sale,
      returnRequestedBy: sale.returnRequestedBy || actorInfo.returnRequestedBy || '',
      returnApprovedBy: sale.returnApprovedBy || actorInfo.returnApprovedBy || '',
      returnProcessedBy: sale.returnProcessedBy || actorInfo.returnProcessedBy || ''
    };
  });
};

const getActorDisplayName = async (req) => {
  const requestName = String(
    req?.user?.fullName
    || req?.user?.name
    || req?.user?.ownerName
    || ''
  ).trim();
  const requestEmail = String(
    req?.user?.email
    || req?.user?.ownerEmailAddress
    || req?.user?.businessEmail
    || ''
  ).trim().toLowerCase();

  try {
    const actorId = req?.user?.id || req?.user?._id || null;
    if (actorId) {
      const actor = await User.findById(actorId)
        .select('fullName ownerEmailAddress businessEmail')
        .lean();
      const actorName = String(actor?.fullName || '').trim();
      if (actorName) return actorName;
      const actorEmail = String(actor?.ownerEmailAddress || actor?.businessEmail || '').trim().toLowerCase();
      if (actorEmail) return actorEmail;
    }
  } catch (error) {
    console.error('Failed to resolve sales actor display name:', error);
  }

  return requestName || requestEmail || 'N/A';
};

const isPrivilegedReplacementActor = (req) => ['admin', 'owner'].includes(String(req?.user?.role || '').toLowerCase());

const appendReplacementAuditEntry = (sale, action, actor, remarks = '') => {
  sale.replacementAuditTrail = Array.isArray(sale.replacementAuditTrail) ? sale.replacementAuditTrail : [];
  sale.replacementAuditTrail.push({
    action,
    actor,
    remarks: String(remarks || '').trim(),
    createdAt: new Date()
  });
};

const normalizeReplacementStatusForClient = (status) => {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'returned' || normalized === 'partial return' || normalized === 'partial-return') return 'Completed';
  return status || 'Completed';
};

const buildReplacementPresentation = (sale) => ({
  replacementWindowDays: Number(sale?.replacementWindowDays || STANDARD_REPLACEMENT_DAYS),
  replacementStartDate: sale?.replacementStartDate || sale?.deliveryDate || sale?.createdAt || null,
  daysElapsed: sale?.replacementDaysElapsed ?? null,
  withinReplacementPeriod: sale?.withinReplacementPeriod ?? null,
  eligibilityStatus: sale?.replacementEligibilityStatus || '',
  replacementRuleApplied: sale?.replacementRuleApplied || '',
  tileSameDayRuleApplicable: Boolean(sale?.tileSameDayRuleApplicable),
  lateTileDamageReport: Boolean(sale?.lateTileDamageReport),
  proofOfPurchaseVerified: Boolean(sale?.proofOfPurchaseVerified),
  proofOfPurchaseStatus: sale?.proofOfPurchaseStatus || '',
  verificationMethod: sale?.proofOfPurchaseVerificationMethod || '',
  verifiedBy: sale?.proofOfPurchaseVerifiedBy || '',
  verifiedAt: sale?.proofOfPurchaseVerifiedAt || null,
  assessmentStatus: sale?.assessmentStatus || 'Pending',
  assessmentCondition: sale?.assessmentCondition || '',
  assessmentFindings: sale?.assessmentFindings || '',
  assessedBy: sale?.assessedBy || '',
  assessedAt: sale?.assessedAt || null,
  overrideRequired: Boolean(sale?.overrideRequired),
  overrideReason: sale?.overrideReason || '',
  overrideBy: sale?.overrideBy || '',
  overrideAt: sale?.overrideAt || null,
  returnedItemDisposition: sale?.returnedItemDisposition || 'For Inspection',
  customerRemarks: sale?.replacementCustomerRemarks || '',
  rejectionReason: sale?.rejectionReason || '',
  currentStatus: normalizeReplacementStatusForClient(sale?.status)
});

const buildReplacementLineItems = async (sale, rawItems) => {
  const saleItems = Array.isArray(sale?.items) ? sale.items : [];
  const requestedItems = Array.isArray(rawItems) && rawItems.length > 0 ? rawItems : saleItems.map((item, index) => ({
    originalLineIndex: index,
    productId: item.product,
    quantity: item.quantity
  }));

  const products = await Product.find({
    _id: { $in: saleItems.map((item) => item.product) },
    userId: sale.userId,
    archived: false
  })
    .select('name sku category')
    .lean();
  const productMap = new Map(products.map((product) => [String(product._id), product]));

  return requestedItems.map((item) => {
    const explicitIndex = Number(item.originalLineIndex);
    let lineIndex = Number.isInteger(explicitIndex) ? explicitIndex : -1;
    if (lineIndex < 0) {
      lineIndex = saleItems.findIndex((saleItem) => (
        String(saleItem.product || '') === String(item.productId || item.product || item._id || '')
        && String(saleItem.sku || '') === String(item.sku || saleItem.sku || '')
      ));
    }
    if (lineIndex < 0 || !saleItems[lineIndex]) {
      throw new SaleError('One or more selected items do not belong to the original transaction', 400);
    }

    const saleItem = saleItems[lineIndex];
    const productInfo = productMap.get(String(saleItem.product || '')) || {};
    const purchasedQuantity = Number(saleItem.quantity || 0);
    const requestedQuantity = Number(item.quantity || 0);
    if (!Number.isFinite(requestedQuantity) || requestedQuantity <= 0) {
      throw new SaleError(`Requested quantity is invalid for ${saleItem.name || 'the selected item'}`, 400);
    }
    if (requestedQuantity > purchasedQuantity) {
      throw new SaleError(`${saleItem.name} exceeds the remaining replaceable quantity of ${purchasedQuantity}`, 400);
    }

    return {
      product: saleItem.product,
      name: saleItem.name,
      sku: saleItem.sku,
      price: Number(saleItem.price || 0),
      quantity: requestedQuantity,
      total: Number(saleItem.price || 0) * requestedQuantity,
      originalLineIndex: lineIndex,
      category: productInfo.category || '',
      quantityPurchased: purchasedQuantity,
      quantityPreviouslyReplaced: 0,
      remainingReplaceableQuantity: Math.max(0, purchasedQuantity - requestedQuantity)
    };
  });
};

// An atomic $inc bypasses the document middleware that keeps `status` in step
// with `stock`, so the status is recomputed by re-saving the product after one.
const refreshProductStatus = async (productId, userId) => {
  const product = await Product.findOne({ _id: productId, userId });
  if (product) await product.save();
  return product;
};

const matched = (result) => Number(result?.matchedCount ?? result?.n ?? 0) > 0;

// Hands back stock taken by an attempt that then failed. Without a transaction
// nothing unwinds on its own, and silently swallowing inventory is worse than
// the failure itself.
const releaseReservedStock = async (reserved, userId) => {
  for (const item of reserved) {
    try {
      await Product.updateOne({ _id: item.productId, userId }, { $inc: { stock: item.quantity } });
      await refreshProductStatus(item.productId, userId);
    } catch (releaseError) {
      console.error('Unable to release reserved stock after a failed sale:', releaseError);
    }
  }
};

// Every product whose current stock cannot cover the requested quantity. The
// POS shows these names when a sale was held offline while stock moved.
const collectStockConflicts = (productsMap, items) => items.reduce((conflicts, item) => {
  const product = productsMap.get(item.productId.toString());
  if (product && (product.stock || 0) < item.quantity) {
    conflicts.push({
      productId: product._id.toString(),
      name: product.name,
      requested: item.quantity,
      available: Math.max(0, product.stock || 0),
      reason: 'stock'
    });
  }
  return conflicts;
}, []);

const buildSale = (productsMap, items, payload, userId, processedBy = '', processedByUserId = null) => {
  const saleItems = items.map((item) => {
    const product = productsMap.get(item.productId.toString());
    const price = Number(payload.authorizedOfflinePrices?.[item.productId.toString()] ?? product.price ?? 0);
    if (!Number.isFinite(price) || price <= 0) {
      throw new SaleError(`${product.name} has no selling price. Set its price in Product Catalog first. No sale was recorded.`, 409, 'SALE_PRICE_MISSING');
    }
    const total = price * item.quantity;
    return {
      product: product._id,
      name: product.name,
      sku: product.sku,
      price,
      quantity: item.quantity,
      total
    };
  });

  const subtotal = roundCurrency(saleItems.reduce((sum, i) => sum + i.total, 0));
  let pricing;
  try {
    pricing = calculateSalePricing({
      subtotal,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      // VAT is the system rate; a rate sent by the browser is ignored.
      taxRate: DEFAULT_TAX_RATE,
      deliveryFee: payload.deliveryFee
    });
  } catch (error) {
    if (error.code === 'INVALID_DISCOUNT') throw new SaleError(error.message, 400);
    throw error;
  }
  const {
    discountType,
    discountValue,
    discountAmount,
    taxableAmount,
    taxRate,
    taxAmount,
    deliveryFee,
    total
  } = pricing;
  const hasTenderedAmount = payload.amountTendered !== undefined && payload.amountTendered !== null && payload.amountTendered !== '';
  if (payload.offlineOccurredAt && (!hasTenderedAmount || !Number.isFinite(payload.amountTendered)
    || roundCurrency(payload.offlineTotal) !== total)) {
    throw new SaleError('Offline payment totals need review. No server records were changed; keep the local receipt and contact the owner.', 409, 'SALE_OFFLINE_TOTAL');
  }
  const amountTendered = hasTenderedAmount
    ? roundCurrency(Math.max(0, Number(payload.amountTendered || 0)))
    : total;
  if (amountTendered < total) {
    throw new SaleError(`Insufficient amount tendered. Total is PHP ${total.toFixed(2)}.`, 400);
  }
  const changeAmount = roundCurrency(Math.max(0, amountTendered - total));

  return new Sale({
    ...(payload.offlineOccurredAt ? { createdAt: new Date(payload.offlineOccurredAt), offlineOccurredAt: new Date(payload.offlineOccurredAt), syncedAt: new Date() } : {}),
    clientRequestId: payload.clientRequestId || undefined,
    items: saleItems,
    customerName: normalizeCustomerLabel(payload.customerName),
    customerEmail: payload.customerEmail?.trim()?.toLowerCase() || '',
    customerPhone: String(payload.customerPhone || '').trim(),
    customerAddress: String(payload.customerAddress || '').trim(),
    processedBy,
    processedByUserId: mongoose.Types.ObjectId.isValid(processedByUserId) ? processedByUserId : null,
    paymentMethod: payload.paymentMethod || 'Cash',
    status: 'Completed',
    subtotal,
    discountType,
    discountValue,
    discountAmount,
    taxableAmount,
    taxRate,
    taxAmount,
    deliveryFee,
    deliveryDate: payload.deliveryDate ? new Date(payload.deliveryDate) : null,
    amountTendered,
    changeAmount,
    total,
    notes: payload.notes?.trim() || '',
    userId
  });
};

const applyReturnStock = async ({ sale, userId, actorEmail, session }) => {
  if (sale.returnStockAppliedAt) {
    return;
  }

  const returnedItems = Array.isArray(sale.replacementItems) && sale.replacementItems.length > 0
    ? sale.replacementItems
    : sale.items;
  const positiveReturnedItems = returnedItems.filter((item) => Number(item.quantity || 0) > 0);
  const disposition = String(sale.returnedItemDisposition || 'For Inspection').trim();
  const shouldReturnToSellableStock = disposition === 'Sellable / Returned to Stock';

  const movements = [];

  for (const item of positiveReturnedItems) {
    if (shouldReturnToSellableStock) {
      await Product.updateOne(
        { _id: item.product, userId, archived: false },
        { $inc: { stock: item.quantity }, $set: { condition: 'Returned' } },
        session ? { session } : undefined
      );
    } else {
      await Product.updateOne(
        { _id: item.product, userId, archived: false },
        { $set: { condition: disposition } },
        session ? { session } : undefined
      );
    }

    movements.push({
      product: item.product,
      type: shouldReturnToSellableStock ? 'Stock In' : 'Adjustment',
      quantity: item.quantity,
      reason: shouldReturnToSellableStock ? 'Replacement Return' : `Replacement Return - ${disposition}`,
      batch: '',
      supplier: '',
      reference: sale._id.toString(),
      notes: sale.returnReason || '',
      performedBy: actorEmail || 'User',
      performedByName: actorEmail || 'User',
      date: new Date(),
      currentStock: 0,
      userId
    });
  }

  if (movements.length > 0) {
    if (session) {
      await StockMovement.insertMany(movements, { session });
    } else {
      await StockMovement.insertMany(movements);
    }
  }

  sale.returnStockAppliedAt = new Date();
};

const normalizeIssuedReplacementItems = (items) => {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => ({
      productId: item.productId || item.product || item._id,
      quantity: parseInt(item.quantity, 10)
    }))
    .filter((item) => item.productId && Number.isFinite(item.quantity) && item.quantity > 0);
};

const getReplacementItemsValue = (items) => (
  Array.isArray(items)
    ? items.reduce((sum, item) => {
      const quantity = Number(item.quantity || 0);
      const total = Number(item.total);
      if (Number.isFinite(total) && total > 0) {
        return sum + total;
      }
      return sum + (Number(item.price || 0) * (Number.isFinite(quantity) ? quantity : 0));
    }, 0)
    : 0
);

const rememberOriginalSaleValue = (sale) => {
  if (sale.originalSubtotal === null || sale.originalSubtotal === undefined) {
    sale.originalSubtotal = Number(sale.subtotal || 0);
  }
  if (sale.originalTotal === null || sale.originalTotal === undefined) {
    sale.originalTotal = Number(sale.total || 0);
  }
};

const adjustSaleValue = (sale, amount) => {
  const value = Number(amount || 0);
  sale.subtotal = Math.max(0, Number(sale.subtotal || 0) + value);
  sale.total = Math.max(0, Number(sale.total || 0) + value);
};

const applyIssuedReplacementStock = async ({ sale, issuedItems, userId, actorEmail, session }) => {
  const normalizedItems = normalizeIssuedReplacementItems(issuedItems);
  if (!normalizedItems.length) {
    throw new SaleError('Choose at least one replacement product before completing', 400);
  }

  const products = await Product.find({
    _id: { $in: normalizedItems.map((item) => item.productId) },
    userId,
    archived: false
  }).session(session || null);
  const productsMap = new Map(products.map((product) => [product._id.toString(), product]));

  const issuedSaleItems = [];
  for (const item of normalizedItems) {
    const product = productsMap.get(item.productId.toString());
    if (!product) {
      throw new SaleError('Replacement product not found', 404);
    }
    if ((product.stock || 0) < item.quantity) {
      throw new SaleError(`Insufficient stock for replacement product: ${product.name}`, 400);
    }

    const price = Number(product.price || 0);
    issuedSaleItems.push({
      product: product._id,
      name: product.name,
      sku: product.sku,
      price,
      quantity: item.quantity,
      total: price * item.quantity
    });
  }

  const returnedItems = Array.isArray(sale.replacementItems) && sale.replacementItems.length > 0
    ? sale.replacementItems
    : sale.items;
  const returnedValue = getReplacementItemsValue(returnedItems);
  const issuedValue = getReplacementItemsValue(issuedSaleItems);
  if (issuedValue < returnedValue) {
    throw new SaleError(
      `Products to Give Customer value must be at least the Total Replacement Value. Needed ${returnedValue.toFixed(2)}, selected ${issuedValue.toFixed(2)}.`,
      400
    );
  }

  for (const item of normalizedItems) {
    const product = productsMap.get(item.productId.toString());
    product.stock = (product.stock || 0) - item.quantity;
    await product.save(session ? { session } : undefined);
  }

  const movements = issuedSaleItems.map((item) => ({
    product: item.product,
    type: 'Stock Out',
    quantity: item.quantity,
    reason: 'Replacement Out',
    batch: '',
    supplier: '',
    reference: sale._id.toString(),
    notes: sale.returnReason || '',
    performedBy: actorEmail || 'User',
    performedByName: actorEmail || 'User',
    date: new Date(),
    currentStock: 0,
    userId
  }));

  if (session) {
    await StockMovement.insertMany(movements, { session });
  } else {
    await StockMovement.insertMany(movements);
  }

  sale.issuedReplacementItems = issuedSaleItems;
};

// Text placed in the receipt email is escaped so a product or customer name cannot change the email's markup.
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));

const buildReceiptEmailHtml = (sale) => {
  const createdAt = sale?.createdAt ? new Date(sale.createdAt) : new Date();
  const transactionCode = `TXN-${createdAt.getFullYear()}-${String(sale?._id || '')
    .slice(-4)
    .toUpperCase() || '0000'}`;
  const discountAmount = Number(sale.discountAmount || 0);
  const taxRate = Number(sale.taxRate || 0);
  const taxAmount = Number(sale.taxAmount || 0);
  const deliveryFee = Number(sale.deliveryFee || 0);
  const discountLabel = sale.discountType === 'amount'
    ? `Discount (Fixed PHP ${Number(sale.discountValue || 0).toFixed(2)})`
    : `Discount (${Number(sale.discountValue || 0).toFixed(2).replace(/\.00$/, '')}%)`;
  const itemsHtml = Array.isArray(sale?.items) && sale.items.length > 0
    ? sale.items.map((item) => `
      <tr>
        <td style="padding:8px 0;color:#0f172a;font-weight:600;">${escapeHtml(item.name || 'Item')}</td>
        <td style="padding:8px 0;color:#475569;text-align:center;">${Number(item.quantity || 0)}</td>
        <td style="padding:8px 0;color:#475569;text-align:right;">PHP ${Number(item.price || 0).toFixed(2)}</td>
        <td style="padding:8px 0;color:#0f172a;text-align:right;font-weight:600;">PHP ${Number(item.total || 0).toFixed(2)}</td>
      </tr>
    `).join('')
    : `
      <tr>
        <td colspan="4" style="padding:8px 0;color:#64748b;text-align:center;">No items found</td>
      </tr>
    `;

  return `
    <div style="font-family:Segoe UI,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
      <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;">
        <div style="padding:24px 28px;background:linear-gradient(135deg,#f8fafc 0%,#fff7ed 100%);border-bottom:1px solid #e2e8f0;">
          <div style="font-size:22px;font-weight:700;">David's Home Finishing Center</div>
          <div style="font-size:14px;color:#64748b;margin-top:4px;">Official Receipt</div>
        </div>
        <div style="padding:24px 28px;">
          <div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
            <div>
              <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8;">Transaction</div>
              <div style="font-size:18px;font-weight:700;margin-top:4px;">${transactionCode}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8;">Date</div>
              <div style="font-size:15px;font-weight:600;margin-top:4px;">${createdAt.toLocaleString()}</div>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="padding:0 0 10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;text-align:left;">Item</th>
                <th style="padding:0 0 10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;text-align:center;">Qty</th>
                <th style="padding:0 0 10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;text-align:right;">Price</th>
                <th style="padding:0 0 10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>
          <div style="margin-top:24px;padding-top:20px;border-top:1px dashed #cbd5e1;">
            <div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>Subtotal</span><strong>PHP ${Number(sale.subtotal || 0).toFixed(2)}</strong></div>
            ${discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>${discountLabel}</span><strong>-PHP ${discountAmount.toFixed(2)}</strong></div>` : ''}
            <div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>VAT (${(taxRate * 100).toFixed(0)}%)</span><strong>PHP ${taxAmount.toFixed(2)}</strong></div>
            ${deliveryFee > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>Delivery Fee</span><strong>PHP ${deliveryFee.toFixed(2)}</strong></div>` : ''}
            <div style="display:flex;justify-content:space-between;padding:8px 0 4px;border-top:2px solid #0f172a;color:#0f172a;font-size:16px;"><span>Total</span><strong>PHP ${Number(sale.total || 0).toFixed(2)}</strong></div>
            <div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>Amount Tendered</span><strong>PHP ${Number(sale.amountTendered || 0).toFixed(2)}</strong></div>
            <div style="display:flex;justify-content:space-between;padding:4px 0;color:#16a34a;"><span>Change</span><strong>PHP ${Number(sale.changeAmount || 0).toFixed(2)}</strong></div>
            <div style="border-top:1px dashed #cbd5e1;margin:8px 0 2px;"></div>
            <div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;"><span>Customer Name</span><strong>${escapeHtml(normalizeCustomerLabel(sale.customerName))}</strong></div>
            ${sale.customerPhone ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;gap:12px;"><span>Contact Number</span><strong style="text-align:right;overflow-wrap:anywhere;">${escapeHtml(sale.customerPhone)}</strong></div>` : ''}
            ${sale.customerEmail ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;gap:12px;"><span>Email</span><strong style="text-align:right;overflow-wrap:anywhere;">${escapeHtml(sale.customerEmail)}</strong></div>` : ''}
            ${sale.customerAddress ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;gap:12px;"><span>Delivery Address</span><strong style="text-align:right;overflow-wrap:anywhere;">${escapeHtml(sale.customerAddress)}</strong></div>` : ''}
            ${sale.notes ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#475569;gap:12px;"><span>Notes</span><strong style="text-align:right;overflow-wrap:anywhere;">${escapeHtml(sale.notes)}</strong></div>` : ''}
          </div>
        </div>
      </div>
    </div>
  `;
};

const buildReceiptEmailText = (sale, transactionCode) => {
  const createdAt = sale?.createdAt ? new Date(sale.createdAt) : new Date();
  const lines = [
    'David\'s Home Finishing Center',
    'Official Receipt',
    '',
    `Transaction: ${transactionCode}`,
    `Date: ${createdAt.toLocaleString()}`,
    '',
    'Items:'
  ];

  if (Array.isArray(sale?.items) && sale.items.length > 0) {
    sale.items.forEach((item) => {
      lines.push(
        `- ${item.name || 'Item'} (${item.sku || 'No SKU'}): ${Number(item.quantity || 0)} x PHP ${Number(item.price || 0).toFixed(2)} = PHP ${Number(item.total || 0).toFixed(2)}`
      );
    });
  } else {
    lines.push('- No items found');
  }

  lines.push(
    '',
    `Subtotal: PHP ${Number(sale.subtotal || 0).toFixed(2)}`
  );

  if (Number(sale.discountAmount || 0) > 0) {
    const label = sale.discountType === 'amount'
      ? `Discount (Fixed PHP ${Number(sale.discountValue || 0).toFixed(2)})`
      : `Discount (${Number(sale.discountValue || 0).toFixed(2).replace(/\.00$/, '')}%)`;
    lines.push(`${label}: -PHP ${Number(sale.discountAmount || 0).toFixed(2)}`);
  }

  lines.push(`VAT (${(Number(sale.taxRate || 0) * 100).toFixed(0)}%): PHP ${Number(sale.taxAmount || 0).toFixed(2)}`);

  if (Number(sale.deliveryFee || 0) > 0) {
    lines.push(`Delivery Fee: PHP ${Number(sale.deliveryFee || 0).toFixed(2)}`);
  }

  lines.push(
    `Total: PHP ${Number(sale.total || 0).toFixed(2)}`,
    `Amount Tendered: PHP ${Number(sale.amountTendered || 0).toFixed(2)}`,
    `Change: PHP ${Number(sale.changeAmount || 0).toFixed(2)}`,
    '',
    `Customer Name: ${normalizeCustomerLabel(sale.customerName)}`
  );

  if (sale.customerPhone) lines.push(`Contact Number: ${sale.customerPhone}`);
  if (sale.customerEmail) lines.push(`Email: ${sale.customerEmail}`);
  if (sale.customerAddress) lines.push(`Delivery Address: ${sale.customerAddress}`);
  if (sale.notes) lines.push(`Notes: ${sale.notes}`);

  lines.push('', 'Thank you for shopping!', 'This serves as your official receipt.');

  return lines.join('\n');
};

// Runs inside the sale transaction when the database supports one. Without a
// session the same steps run in an order that can be compensated, and stock is
// taken with conditional atomic updates so nothing can oversell.
const processSale = async (req, session) => {
  if (!session) {
    throw new SaleError('Safe sale processing is unavailable. No sale was recorded.', 503, 'SALE_TRANSACTIONS_UNAVAILABLE');
  }
  if (req.body.offlineCatalog || req.body.offlineOccurredAt) {
    try {
      req.body.authorizedOfflinePrices = require('../utils/offlinePos').verifyOfflineSale(req.body, req.user);
    } catch {
      throw new SaleError('Offline sale needs review: authorization, sale time, or payment details could not be verified. No server records were changed. Keep the local sale and contact the owner.', 409, 'SALE_OFFLINE_AUTHORIZATION');
    }
  }
  const items = normalizeItems(req.body.items);
  if (items.length === 0) {
    throw new SaleError('No sale items provided', 400);
  }
  const actorDisplayName = await getActorDisplayName(req);

  const productIds = items.map((i) => i.productId);
  const products = await Product.find({
    _id: { $in: productIds },
    userId: req.user.effectiveUserId,
    archived: false
  }).session(session || null);

  if (products.length !== productIds.length) {
    const found = new Set(products.map((p) => p._id.toString()));
    const missing = productIds.map(String).filter((id) => !found.has(id));
    throw new SaleError(
      'One or more products are no longer available',
      404,
      'SALE_PRODUCT_UNAVAILABLE',
      { conflicts: missing.map((productId) => ({ productId, reason: 'unavailable' })) }
    );
  }

  const productsMap = new Map(products.map((p) => [p._id.toString(), p]));

  const stockConflicts = collectStockConflicts(productsMap, items);
  if (stockConflicts.length) {
    throw new SaleError(
      `Insufficient stock for ${stockConflicts.map((entry) => entry.name).join(', ')}`,
      409,
      'SALE_STOCK_CONFLICT',
      { conflicts: stockConflicts }
    );
  }

  const updatedProducts = [];
  const inventoryStateChanges = [];
  const reserved = [];

  try {
    for (const item of items) {
      const product = productsMap.get(item.productId.toString());
      if (!product) {
        throw new SaleError('Product not found', 404);
      }
      const previousStatus = product.status;
      if (session) {
        if ((product.stock || 0) < item.quantity) {
          throw new SaleError(`Insufficient stock for ${product.name}`, 400);
        }
        product.stock = (product.stock || 0) - item.quantity;
        product.status = productStockStatus(product.stock, product.reorderLevel);
        updatedProducts.push(product);
        inventoryStateChanges.push({ product, previousStatus });
        continue;
      }
      // The `stock: { $gte }` guard is what makes this safe without a
      // transaction: two cashiers cannot both take the last unit, because only
      // one conditional update can match.
      const applied = await Product.updateOne(
        {
          _id: product._id,
          userId: req.user.effectiveUserId,
          archived: false,
          stock: { $gte: item.quantity }
        },
        { $inc: { stock: -item.quantity } }
      );
      if (!matched(applied)) {
        const current = await Product.findOne({ _id: product._id, userId: req.user.effectiveUserId })
          .select('stock name').lean();
        throw new SaleError(
          `Insufficient stock for ${product.name}`,
          409,
          'SALE_STOCK_CONFLICT',
          {
            conflicts: [{
              productId: String(product._id),
              name: product.name,
              requested: item.quantity,
              available: Math.max(0, current?.stock || 0),
              reason: 'stock'
            }]
          }
        );
      }
      reserved.push({ productId: product._id, quantity: item.quantity });
      const refreshed = await refreshProductStatus(product._id, req.user.effectiveUserId);
      updatedProducts.push(refreshed || product);
      inventoryStateChanges.push({ product: refreshed || product, previousStatus });
    }

    const stockWrites = updatedProducts.map(product => ({ updateOne: {
      filter: { _id: product._id, userId: req.user.effectiveUserId, archived: false,
        stock: { $gte: items.find(item => String(item.productId) === String(product._id)).quantity } },
      update: { $set: { stock: product.stock, status: product.status, updatedAt: new Date() } }
    } }));
    const stockResult = await Product.bulkWrite(stockWrites, { session, ordered: true });
    if (stockResult.matchedCount !== stockWrites.length) {
      throw new SaleError('Stock changed while completing this sale. Refresh stock and retry.', 409, 'SALE_STOCK_CONFLICT');
    }

    const sale = buildSale(
      productsMap,
      items,
      req.body,
      req.user.effectiveUserId,
      actorDisplayName,
      req.user.id || req.user._id
    );
    if (session) {
      await sale.save({ session });
    } else {
      await sale.save();
    }

    const movements = items.map((item) => {
      const updated = updatedProducts.find((p) => p._id.toString() === item.productId.toString());
      return {
        product: item.productId,
        type: 'Stock Out',
        quantity: item.quantity,
        reason: 'Sale',
        batch: '',
        supplier: '',
        reference: sale._id.toString(),
        notes: req.body.notes || '',
        performedBy: req.user.email || 'User',
        date: new Date(),
        currentStock: updated?.stock ?? 0,
        userId: req.user.effectiveUserId
      };
    });

    if (session) {
      await StockMovement.insertMany(movements, { session });
    } else {
      await StockMovement.insertMany(movements);
    }

    sale.$locals.notificationInventoryChanges = inventoryStateChanges;
    if (sale.offlineOccurredAt) {
      const { getBusinessDateKey } = require('../utils/businessTime');
      await require('../models/CashReconciliation').updateOne({
        userId: req.user.effectiveUserId, businessDate: getBusinessDateKey(sale.createdAt)
      }, { $inc: { lateOfflineSalesTotal: sale.total, lateOfflineSalesCount: 1 } }, { session });
    }
    return sale;
  } catch (error) {
    // A duplicate clientRequestId lands here too: the sale already exists, so
    // this attempt's reservation must go back rather than double-deduct.
    if (!session && reserved.length) {
      await releaseReservedStock(reserved, req.user.effectiveUserId);
    }
    throw error;
  }
};

const publishSaleNotifications = async (req, sale) => {
  await Promise.all((sale.$locals.notificationInventoryChanges || []).map(({ product, previousStatus }) => (
    notifyInventoryStateChange({
      ownerId: req.user.effectiveUserId,
      product,
      previousStatus
    }).catch(() => null)
  )));

  await createForAuthorizedUsers({
    ownerId: req.user.effectiveUserId,
    recipientIds: [req.user.id],
    permissionKey: 'transactions',
    actionPermissionKey: 'transactions',
    category: 'sales',
    eventType: 'sale_completed',
    relatedModule: 'Transactions',
    severity: 'success',
    title: sale.paymentMethod === 'Cash' ? 'Cash Sale Completed' : 'Sale Completed',
    description: `${normalizeCustomerLabel(sale.customerName)} completed a ${formatMoney(sale.total)} ${String(sale.paymentMethod || 'cash').toLowerCase()} sale.`,
    route: `/owner/sales/transactions?transaction=${encodeURIComponent(sale._id)}`,
    actionRoute: `/owner/sales/transactions?transaction=${encodeURIComponent(sale._id)}`,
    actionLabel: 'View transaction',
    entityType: 'Sale',
    entityId: String(sale._id),
    reference: `TXN-${new Date(sale.createdAt).getFullYear()}-${String(sale._id).slice(-4).toUpperCase()}`,
    context: normalizeCustomerLabel(sale.customerName),
    ...actorFromRequest(req),
    metadata: {
      customer: normalizeCustomerLabel(sale.customerName),
      amount: Number(sale.total || 0),
      paymentMethod: sale.paymentMethod || 'Cash',
      itemCount: (sale.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0)
    },
    dedupeKey: `sale-completed:${sale._id}`
  }).catch(() => null);
};

const publishDiscountAuditEvents = async (req, sale, session) => {
  const transactionReference = `TXN-${new Date(sale.createdAt).getFullYear()}-${String(sale._id).slice(-4).toUpperCase()}`;
  const rawEvents = Array.isArray(req.body?.discountEvents) ? req.body.discountEvents : [];
  const events = rawEvents.length > 0
    ? rawEvents
    : (Number(sale.discountAmount || 0) > 0
      ? [{
          action: 'applied',
          previous: null,
          next: { type: sale.discountType, value: sale.discountValue }
        }]
      : []);

  const resolveSnapshot = (snapshot) => {
    if (!snapshot) return null;
    try {
      const pricing = calculateSalePricing({
        subtotal: sale.subtotal,
        discountType: snapshot.type,
        discountValue: snapshot.value,
        taxRate: sale.taxRate,
        deliveryFee: sale.deliveryFee
      });
      return {
        type: pricing.discountType,
        value: pricing.discountValue,
        amount: pricing.discountAmount
      };
    } catch (error) {
      return null;
    }
  };

  for (const event of events) {
    await logAudit({
      req,
      session,
      entity: 'Sale Discount',
      action: `Discount ${event.action.charAt(0).toUpperCase()}${event.action.slice(1)}`,
      details: {
        transactionId: String(sale._id),
        transactionReference,
        previous: resolveSnapshot(event.previous),
        next: resolveSnapshot(event.next),
        reason: event.reason || '',
        finalDiscountAmount: Number(sale.discountAmount || 0)
      }
    });
  }
};

// ===== HANDLER FUNCTIONS =====

const getInventoryReplacementHistory = async (req, res, next) => {
  try {
    const sales = await Sale.find({ userId: req.user.effectiveUserId, 'replacementItems.0': { $exists: true } })
      .select('_id createdAt replacementItems issuedReplacementItems customerName returnReason')
      .sort({ createdAt: -1 }).lean();
    res.json({ sales });
  } catch (error) { next(error); }
};

const getAllSales = async (req, res, next) => {
  try {
    const { getRedisClient } = require('../utils/redisClient');
    const redisClient = getRedisClient();
    const { startDate, endDate, status, search } = req.query;
    const filter = saleReadFilter(req);
    const saleScope = canViewAllTenantSales(req) ? 'all' : String(req.user?.id || req.user?._id || 'self');

    // Build cache key based on query params
    const cacheKey = `salesList:${filter.userId}:${saleScope}:${startDate || ''}:${endDate || ''}:${status || ''}:${search || ''}`;

    if (redisClient) {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return res.json(JSON.parse(cached));
      }
    }

    if (status && status !== 'all') {
      filter.status = exactRegex(status);
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    if (search) {
      const searchPattern = containsRegex(search);
      const or = [
        { customerName: searchPattern },
        { 'items.name': searchPattern },
        { 'items.sku': searchPattern }
      ];
      if (mongoose.Types.ObjectId.isValid(search)) {
        or.push({ _id: search });
      }
      filter.$or = or;
    }

    const sales = await Sale.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const salesWithReturnActors = await enrichSalesWithReturnActors(sales, req.user.effectiveUserId);
    const enrichedSales = (await enrichSalesWithRecordedCashiers(salesWithReturnActors, req.user.effectiveUserId)).map((sale) => ({
      ...sale,
      replacementPolicy: buildReplacementPresentation(sale)
    }));

    const responseData = {
      success: true,
      sales: enrichedSales,
      count: enrichedSales.length
    };

    if (redisClient) {
      await redisClient.set(cacheKey, JSON.stringify(responseData), {
        EX: 3600 // cache for 1 hour
      });
    }

    res.json(responseData);
  } catch (error) {
    next(error);
  }
};

const getSale = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }

    const sale = await Sale.findOne(saleReadFilter(req, { _id: id })).lean();
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const [enrichedSale] = await enrichSalesWithRecordedCashiers([sale], req.user.effectiveUserId);
    return res.json({ success: true, sale: { ...enrichedSale, replacementPolicy: buildReplacementPresentation(enrichedSale) } });
  } catch (error) {
    next(error);
  }
};

const emailSaleReceipt = async (req, res, next) => {
  try {
    const { id } = req.params;
    const sale = await Sale.findOne(saleReadFilter(req, { _id: id })).lean();
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const email = String(req.body?.email || sale.customerEmail || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'A valid email address is required.' });
    }

    const createdAt = sale?.createdAt ? new Date(sale.createdAt) : new Date();
    const transactionCode = `TXN-${createdAt.getFullYear()}-${String(sale?._id || '')
      .slice(-4)
      .toUpperCase() || '0000'}`;

    const receiptSale = {
      ...sale,
      customerEmail: email
    };

    try {
      await sendEmail({
        to: email,
        subject: `Receipt for ${transactionCode}`,
        html: buildReceiptEmailHtml(receiptSale),
        text: buildReceiptEmailText(receiptSale, transactionCode)
      });
    } catch (sendError) {
      return res.status(503).json({
        message: 'Failed to send receipt email. Please check SMTP settings or try again later.'
      });
    }

    if (email !== String(sale.customerEmail || '').trim().toLowerCase()) {
      await Sale.updateOne({ _id: sale._id }, { $set: { customerEmail: email } });
    }

    return res.json({
      success: true,
      message: 'Receipt emailed successfully.',
      email
    });
  } catch (error) {
    next(error);
  }
};

// ===== RETURN WORKFLOW HANDLERS =====

// Step 1: create a pending return request (no stock movement yet)
const requestSaleReturn = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }

    const {
      reason,
      replacementItems,
      customerRemarks,
      proofOfPurchaseVerified,
      verificationMethod
    } = req.body || {};
    const actorDisplayName = await getActorDisplayName(req);
    const sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId });
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    if (sale.status !== 'Completed' && sale.status !== 'Returned' && sale.status !== 'Partial Return') {
      return res.status(400).json({ message: 'Only completed sales can be requested for replacement' });
    }

    const normalizedReason = normalizeReplacementReason(reason, customerRemarks);
    if (!normalizedReason) {
      return res.status(400).json({ message: 'Replacement reason is required' });
    }
    if (normalizedReason === 'Other Authorized Reason' && !String(customerRemarks || '').trim()) {
      return res.status(400).json({ message: 'Detailed customer remarks are required for Other Authorized Reason' });
    }

    const normalizedVerificationMethod = normalizeVerificationMethod(verificationMethod);
    const proofVerified = Boolean(proofOfPurchaseVerified) || normalizedVerificationMethod === PROOF_OF_PURCHASE_METHODS.systemTransaction;
    if (!normalizedVerificationMethod || !proofVerified) {
      return res.status(400).json({ message: 'Proof of purchase must be verified through the original receipt or the system transaction record' });
    }

    const replacementLineItems = await buildReplacementLineItems(sale, replacementItems);
    const policySnapshot = buildReplacementPolicySnapshot({
      sale,
      requestDate: new Date(),
      reason: normalizedReason,
      customerRemarks,
      selectedItems: replacementLineItems
    });
    if (policySnapshot.requiresAdditionalTileJustification) {
      return res.status(400).json({ message: 'Late tile damage reports require additional customer justification remarks' });
    }

    sale.status = 'Pending';
    sale.returnReason = normalizedReason;
    sale.replacementCustomerRemarks = String(customerRemarks || '').trim();
    sale.returnRequestedBy = actorDisplayName;
    sale.replacementItems = replacementLineItems;
    sale.replacementWindowDays = policySnapshot.replacementWindowDays;
    sale.replacementStartDate = policySnapshot.replacementStartDate;
    sale.replacementDaysElapsed = policySnapshot.daysElapsed;
    sale.withinReplacementPeriod = policySnapshot.withinReplacementPeriod;
    sale.replacementEligibilityStatus = policySnapshot.outsideStandardReplacementPeriod
      ? 'Outside 7-Day Replacement Period'
      : policySnapshot.lateTileDamageReport
        ? 'Late Tile Damage Report'
        : 'Within 7-Day Replacement Period';
    sale.replacementRuleApplied = policySnapshot.applicableReplacementRule;
    sale.tileSameDayRuleApplicable = policySnapshot.tileSameDayRuleApplicable;
    sale.lateTileDamageReport = policySnapshot.lateTileDamageReport;
    sale.lateTileReportJustification = policySnapshot.lateTileDamageReport ? String(customerRemarks || '').trim() : '';
    sale.overrideRequired = policySnapshot.outsideStandardReplacementPeriod || policySnapshot.lateTileDamageReport;
    sale.proofOfPurchaseVerified = proofVerified;
    sale.proofOfPurchaseVerificationMethod = normalizedVerificationMethod;
    sale.proofOfPurchaseStatus = proofVerified ? 'Verified' : 'Proof of Purchase Not Verified';
    sale.proofOfPurchaseVerifiedBy = actorDisplayName;
    sale.proofOfPurchaseVerifiedAt = new Date();
    sale.assessmentStatus = 'Pending';
    sale.assessmentCondition = '';
    sale.assessmentFindings = '';
    sale.assessedBy = '';
    sale.assessedAt = null;
    sale.returnedItemDisposition = 'For Inspection';
    sale.rejectedBy = '';
    sale.rejectedAt = null;
    sale.rejectionReason = '';
    sale.overrideReason = '';
    sale.overrideBy = '';
    sale.overrideAt = null;
    sale.returnedAt = new Date();
    appendReplacementAuditEntry(sale, 'Replacement Request Created', actorDisplayName, sale.returnReason);
    appendReplacementAuditEntry(sale, 'Proof of Purchase Verified', actorDisplayName, normalizedVerificationMethod);
    await sale.save();

    await safeAuditLog({
      req,
      entity: 'Sale',
      action: 'ReturnRequested',
      details: {
        saleId: sale._id.toString(),
        reason: sale.returnReason,
        itemCount: sale.replacementItems.length,
        daysElapsed: sale.replacementDaysElapsed,
        deliveryDate: sale.deliveryDate,
        proofMethod: sale.proofOfPurchaseVerificationMethod,
        eligibilityStatus: sale.replacementEligibilityStatus
      }
    });

    // Invalidate sales cache for this user
    try {
      const { getRedisClient } = require('../utils/redisClient');
      const redisClient = getRedisClient();
      if (redisClient) {
        const pattern = `salesList:${req.user.effectiveUserId}:*`;
        const keys = await redisClient.keys(pattern);
        if (keys.length > 0) {
          await redisClient.del(...keys);
        }
      }
    } catch (cacheError) {
      console.error('Cache invalidation error:', cacheError);
      // Don't fail the request if cache invalidation fails
    }

    return res.json({
      success: true,
      message: 'Replacement request created and marked as Pending',
      sale
    });
  } catch (error) {
    next(error);
  }
};

const assessSaleReturn = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    const sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId });
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }
    if (sale.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending replacement requests can be assessed' });
    }

    const actorDisplayName = await getActorDisplayName(req);
    const assessmentCondition = normalizeItemCondition(req.body?.assessmentCondition);
    const assessmentFindings = String(req.body?.assessmentFindings || '').trim();
    if (!assessmentCondition) {
      return res.status(400).json({ message: 'Item condition is required' });
    }
    if (!assessmentFindings) {
      return res.status(400).json({ message: 'Assessment findings are required' });
    }

    sale.assessmentStatus = 'Completed';
    sale.assessmentCondition = assessmentCondition;
    sale.assessmentFindings = assessmentFindings;
    sale.assessedBy = actorDisplayName;
    sale.assessedAt = new Date();
    appendReplacementAuditEntry(sale, 'Assessment Completed', actorDisplayName, `${assessmentCondition}: ${assessmentFindings}`);
    await sale.save();

    await safeAuditLog({
      req,
      entity: 'Sale',
      action: 'ReturnAssessed',
      details: { saleId: sale._id.toString(), assessmentCondition, assessmentFindings }
    });

    return res.json({ success: true, message: 'Replacement assessment recorded', sale });
  } catch (error) {
    return next(error);
  }
};

// Step 2: approve a pending replacement after validation
const approveSaleReturn = async (req, res, next) => {
  let session;
  let actorDisplayName = 'N/A';
  const { id } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }

    session = await mongoose.startSession();
    actorDisplayName = await getActorDisplayName(req);
    let sale;
    await session.withTransaction(async () => {
      sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId }).session(session);
      if (!sale) {
        throw new SaleError('Sale not found', 404);
      }
      if (sale.status !== 'Pending') {
        throw new SaleError('Only pending replacement requests can be approved', 400);
      }
      if (!sale.proofOfPurchaseVerified) {
        throw new SaleError('Proof of purchase must be verified before approval', 400);
      }
      if (sale.assessmentStatus !== 'Completed' || !String(sale.assessmentFindings || '').trim()) {
        throw new SaleError('Assessment must be completed before approval', 400);
      }
      if (sale.withinReplacementPeriod === false) {
        if (!isPrivilegedReplacementActor(req)) {
          throw new SaleError('This request is outside the standard 7-day replacement period and requires admin approval', 403);
        }
        const overrideReason = String(req.body?.overrideReason || '').trim();
        if (!overrideReason) {
          throw new SaleError('Override reason is required for requests outside the 7-day period', 400);
        }
        sale.overrideRequired = true;
        sale.overrideReason = overrideReason;
        sale.overrideBy = actorDisplayName;
        sale.overrideAt = new Date();
        appendReplacementAuditEntry(sale, 'Replacement Window Override', actorDisplayName, overrideReason);
      }
      if (sale.lateTileDamageReport && !isPrivilegedReplacementActor(req)) {
        throw new SaleError('Late tile damage reports require admin or owner approval', 403);
      }

      sale.status = 'Approved';
      sale.returnApprovedBy = actorDisplayName;
      appendReplacementAuditEntry(sale, 'Replacement Approved', actorDisplayName, sale.returnReason);
      await sale.save({ session });
      await logAudit({
        req,
        session,
        entity: 'Sale',
        action: 'ReturnApproved',
        details: {
          saleId: sale._id.toString(),
          reason: sale.returnReason,
          withinReplacementPeriod: sale.withinReplacementPeriod,
          lateTileDamageReport: sale.lateTileDamageReport,
          overrideReason: sale.overrideReason
        }
      });
    });

    await invalidateSalesCache(req.user.effectiveUserId);

    return res.json({
      success: true,
      message: 'Replacement approved successfully',
      sale
    });
  } catch (error) {
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message });
    }
    const isTxnError = /Transaction numbers are only allowed|replica set/i.test(error.message || '');
    if (isTxnError) {
      return res.status(503).json({
        message: 'Replacement approval is temporarily unavailable because safe transaction processing is not ready. No replacement status was changed. Try again later.'
      });
    }
    next(error);
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

const rejectSaleReturn = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    const sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    if (!['Pending', 'Approved'].includes(sale.status)) {
      return res.status(400).json({ message: 'Only pending or approved replacement requests can be rejected' });
    }

    const rejectionReason = String(req.body?.rejectionReason || '').trim();
    if (!rejectionReason) {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const actorDisplayName = await getActorDisplayName(req);
    sale.status = 'Rejected';
    sale.rejectionReason = rejectionReason;
    sale.rejectedBy = actorDisplayName;
    sale.rejectedAt = new Date();
    appendReplacementAuditEntry(sale, 'Replacement Rejected', actorDisplayName, rejectionReason);
    await sale.save();

    await safeAuditLog({
      req,
      entity: 'Sale',
      action: 'ReturnRejected',
      details: { saleId: sale._id.toString(), rejectionReason }
    });
    await invalidateSalesCache(req.user.effectiveUserId);
    return res.json({ success: true, message: 'Replacement request rejected', sale });
  } catch (error) {
    next(error);
  }
};

const cancelSaleReturn = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    const sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    if (!['Pending', 'Approved'].includes(sale.status)) {
      return res.status(400).json({ message: 'Only pending or approved replacement requests can be cancelled' });
    }

    const cancellationReason = String(req.body?.cancellationReason || '').trim();
    if (!cancellationReason) {
      return res.status(400).json({ message: 'Cancellation reason is required' });
    }

    const actorDisplayName = await getActorDisplayName(req);
    sale.status = 'Cancelled';
    sale.cancellationReason = cancellationReason;
    appendReplacementAuditEntry(sale, 'Replacement Cancelled', actorDisplayName, cancellationReason);
    await sale.save();

    await safeAuditLog({
      req,
      entity: 'Sale',
      action: 'ReturnCancelled',
      details: { saleId: sale._id.toString(), cancellationReason }
    });
    await invalidateSalesCache(req.user.effectiveUserId);
    return res.json({ success: true, message: 'Replacement request cancelled', sale });
  } catch (error) {
    next(error);
  }
};

const processSaleReturn = async (req, res, next) => {
  let session;
  let actorDisplayName = 'N/A';
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }

    const { reason, issuedReplacementItems } = req.body || {};
    actorDisplayName = await getActorDisplayName(req);

    session = await mongoose.startSession();
    let sale;
    await session.withTransaction(async () => {
      sale = await Sale.findOne({ _id: id, userId: req.user.effectiveUserId }).session(session);
      if (!sale) {
        throw new SaleError('Sale not found', 404);
      }
      if (sale.status === 'Completed' || sale.status === 'Returned') {
        throw new SaleError('This replacement request has already been completed', 400);
      }
      if (sale.status === 'Rejected' || sale.status === 'Cancelled') {
        throw new SaleError(`A ${sale.status.toLowerCase()} replacement request cannot be completed`, 400);
      }
      if (sale.status !== 'Approved') {
        throw new SaleError('Only approved replacement requests can be completed', 400);
      }

      sale.returnedItemDisposition = String(req.body?.returnedItemDisposition || sale.returnedItemDisposition || 'For Inspection').trim();
      await applyIssuedReplacementStock({
        sale,
        issuedItems: issuedReplacementItems,
        userId: req.user.effectiveUserId,
        actorEmail: req.user.email,
        session
      });
      await applyReturnStock({
        sale,
        userId: req.user.effectiveUserId,
        actorEmail: req.user.email,
        session
      });

      sale.status = 'Completed';
      // Preserve an existing reason from the request/approval flow, or use the
      // latest reason provided in this completion call.
      sale.returnReason = (reason?.trim() || sale.returnReason || '');
      sale.returnedAt = sale.returnedAt || new Date();
      sale.returnProcessedBy = actorDisplayName;
      appendReplacementAuditEntry(sale, 'Replacement Completed', actorDisplayName, sale.returnedItemDisposition);
      await sale.save({ session });
      await logAudit({
        req,
        session,
        entity: 'Sale',
        action: 'Return',
        details: { sale }
      });
    });
    logSuspicious(req, 'sensitive_action', 'sale_return', {
      entityId: sale?._id?.toString?.() || null,
      total: sale?.total || 0
    });

    // Invalidate sales cache for this user
    try {
      const { getRedisClient } = require('../utils/redisClient');
      const redisClient = getRedisClient();
      if (redisClient) {
        const pattern = `salesList:${req.user.effectiveUserId}:*`;
        const keys = await redisClient.keys(pattern);
        if (keys.length > 0) {
          await redisClient.del(...keys);
        }
      }
    } catch (cacheError) {
      console.error('Cache invalidation error:', cacheError);
      // Don't fail the request if cache invalidation fails
    }

    return res.json({
      success: true,
      message: 'Replacement completed successfully',
      sale
    });
  } catch (error) {
    if (error instanceof SaleError) {
      return res.status(error.status).json({ message: error.message });
    }
    const isTxnError = /Transaction numbers are only allowed|replica set/i.test(error.message || '');
    if (isTxnError) {
      return res.status(503).json({
        message: 'Replacement completion is temporarily unavailable because safe transaction processing is not ready. Inventory and replacement status were not changed. Try again later.'
      });
    }
    next(error);
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

// The sale, stock movements, cash updates and audits share one transaction.
const recordSale = async (req) => {
  let session;
  try {
    session = await mongoose.startSession();
    let sale;
    await session.withTransaction(async () => {
      sale = await processSale(req, session);
      await logAudit({ req, session, entity: 'Sale', action: 'Create', details: { sale } });
      await publishDiscountAuditEvents(req, sale, session);
    });
    transactionsUnavailable = false;
    return sale;
  } catch (error) {
    if (isTransactionUnsupported(error)) transactionsUnavailable = true;
    throw error;
  } finally {
    if (session) await session.endSession();
  }
};

const completeSale = async (req, res, next) => {
  let sale;
  let transactionCommitted = false;
  const clientRequestId = String(req.body?.clientRequestId || '').trim();
  try {
    if (clientRequestId) {
      const existingSale = await Sale.findOne({
        userId: req.user.effectiveUserId,
        clientRequestId,
        ...(canViewAllTenantSales(req) ? {} : { processedByUserId: req.user.id || req.user._id })
      });
      if (existingSale) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: 'This sale was already completed',
          sale: existingSale
        });
      }
    }

    sale = await recordSale(req);
    transactionCommitted = true;
    await invalidateSalesCache(req.user.effectiveUserId);
    logSuspicious(req, 'sensitive_action', 'sale_create', {
      entityId: sale?._id?.toString?.() || null,
      total: sale?.total || 0
    });
    await publishSaleNotifications(req, sale);

    return res.status(201).json({
      success: true,
      message: 'Sale completed successfully',
      sale
    });
  } catch (error) {
    if (error instanceof SaleError) {
      return res.status(error.status).json({
        message: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.details || {})
      });
    }
    if (clientRequestId && (transactionCommitted || error?.code === 11000)) {
      try {
        const existingSale = await Sale.findOne({
          userId: req.user.effectiveUserId,
          clientRequestId,
          ...(canViewAllTenantSales(req) ? {} : { processedByUserId: req.user.id || req.user._id })
        });
        if (existingSale) {
          return res.status(200).json({
            success: true,
            duplicate: true,
            recovered: transactionCommitted,
            message: 'This sale was already completed',
            sale: existingSale
          });
        }
      } catch (recoveryError) {
        console.error('Unable to reconcile a sale completion result:', recoveryError);
      }
      if (error?.code === 11000) {
        return res.status(409).json({
          message: 'This sale request id has already been used by another transaction. Start a new checkout request.'
        });
      }
    }
    if (isTransactionUnsupported(error)) {
      // Refuse the write until database transactions are available.
      return res.status(503).json({
        code: 'SALE_TRANSACTIONS_UNAVAILABLE',
        message: 'The server database cannot safely record sales right now. No sale was recorded. Your local copy is preserved; retry sync once the database is available.'
      });
    }
    console.error('Sale completion failed:', error);
    return res.status(500).json({
      message: 'The sale result could not be confirmed. Keep this order and try again; the same request will not create a duplicate sale.'
    });
  }
};

// ===== EXPORTS =====
module.exports = {
  getOfflineCatalog: async (req, res, next) => {
    try {
      const products = await Product.find({ userId: req.user.effectiveUserId, archived: false })
        .select('_id name sku category price stock productImages').lean();
      res.set('Cache-Control', 'no-store');
      res.json(require('../utils/offlinePos').issueCatalog(products, req.user));
    } catch (error) { next(error); }
  },
  getAllSales,
  getInventoryReplacementHistory,
  getSale,
  emailSaleReceipt,
  requestSaleReturn,
  assessSaleReturn,
  approveSaleReturn,
  rejectSaleReturn,
  cancelSaleReturn,
  processSaleReturn,
  completeSale,
  _test: {
    getActorDisplayName,
    buildSale,
    saleReadFilter,
    canViewAllTenantSales,
    SaleError,
    collectStockConflicts,
    isTransactionUnsupported,
    processSale,
    recordSale,
    releaseReservedStock,
    resetTransactionSupport: () => { transactionsUnavailable = false; },
    isTransactionFallbackActive: () => transactionsUnavailable
  }
};


