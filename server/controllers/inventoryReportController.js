const Product = require('../models/Product');
const Sale = require('../models/Sale');
const Replacement = require('../models/Replacement');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const PurchaseOrder = require('../models/PurchaseOrder');

const LOW_STOCK_THRESHOLD = 26;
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

const parseDateRange = ({ dateFilter, start, end }) => {
  const now = new Date();
  let rangeStart = null;
  let rangeEnd = null;

  if (start) {
    const parsed = new Date(start);
    if (!Number.isNaN(parsed.getTime())) rangeStart = parsed;
  }

  if (end) {
    const parsed = new Date(end);
    if (!Number.isNaN(parsed.getTime())) rangeEnd = parsed;
  }

  if (!rangeStart || !rangeEnd) {
    const normalizedFilter = normalizeDateFilter(dateFilter).toLowerCase();
    rangeEnd = new Date(now);

    if (normalizedFilter.includes('last 7')) {
      rangeStart = new Date(now);
      rangeStart.setDate(rangeStart.getDate() - 7);
    } else if (normalizedFilter.includes('last 90')) {
      rangeStart = new Date(now);
      rangeStart.setDate(rangeStart.getDate() - 90);
    } else if (normalizedFilter.includes('this year')) {
      rangeStart = new Date(now.getFullYear(), 0, 1);
    } else {
      rangeStart = new Date(now);
      rangeStart.setDate(rangeStart.getDate() - 30);
    }
  }

  return {
    start: rangeStart,
    end: rangeEnd
  };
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
    const reorderLevel = Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD);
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

    const { dateFilter, start, end } = req.query;
    const range = parseDateRange({ dateFilter, start, end });
    const cacheKey = `inventoryInsights:v3:${userId}:${dateFilter || ''}:${start || ''}:${end || ''}`;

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
    const insightItems = products.map((product) => ({
      productId: String(product._id),
      catalogProductId: product.productId || String(product._id),
      sku: product.sku,
      name: product.name,
      category: product.category,
      currentQty: Number(product.stock || 0),
      reorderLevel: Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD),
      maxStock: Number(product.reorderQuantity ?? 0),
      shortage: Number(product.stock || 0) - Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD),
      supplier: product.supplierName || product.suppliers?.[0]?.name || 'Unknown',
      unit: product.unit || 'unit',
      cost: Number(product.cost || 0),
      price: Number(product.price || 0),
      status: product.status || 'In Stock'
    }));
    const lowStockItems = products
      .filter((product) => Number(product.stock || 0) > 0 && Number(product.stock || 0) <= Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD))
      .map((product) => ({
        sku: product.sku,
        name: product.name,
        category: product.category,
        currentQty: product.stock || 0,
        reorderLevel: Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD),
        shortage: (product.stock || 0) - Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD),
        supplier: product.supplier || 'Unknown'
      }));

    const stockDistribution = buildStockDistribution(products);
    const categoryValueData = buildCategoryValueData(products);

    const movements = await StockMovement.find({
      userId,
      date: { $gte: range.start, $lte: range.end }
    })
      .sort({ date: -1 })
      .limit(200)
      .populate('product', 'name sku')
      .lean();

    const movementHistory = movements.map((movement) => ({
      id: movement._id,
      date: movement.date,
      product: movement.product?.name || 'Unknown Product',
      code: movement.product?.sku || resolveMovementReference(movement),
      type: movement.type,
      quantity: `${movement.type === 'Stock In' ? '+' : '-'}${Math.abs(movement.quantity)}`,
      reference: resolveMovementReference(movement),
      performedBy: movement.performedByName || movement.performedBy || 'N/A',
      performedByEmail: movement.performedBy || 'N/A'
    }));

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
      }).select('sale status items policy').lean()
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
      const reorderLevel = Math.max(Number(product.reorderLevel ?? LOW_STOCK_THRESHOLD), LOW_STOCK_THRESHOLD);

      if (stock === 0) {
        stats.out += 1;
      } else if (stock <= reorderLevel) {
        stats.low += 1;
      } else {
        stats.sufficient += 1;
      }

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
        const category = item.category || 'Uncategorized';
        if (!categoryStatsMap.has(category)) {
          categoryStatsMap.set(category, { category, products: 0, sufficient: 0, low: 0, out: 0, replaced: 0 });
        }
        categoryStatsMap.get(category).replaced += 1;
      });
    });

    const stockStatusByCategory = Array.from(categoryStatsMap.values()).sort((a, b) => a.category.localeCompare(b.category));

    
    // Procurement Aggregations
    const purchaseOrders = await PurchaseOrder.find({
      userId,
      createdAt: { $gte: range.start, $lte: range.end }
    }).lean();

    let procurementSpend = 0;
    let purchaseOrdersCount = purchaseOrders.length;
    let delayedOrdersCount = 0;
    let totalLeadTimeDays = 0;
    let receivedLeadTimeCount = 0;

    const spendByDate = new Map();
    const supplierStats = new Map();
    
    // Preload all suppliers so they appear in the performance table even if they have 0 orders in the selected period
    const allSuppliers = await Supplier.find({ userId }).lean();
    allSuppliers.forEach(s => {
      if (s.name) {
        supplierStats.set(s.name, { supplier: s.name, orders: 0, spend: 0, received: 0, delayed: 0, totalLeadTime: 0, leadTimeCount: 0 });
      }
    });

    const now = new Date();

    purchaseOrders.forEach(po => {
      // Basic metrics
      if (po.status !== 'Cancelled') {
        procurementSpend += po.total || 0;
      }
      
      const isDelayed = (po.status === 'Pending' || po.status === 'Partial') && po.expectedDelivery && new Date(po.expectedDelivery) < now;
      if (isDelayed) delayedOrdersCount += 1;

      let leadTime = null;
      if (po.status === 'Received') {
        leadTime = (new Date(po.updatedAt) - new Date(po.createdAt)) / (1000 * 60 * 60 * 24);
        totalLeadTimeDays += leadTime;
        receivedLeadTimeCount += 1;
      }

      // Spending Over Time
      if (po.status !== 'Cancelled') {
        const dateKey = new Date(po.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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
    const spendingOverTime = Array.from(spendByDate.entries()).map(([date, spend]) => ({ date, spend }));
    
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
        performance
      };
    }).sort((a, b) => b.spend - a.spend); // Ranked by spend

    const procurementData = {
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
