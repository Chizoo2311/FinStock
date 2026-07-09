const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');

const LOW_STOCK_THRESHOLD = 26;
const OVERSTOCK_THRESHOLD = 1000;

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
      code: movement.product?.sku || movement.reference || 'N/A',
      type: movement.type,
      quantity: `${movement.type === 'Stock In' ? '+' : '-'}${Math.abs(movement.quantity)}`,
      reference: movement.reference || 'N/A',
      performedBy: movement.performedBy || 'N/A'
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

    const responseData = {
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
