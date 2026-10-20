const Product = require('../models/Product');
const Sale = require('../models/Sale');
const Replacement = require('../models/Replacement');
const { attributeSuppliers, saleDates } = require('../utils/replacementSuppliers');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const User = require('../models/User');

const { effectiveReorderLevel } = require('../utils/productStockStatus');
const OVERSTOCK_THRESHOLD = 1000;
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

const resolveMovementReference = (movement) => {
  const existingReference = String(movement?.reference || '').trim();
  if (existingReference) return existingReference;

  const prefix = MOVEMENT_REFERENCE_PREFIX[movement?.type] || 'MOV';
  const suffixSource = String(movement?._id || movement?.id || movement?.product?._id || movement?.product || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  const suffix = suffixSource ? suffixSource.slice(-6) : '000000';
  return `${prefix}-${formatReferenceDate(movement?.date)}-${suffix}`;
};

const normalizeDateFilter = (rawFilter) => {
  if (!rawFilter) return 'Last 30 Days';
  const value = String(rawFilter).trim();
  return value || 'Last 30 Days';
};

const { resolveDateRange, getBusinessDateKey } = require('../utils/businessTime');
const parseDateRange = ({ dateFilter, start, end }) => {
  const now = new Date();
  if (start || end) {
    if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) return null;
    if ([start, end].some((value) => !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return null;
    return resolveDateRange({ startDate: start, endDate: end, now });
  }
  const filter = normalizeDateFilter(dateFilter).toLowerCase();
  if (filter === 'all time') return resolveDateRange({ preset: 'all', now });
  const endKey = getBusinessDateKey(now);
  const days = filter.includes('last 7') ? 7 : filter.includes('last 90') ? 90 : 30;
  const first = new Date(`${endKey}T12:00:00Z`);
  first.setUTCDate(first.getUTCDate() - days + 1);
  return resolveDateRange({ startDate: filter === 'this year' ? `${endKey.slice(0, 4)}-01-01` : first.toISOString().slice(0, 10), endDate: endKey, now });
};

const buildStockDistribution = (products) => {
  const counts = {
    inStock: 0,
    lowStock: 0,
    outOfStock: 0,
    overstocked: 0
  };

  products.forEach((product) => {
    const stock = Number(product.stock || 0);
    const reorderLevel = effectiveReorderLevel(product.reorderLevel);
    if (stock === 0) {
      counts.outOfStock += 1;
    } else if (stock <= reorderLevel) {
      counts.lowStock += 1;
    } else if (stock >= OVERSTOCK_THRESHOLD) {
      counts.overstocked += 1;
    } else {
      counts.inStock += 1;
    }
  });

  const total = products.length || 1;
  const toPercent = (value) => Math.round((value / total) * 100);

  return [
    { status: 'In Stock', count: counts.inStock, percentage: toPercent(counts.inStock), color: '#1e3a8a' },
    { status: 'Low Stock', count: counts.lowStock, percentage: toPercent(counts.lowStock), color: '#f59e0b' },
    { status: 'Out of Stock', count: counts.outOfStock, percentage: toPercent(counts.outOfStock), color: '#ef4444' },
    { status: 'Overstocked', count: counts.overstocked, percentage: toPercent(counts.overstocked), color: '#10b981' }
  ];
};

const buildCategoryValueData = (products) => {
  const totals = new Map();
  let grandTotal = 0;

  products.forEach((product) => {
    const category = product.category || 'Other';
    const value = (Number(product.cost || 0) * Number(product.stock || 0));
    grandTotal += value;
    totals.set(category, (totals.get(category) || 0) + value);
  });

  const entries = Array.from(totals.entries()).map(([category, value]) => ({
    category,
    value,
    percentage: grandTotal ? Math.round((value / grandTotal) * 100) : 0
  }));

  entries.sort((a, b) => b.value - a.value);
  return entries;
};

const buildInsights = ({ lowStockItems, overstockedCount, adjustmentCount, topCategory }) => {
  const insights = [];
  let insightId = 1;

  if (lowStockItems.length > 0) {
    const target = lowStockItems[0];
    insights.push({
      id: insightId++,
      type: 'warning',
      icon: 'AlertTriangle',
      title: `Low stock risk detected for ${target.name}`,
      description: `${target.name} is below the reorder level with only ${target.currentQty} units remaining.`,
      affectedItems: [{ name: target.name, code: target.sku }],
      actions: [
        { label: 'View Product', primary: true },
        { label: 'Create PO', primary: false }
      ]
    });
  }

  if (overstockedCount > 0) {
    insights.push({
      id: insightId++,
      type: 'info',
      icon: 'Package',
      title: 'Overstocked items detected',
      description: `${overstockedCount} item(s) are above the overstock threshold.`,
      affectedItems: [],
      actions: [
        { label: 'View Products', primary: true },
        { label: 'Create Promotion', primary: false }
      ]
    });
  }

  if (adjustmentCount >= 3) {
    insights.push({
      id: insightId++,
      type: 'danger',
      icon: 'AlertCircle',
      title: 'Unusual stock adjustment activity',
      description: `${adjustmentCount} stock adjustments were recorded in the selected period.`,
      affectedItems: [],
      actions: [
        { label: 'View History', primary: true },
        { label: 'Schedule Audit', primary: false }
      ]
    });
  }

  if (topCategory) {
    insights.push({
      id: insightId++,
      type: 'info',
      icon: 'TrendingUp',
      title: `Top inventory value category: ${topCategory.category}`,
      description: `${topCategory.category} represents ${topCategory.percentage}% of your inventory value.`,
      affectedItems: [],
      actions: [
        { label: 'View Trend', primary: true },
        { label: 'Adjust Level', primary: false }
      ]
    });
  }

  return insights;
};

const getReport = async (req, res, next) => {
  try {
    const { getRedisClient } = require('../utils/redisClient');
    const redisClient = getRedisClient();
    const userId = req.user?.effectiveUserId || req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }

    const { dateFilter, start, end, poSearch = '', poSupplier = '', poReceiving = '', poPayment = '' } = req.query;
    const range = parseDateRange({ dateFilter, start, end });
    if (!range) return res.status(400).json({ message: 'Choose a valid start and end date in chronological order.' });
    range.end = new Date(range.end.getTime() - 1);
    const cacheKey = `inventoryInsights:v12:${userId}:${dateFilter || ''}:${start || ''}:${end || ''}:${JSON.stringify([poSearch, poSupplier, poReceiving, poPayment])}`;

    // Try cache first
    if (redisClient) {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return res.json(JSON.parse(cached));
      }
    }

    const products = await Product.find({ userId, archived: false }).lean();

    const totalInventoryValue = products.reduce(
      (sum, product) => sum + (Number(product.cost || 0) * Number(product.stock || 0)),
      0
    );

    const totalSkus = products.length;
    const categoriesCount = new Set(products.map((p) => p.category).filter(Boolean)).size;
    const openPurchaseOrders = await PurchaseOrder.find({
      userId,
      archived: { $ne: true },
      status: { $in: ['Pending', 'Partial'] }
    }).select('poNumber status itemDetails').lean();
    const openPONumbers = openPurchaseOrders.map((order) => order.poNumber).filter(Boolean);
    const openReceipts = openPONumbers.length
      ? await Receiving.find({ userId, poNumber: { $in: openPONumbers } }).select('poNumber receivedItems').lean()
      : [];
    const receivedByOrderProduct = openReceipts.reduce((totals, receipt) => {
      (receipt.receivedItems || []).forEach((item) => {
        const key = `${receipt.poNumber}:${String(item.productId || '').trim()}`;
        if (!key.endsWith(':')) totals.set(key, (totals.get(key) || 0) + Math.max(0, Number(item.receivedQty || 0)));
      });
      return totals;
    }, new Map());
    const pendingPurchaseOrderQuantities = openPurchaseOrders.reduce((totals, order) => {
      (order.itemDetails || []).forEach((item) => {
        const key = String(item.productId || '').trim();
        if (!key) return;
        const orderedQuantity = Math.max(0, Number(item.quantity || 0));
        const receivedQuantity = receivedByOrderProduct.get(`${order.poNumber}:${key}`) || 0;
        const remainingQuantity = Math.max(0, orderedQuantity - receivedQuantity);
        if (remainingQuantity <= 0) return;
        totals.set(key, {
          quantity: (totals.get(key)?.quantity || 0) + remainingQuantity,
          orders: (totals.get(key)?.orders || 0) + 1
        });
      });
      return totals;
    }, new Map());
    const insightItems = products.map((product) => {
      const pendingPO = pendingPurchaseOrderQuantities.get(String(product._id)) || pendingPurchaseOrderQuantities.get(String(product.productId || '')) || { quantity: 0, orders: 0 };
      return {
        productId: String(product._id),
        catalogProductId: product.productId || String(product._id),
        sku: product.sku,
        name: product.name,
        category: product.category,
        currentQty: Number(product.stock || 0),
        reorderLevel: effectiveReorderLevel(product.reorderLevel),
        maxStock: Number(product.reorderQuantity ?? 0),
        shortage: Number(product.stock || 0) - effectiveReorderLevel(product.reorderLevel),
        supplier: product.supplierName || product.suppliers?.[0]?.name || 'Unknown',
        pendingPurchaseOrderQty: pendingPO.quantity,
        pendingPurchaseOrderCount: pendingPO.orders,
        unit: product.unit || 'unit',
        cost: Number(product.cost || 0),
        price: Number(product.price || 0),
        status: product.status || 'In Stock'
      };
    });
    const lowStockItems = products
      .filter((product) => Number(product.stock || 0) > 0 && Number(product.stock || 0) <= effectiveReorderLevel(product.reorderLevel))
      .map((product) => ({
        sku: product.sku,
        name: product.name,
        category: product.category,
        currentQty: product.stock || 0,
        reorderLevel: effectiveReorderLevel(product.reorderLevel),
        shortage: (product.stock || 0) - effectiveReorderLevel(product.reorderLevel),
        supplier: product.supplier || 'Unknown'
      }));

    const stockDistribution = buildStockDistribution(products);
    const categoryValueData = buildCategoryValueData(products);

    const movements = await StockMovement.find({
      userId,
      date: { $gte: range.start, $lte: range.end }
    })
      .sort({ date: -1 })
      .populate('product', 'name sku category supplierName suppliers')
      .lean();

    const historyThroughEnd = await StockMovement.find({ userId, date: { $gte: new Date(0), $lte: range.end } })
      .sort({ date: -1 }).select('product date').lean();
    const latestMovementByProduct = {};
    historyThroughEnd.forEach((movement) => {
      const key = String(movement.product?._id || movement.product || '');
      if (key && !latestMovementByProduct[key]) latestMovementByProduct[key] = movement.date;
    });
    insightItems.forEach((item) => {
      item.lastMovementDate = latestMovementByProduct[item.productId] || null;
      item.daysSinceLastMovement = item.lastMovementDate ? Math.max(0, Math.round((Date.parse(range.endKey) - Date.parse(getBusinessDateKey(item.lastMovementDate))) / 86400000)) : null;
    });
    const sourceOrders = await PurchaseOrder.find({ userId, poNumber: { $in: [...new Set(movements.filter((m) => m.reason === 'Purchase Order Receiving').map((m) => m.reference))] } }).select('_id poNumber').lean();
    const replacementRefs = new Set(movements.filter((m) => /^REP-/.test(m.reference || '')).map((m) => m.reference));
    const linkedReplacements = replacementRefs.size ? await Replacement.find({ userId, createdAt: { $lte: range.end } }).select('_id createdAt').lean() : [];
    const replacementLinks = new Map();
    linkedReplacements.forEach((record) => {
      const code = `REP-${new Date(record.createdAt).getFullYear()}-${String(record._id).slice(-4).toUpperCase()}`;
      if (replacementRefs.has(code)) replacementLinks.set(code, replacementLinks.has(code) ? null : String(record._id));
    });
    const performerEmails = [...new Set(movements.filter((movement) => !String(movement.performedByName || '').trim()).map((movement) => String(movement.performedBy || '').trim().toLowerCase()).filter((email) => email.includes('@')))];
    const performers = performerEmails.length ? await User.find({
      $and: [
        { $or: [{ _id: userId }, { ownerId: userId }] },
        { $or: [{ ownerEmailAddress: { $in: performerEmails } }, { businessEmail: { $in: performerEmails } }] }
      ]
    }).select('fullName ownerEmailAddress businessEmail').lean() : [];
    const performerNames = new Map();
    performers.forEach((performer) => {
      const name = String(performer.fullName || '').trim();
      if (name) [performer.ownerEmailAddress, performer.businessEmail].filter(Boolean).forEach((email) => performerNames.set(String(email).trim().toLowerCase(), name));
    });
    const movementHistory = movements.map((movement) => {
      const quantity = Math.abs(Number(movement.quantity || 0));
      const direction = movement.type === 'Stock In' ? 1 : movement.type === 'Stock Out' ? -1 : movement.direction === 'increase' ? 1 : movement.direction === 'decrease' ? -1 : null;
      const legacyReplacement = /replacement/i.test(movement.reason || '') && /^[a-f0-9]{24}$/i.test(movement.reference || '');
      const balance = !legacyReplacement && movement.currentStock != null && Number.isFinite(Number(movement.currentStock)) ? Number(movement.currentStock) : null;
      const previous = balance !== null && direction !== null ? balance - direction * quantity : null;
      const source = movement.reason === 'Purchase Order Receiving' ? 'Receiving / Purchase Order' : movement.reason === 'Sale' ? 'POS Sale' : /replacement/i.test(movement.reason || '') ? 'Item Replacement' : movement.type === 'Adjustment' ? 'Stock Adjustment' : 'Inventory Activity';
      const replacementId = replacementLinks.get(movement.reference);
      const po = sourceOrders.find((order) => order.poNumber === movement.reference);
      const saleReference = /^[a-f0-9]{24}$/i.test(movement.reference || '') && ['POS Sale', 'Item Replacement'].includes(source);
      return {
        id: movement._id, date: movement.date, dateKey: getBusinessDateKey(movement.date),
        productId: String(movement.product?._id || ''), product: movement.product?.name || 'Unknown Product',
        code: movement.product?.sku || '', category: movement.product?.category || 'Uncategorized',
        supplier: movement.product?.supplierName || movement.product?.suppliers?.[0]?.name || movement.supplier || 'Unknown',
        type: movement.type, quantity: direction === null ? String(quantity) : `${direction > 0 ? '+' : '-'}${quantity}`,
        previousStock: previous !== null && previous >= 0 ? previous : null, resultingStock: balance,
        source, reason: movement.reason || 'Not recorded', notes: movement.notes || '',
        reference: resolveMovementReference(movement),
        sourceUrl: replacementId ? `/sales/returns-refunds?replacement=${replacementId}` : po ? `/inventory/supply-procurement?purchaseOrder=${po._id}` : saleReference ? `/sales/transactions?transaction=${movement.reference}` : null,
        performedBy: String(movement.performedByName || '').trim() || performerNames.get(String(movement.performedBy || '').trim().toLowerCase()) || (String(movement.performedBy || '').includes('@') ? 'Name unavailable' : movement.performedBy) || 'Not recorded', performedByEmail: movement.performedBy || ''
      };
    });

    const adjustmentCount = movements.filter((movement) => movement.type === 'Adjustment').length;
    const overstockedCount = stockDistribution.find((item) => item.status === 'Overstocked')?.count || 0;
    const topCategory = categoryValueData.length ? categoryValueData[0] : null;

    const insights = buildInsights({
      lowStockItems,
      overstockedCount,
      adjustmentCount,
      topCategory
    });

    const suppliers = await Supplier.find({ userId }).lean();
    const supplierData = suppliers.map((supplier) => ({
      name: supplier.company,
      products: 0,
      categories: supplier.categories?.length || 0,
      onTimeRate: 0,
      avgLeadTime: 'N/A'
    }));


    const [replacementSales, replacementRequests] = await Promise.all([
      Sale.find({
        userId,
        createdAt: { $gte: range.start, $lte: range.end },
        status: { $in: ['Pending', 'Approved', 'Completed', 'Returned', 'Partial Return', 'Rejected', 'Cancelled'] },
        'replacementItems.0': { $exists: true }
      }).select('status replacementItems returnReason lateTileDamageReport withinReplacementPeriod').lean(),
      Replacement.find({
        userId,
        createdAt: { $gte: range.start, $lte: range.end }
      }).select('sale status items policy createdAt').lean()
    ]);
    const newSaleIds = new Set(replacementRequests.map((request) => String(request.sale)));
    const replacementRecords = [
      ...replacementRequests,
      ...replacementSales.filter((sale) => !newSaleIds.has(String(sale._id)))
    ];

    // Stock Status Aggregations
    const categoryStatsMap = new Map();
    let itemReplacedCount = replacementRecords.length;
    const replacementStats = {
      totalRequests: replacementRecords.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      completed: 0,
      outsidePeriod: 0,
      lateTileDamageReports: 0
    };

    products.forEach(product => {
      const category = product.category || 'Uncategorized';
      if (!categoryStatsMap.has(category)) {
        categoryStatsMap.set(category, { category, products: 0, sufficient: 0, low: 0, out: 0, replaced: 0 });
      }
      const stats = categoryStatsMap.get(category);
      stats.products += 1;

      const stock = Number(product.stock || 0);
      const reorderLevel = effectiveReorderLevel(product.reorderLevel);

      if (stock === 0) {
        stats.out += 1;
      } else if (stock <= reorderLevel) {
        stats.low += 1;
      } else {
        stats.sufficient += 1;
      }

    });

    const replacedProductIds = new Set();
    const replacementProductLookup = new Map();
    products.forEach((product) => {
      replacementProductLookup.set(`id:${product._id}`, product);
      if (product.productId) replacementProductLookup.set(`id:${product.productId}`, product);
      if (product.sku) replacementProductLookup.set(`sku:${product.sku}`, product);
    });
    replacementRecords.forEach((record) => {
      const normalizedStatus = String(record.status || '').trim().toLowerCase();
      if (normalizedStatus === 'pending') replacementStats.pending += 1;
      else if (normalizedStatus === 'approved') replacementStats.approved += 1;
      else if (normalizedStatus === 'rejected') replacementStats.rejected += 1;
      else if (normalizedStatus === 'completed' || normalizedStatus === 'returned' || normalizedStatus === 'partial return') replacementStats.completed += 1;
      const policy = record.policy || record;
      if (policy.withinReplacementPeriod === false) replacementStats.outsidePeriod += 1;
      if (policy.lateTileDamageReport) replacementStats.lateTileDamageReports += 1;

      (record.items || record.replacementItems || []).forEach((item) => {
        const matched = replacementProductLookup.get(`id:${item.product}`)
          || replacementProductLookup.get(`id:${item.productId}`)
          || replacementProductLookup.get(`sku:${item.sku}`);
        if (matched) replacedProductIds.add(String(matched._id));
      });
    });

    insightItems.forEach((item) => {
      item.hasReplacementActivity = replacedProductIds.has(item.productId);
      if (item.hasReplacementActivity) categoryStatsMap.get(item.category || 'Uncategorized').replaced += 1;
    });
    itemReplacedCount = replacedProductIds.size;

    const stockStatusByCategory = Array.from(categoryStatsMap.values()).sort((a, b) => a.category.localeCompare(b.category));

    
    // Procurement Aggregations
    const periodOrders = await PurchaseOrder.find({
      userId,
      createdAt: { $gte: range.start, $lte: range.end }
    }).lean();

    const supplierOptions = [...new Set(periodOrders.map((po) => po.supplier).filter(Boolean))].sort();
    const purchaseOrders = periodOrders.filter((po) => (!poSupplier || po.supplier === poSupplier)
      && (!poReceiving || po.status === poReceiving)
      && (!poPayment || (po.paymentStatus || 'Unpaid') === poPayment)
      && (!poSearch || [po.poNumber, po.supplier, ...(po.itemDetails || []).map((item) => `${item.productName} ${item.sku || ''}`)].some((value) => String(value || '').toLowerCase().includes(String(poSearch).toLowerCase()))));
    const poReceipts = await Receiving.find({ userId, poNumber: { $in: purchaseOrders.map((po) => po.poNumber).filter(Boolean) } }).select('poNumber receivedItems receivedDate').lean();
    const receiptsByPO = new Map();
    poReceipts.forEach((receipt) => {
      const totals = receiptsByPO.get(receipt.poNumber) || new Map();
      (receipt.receivedItems || []).forEach((item) => totals.set(String(item.productId), (totals.get(String(item.productId)) || 0) + Number(item.receivedQty || 0)));
      receiptsByPO.set(receipt.poNumber, totals);
    });
    const todayKey = getBusinessDateKey(new Date());
    const orderReports = purchaseOrders.map((po) => {
      const receipts = receiptsByPO.get(po.poNumber);
      const items = (po.itemDetails || []).map((item) => {
        const ordered = Math.max(0, Number(item.quantity || 0));
        const received = Math.min(ordered, receipts?.get(String(item.productId)) || (po.status === 'Received' ? ordered : 0));
        return { product: item.productName, ordered, received, remaining: Math.max(0, ordered - received) };
      });
      const orderedQty = items.reduce((sum, item) => sum + item.ordered, 0);
      const receivedQty = items.reduce((sum, item) => sum + item.received, 0);
      const daysUntil = po.expectedDelivery ? Math.round((Date.parse(getBusinessDateKey(po.expectedDelivery)) - Date.parse(todayKey)) / 86400000) : null;
      const outstanding = ['Pending', 'Partial'].includes(po.status);
      return { id: String(po._id || ''), poNumber: po.poNumber, supplier: po.supplier, orderDate: po.createdAt, expectedDate: po.expectedDelivery || null,
        total: Number(po.total || 0), receivingStatus: po.status === 'Partial' ? 'Partially Received' : po.status, paymentStatus: po.paymentStatus || 'Unpaid',
        orderedQty, receivedQty, remainingQty: orderedQty ? orderedQty - receivedQty : null, remainingItems: items.filter((item) => item.remaining > 0),
        progress: orderedQty ? Math.round(receivedQty / orderedQty * 100) : null, outstanding, delayed: outstanding && daysUntil !== null && daysUntil < 0, daysUntil };
    });

    let procurementSpend = 0;
    let purchaseOrdersCount = purchaseOrders.length;
    let delayedOrdersCount = 0;
    let totalLeadTimeDays = 0;
    let receivedLeadTimeCount = 0;

    const spendByDate = new Map();
    const supplierStats = new Map();
    
    purchaseOrders.forEach(po => {
      // Basic metrics
      if (po.status !== 'Cancelled') {
        procurementSpend += po.total || 0;
      }
      
      const isDelayed = (po.status === 'Pending' || po.status === 'Partial') && po.expectedDelivery && getBusinessDateKey(po.expectedDelivery) < todayKey;
      if (isDelayed) delayedOrdersCount += 1;

      let leadTime = null;
      if (po.status === 'Received' && po.actualReceivedDate) {
        leadTime = Math.max(0, (new Date(po.actualReceivedDate) - new Date(po.createdAt)) / 86400000);
        totalLeadTimeDays += leadTime;
        receivedLeadTimeCount += 1;
      }

      // Spending Over Time
      if (po.status !== 'Cancelled') {
        const dateKey = getBusinessDateKey(po.createdAt);
        spendByDate.set(dateKey, (spendByDate.get(dateKey) || 0) + (po.total || 0));
      }

      // Supplier Performance
      const sup = po.supplier || 'Unknown Supplier';
      if (!supplierStats.has(sup)) {
        supplierStats.set(sup, { supplier: sup, orders: 0, spend: 0, received: 0, delayed: 0, totalLeadTime: 0, leadTimeCount: 0 });
      }
      const sStat = supplierStats.get(sup);
      sStat.orders += 1;
      if (po.status !== 'Cancelled') sStat.spend += po.total || 0;
      if (po.status === 'Received') sStat.received += 1;
      if (isDelayed) sStat.delayed += 1;
      if (leadTime !== null) {
        sStat.totalLeadTime += leadTime;
        sStat.leadTimeCount += 1;
      }
    });

    const avgLeadTime = receivedLeadTimeCount > 0 ? (totalLeadTimeDays / receivedLeadTimeCount).toFixed(1) : 0;
    const spendingOverTime = Array.from(spendByDate.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, spend]) => ({ date, spend }));
    
    // Replaced units in the period, by the supplier they most likely came from (utils/replacementSuppliers.js),
    // compared with the units received from that supplier on the period's orders.
    const replacedEntries = replacementRequests
      .filter((record) => !['Rejected', 'Cancelled'].includes(record.status))
      .flatMap((record) => (record.items || []).map((item) => ({
        productId: item.product, sku: item.sku, name: item.name, units: Number(item.quantity) || 0, sale: record.sale,
        caseId: String(record._id), caseDate: record.createdAt, caseStatus: record.status,
        reason: item.reason || '', type: item.resolution === 'exchange' ? 'Exchange' : 'Replacement'
      })));
    // The supplier columns are extra detail: if the lookup fails, the report is still returned without them.
    if (replacedEntries.length) try {
      const soldAt = await saleDates(userId, replacedEntries.map((entry) => entry.sale).filter(Boolean));
      const attributed = await attributeSuppliers(userId, replacedEntries.map((entry) => ({ ...entry, soldAt: soldAt.get(String(entry.sale)) })));
      replacedEntries.forEach((entry, index) => {
        const supplier = attributed[index];
        if (!supplier?.name || (poSupplier && supplier.name !== poSupplier)) return;
        if (!supplierStats.has(supplier.name)) {
          supplierStats.set(supplier.name, { supplier: supplier.name, orders: 0, spend: 0, received: 0, delayed: 0, totalLeadTime: 0, leadTimeCount: 0 });
        }
        const stat = supplierStats.get(supplier.name);
        stat.replacedUnits = (stat.replacedUnits || 0) + entry.units;
        if (supplier.certainty !== 'sure') stat.replacementLikely = true;
        // Per product and case type, for the expandable supplier row on Inventory Reports.
        stat.items = stat.items || new Map();
        const key = `${entry.type}|${entry.productId || entry.sku || entry.name}`;
        const item = stat.items.get(key) || { product: entry.name || entry.sku || 'Unnamed product', sku: entry.sku || '', type: entry.type, units: 0, cases: new Set(), caseList: new Map(), reasons: new Map(), likely: false };
        item.units += entry.units;
        item.cases.add(entry.caseId);
        // The cases behind the numbers, for the View dialog (one line per case, units added up per case).
        const listed = item.caseList.get(entry.caseId) || { id: entry.caseId, code: `REP-${new Date(entry.caseDate || Date.now()).getFullYear()}-${entry.caseId.slice(-4).toUpperCase()}`, date: entry.caseDate || null, status: entry.caseStatus || '', type: entry.type, units: 0, reasons: [] };
        listed.units += entry.units;
        if (entry.reason && !listed.reasons.includes(entry.reason)) listed.reasons.push(entry.reason);
        item.caseList.set(entry.caseId, listed);
        if (entry.reason) item.reasons.set(entry.reason, (item.reasons.get(entry.reason) || 0) + entry.units);
        if (supplier.certainty !== 'sure') item.likely = true;
        stat.items.set(key, item);
      });
    } catch (error) {
      console.warn('Supplier lookup for replacements failed', error.message);
    }
    const receivedUnitsBySupplier = new Map();
    orderReports.forEach((order) => receivedUnitsBySupplier.set(order.supplier || 'Unknown Supplier', (receivedUnitsBySupplier.get(order.supplier || 'Unknown Supplier') || 0) + (order.receivedQty || 0)));

    const supplierPerformance = Array.from(supplierStats.values()).map(s => {
      let performance = 'Insufficient data';
      if (s.delayed > 0) performance = 'Poor';
      else if (s.received > 0) performance = 'Good';

      return {
        supplier: s.supplier,
        orders: s.orders,
        spend: s.spend,
        received: s.received,
        delayed: s.delayed,
        avgLeadTime: s.leadTimeCount > 0 ? (s.totalLeadTime / s.leadTimeCount).toFixed(1) : null,
        performance,
        replacedUnits: s.replacedUnits || 0,
        receivedUnits: receivedUnitsBySupplier.get(s.supplier) || 0,
        replacementRate: s.replacedUnits && receivedUnitsBySupplier.get(s.supplier)
          ? Math.round((s.replacedUnits / receivedUnitsBySupplier.get(s.supplier)) * 1000) / 10 : null,
        replacementLikely: Boolean(s.replacementLikely),
        replacedItems: Array.from((s.items || new Map()).values()).map((item) => ({
          product: item.product, sku: item.sku, type: item.type, units: item.units, cases: item.cases.size, likely: item.likely,
          caseList: [...item.caseList.values()].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)),
          mainReason: [...item.reasons.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || ''
        })).sort((a, b) => b.units - a.units || a.product.localeCompare(b.product))
      };
    }).sort((a, b) => b.spend - a.spend); // Ranked by spend

    const procurementData = {
      orderReports, supplierOptions,
      procurementSpend,
      purchaseOrdersCount,
      delayedOrdersCount,
      avgLeadTime,
      receivedLeadTimeCount,
      spendingOverTime,
      supplierPerformance
    };

    const responseData = {
      procurementData,
      itemReplacedCount,
      replacementStats,
      stockStatusByCategory,

      summary: {
        totalInventoryValue,
        totalSkus,
        lowStockItems: lowStockItems.length,
        categories: categoriesCount
      },
      insights,
      insightItems,
      lowStockItems,
      supplierData,
      categoryValueData,
      stockDistribution,
      reportPeriod: { start: range.start, end: range.end, startKey: range.startKey, endKey: range.endKey },
      movementHistory
    };

    // Cache the result for future requests
    if (redisClient) {
      await redisClient.set(cacheKey, JSON.stringify(responseData), {
        EX: 3600 // cache for 1 hour
      });
    }

    return res.json(responseData);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getReport
};
