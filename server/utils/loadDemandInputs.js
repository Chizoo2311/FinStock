const mongoose = require('mongoose');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const Supplier = require('../models/Supplier');
const { skuKey, businessDay, shiftDay, summarizeHistory, sharedForecast, backtestConfidence } = require('./demandHistory');

async function loadDemandInputs(userId, horizon, now = new Date()) {
  const owner = new mongoose.Types.ObjectId(String(userId));
  const asOf = businessDay(now);
  const cutoff = new Date(`${asOf}T00:00:00+08:00`);
  // Both reports read the same owner-scoped records, never browser-provided sales/balances.
  const [products, sales, orders, suppliers] = await Promise.all([
    Product.find({ userId: owner, archived: { $ne: true } }).lean(),
    Sale.aggregate([
      { $match: { userId: owner, status: 'Completed' } },
      { $set: { occurredAt: { $ifNull: ['$offlineOccurredAt', '$createdAt'] } } },
      { $match: { occurredAt: { $lt: cutoff } } },
      { $unwind: '$items' },
      { $match: { 'items.quantity': { $gt: 0 }, 'items.sku': { $type: 'string' } } },
      { $group: { _id: { sku: { $toUpper: { $trim: { input: '$items.sku' } } }, day: { $dateToString: { date: '$occurredAt', format: '%Y-%m-%d', timezone: 'Asia/Manila' } } }, units: { $sum: '$items.quantity' } } }
    ]).allowDiskUse(true),
    PurchaseOrder.find({ userId: owner, status: { $in: ['Pending', 'Partial', 'Received'] } })
      .select('supplier supplierId status itemDetails expectedDelivery actualReceivedDate createdAt archived').lean(),
    Supplier.find({ userId: owner, archived: { $ne: true }, leadTimeDays: { $ne: null } }).select('company leadTimeDays').lean()
  ]);
  const configuredLead = new Map();
  for (const supplier of suppliers) {
    configuredLead.set(String(supplier._id), supplier.leadTimeDays);
    configuredLead.set(`name:${skuKey(supplier.company)}`, supplier.leadTimeDays);
  }
  // Archived orders are left out, as in Inventory Reports: they can no longer be received.
  const openOrders = orders.filter(order => !order.archived && ['Pending', 'Partial'].includes(order.status));
  const receipts = openOrders.length ? await Receiving.find({ userId: owner, purchaseOrderId: { $in: openOrders.map(order => order._id) } })
    .select('purchaseOrderId receivedItems').lean() : [];
  const received = new Map();
  for (const receipt of receipts) for (const item of receipt.receivedItems || []) {
    // Older receiving records can lack SKU: resolve only by explicit product ID.
    const product = !item.sku && products.find(p => String(p._id) === String(item.productId) || String(p.productId) === String(item.productId));
    const sku = skuKey(item.sku || product?.sku);
    const key = `${receipt.purchaseOrderId}:${sku}`;
    received.set(key, (received.get(key) || 0) + Number(item.receivedQty || 0));
  }
  const historyBySku = new Map();
  for (const row of sales) {
    const sku = skuKey(row._id.sku);
    if (!historyBySku.has(sku)) historyBySku.set(sku, []);
    historyBySku.get(sku).push({ day: row._id.day, units: row.units });
  }
  return products.map(product => {
    const sku = skuKey(product.sku);
    const history = summarizeHistory(historyBySku.get(sku) || [], product.createdAt, asOf);
    const supplier = product.supplierName || product.suppliers?.[0]?.name || '';
    const leadSamples = orders.filter(order => order.status === 'Received'
      && (order.itemDetails || []).some(item => skuKey(item.sku) === sku)
      && (!supplier || skuKey(order.supplier) === skuKey(supplier)))
      .map(order => (new Date(order.actualReceivedDate) - new Date(order.createdAt)) / 86400000)
      .filter(days => Number.isFinite(days) && days >= 0).sort((a, b) => a - b);
    const supplierRef = product.suppliers?.find(entry => entry.supplierId && configuredLead.has(String(entry.supplierId)))?.supplierId;
    const configured = configuredLead.get(String(supplierRef)) ?? configuredLead.get(`name:${skuKey(supplier)}`) ?? null;
    const historical = leadSamples.length >= 3 ? Math.ceil(leadSamples[Math.floor(leadSamples.length / 2)]) : null;
    // Order: lead time the owner entered, then median of 3+ received POs, then unknown.
    const leadTimeDays = configured ?? historical;
    const leadTimeSource = configured !== null ? 'supplier' : historical !== null ? 'history' : 'unknown';
    const coverageDays = Math.max(horizon, leadTimeDays || 0);
    const dueThrough = shiftDay(asOf, coverageDays - 1);
    let pendingUnits = 0, dueUnits = 0, uncertainUnits = 0, nextExpectedDate = null;
    for (const order of openOrders) {
      const ordered = (order.itemDetails || []).filter(item => skuKey(item.sku) === sku
        || (!item.sku && [String(product._id), String(product.productId)].includes(String(item.productId))))
        .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      const remaining = Math.max(0, ordered - (received.get(`${order._id}:${sku}`) || 0));
      if (!remaining) continue;
      pendingUnits += remaining;
      const expected = order.expectedDelivery && Number.isFinite(new Date(order.expectedDelivery).getTime()) ? businessDay(order.expectedDelivery) : null;
      // Earliest upcoming delivery date entered on an open purchase order for this product.
      if (expected && expected >= asOf && (!nextExpectedDate || expected < nextExpectedDate)) nextExpectedDate = expected;
      if (expected && expected >= asOf && expected <= dueThrough) dueUnits += remaining;
      else if (!expected || expected < asOf) uncertainUnits += remaining;
    }
    const supply = { pendingUnits, dueUnits, uncertainUnits, nextExpectedDate, leadTimeDays, leadTimeSource, leadTimeSamples: leadSamples.length,
      leadTimeBasis: leadTimeSource === 'supplier' ? 'Lead time set on the supplier record'
        : leadTimeSource === 'history' ? 'Median order-to-receipt time for this SKU/supplier'
        : 'Not available: no supplier lead time and fewer than 3 completed orders for this SKU/supplier', dueThrough };
    const stock = Number(product.stock || 0), reorder = Number(product.reorderLevel || 0);
    return { productId: String(product._id), catalogProductId: product.productId, sku, name: product.name, productName: product.name,
      category: product.category, productCreatedAt: product.createdAt, currentStock: stock, currentQty: stock, reorderLevel: reorder,
      cost: product.cost, price: product.price, supplier: supplier || 'Unknown', unit: product.unit, ...history, supply,
      backtest: history.historySummary.eligible ? backtestConfidence(historyBySku.get(sku) || [], product.createdAt, asOf, horizon) : null,
      sharedDemand: sharedForecast(history.historySummary, stock, reorder, horizon, supply),
      forecastStartDate: asOf, forecastGeneratedAt: now.toISOString(), forecastMethod: 'All-history weighted daily demand (30-day half-life); recent evidence shapes sales daily points when supported' };
  });
}
module.exports = loadDemandInputs;
