const mongoose = require('mongoose');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const { getBusinessDateKey, getBusinessDayBoundsFromKey, getBusinessTimeZone } = require('./businessTime');

const shiftDay = (key, amount) => {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

function buildInsightRows({ products, dailySales, firstSale, orders, receipts, now }) {
  const today = getBusinessDateKey(now);
  const windowStart = shiftDay(today, -56);
  const historyEnd = shiftDay(today, -1);
  const earliestSale = firstSale?.createdAt ? getBusinessDateKey(firstSale.createdAt) : today;
  const productKeys = new Map();
  products.forEach(product => {
    [product._id, product.productId, product.sku].filter(Boolean).forEach(key => productKeys.set(String(key), String(product._id)));
  });
  const resolveProduct = item => productKeys.get(String(item.productId || item.product || '')) || productKeys.get(String(item.sku || ''));
  const daily = new Map();
  dailySales.forEach(row => daily.set(`${row._id.product}:${row._id.day}`, Number(row.quantity)));
  const received = new Map();
  receipts.forEach(receipt => (receipt.receivedItems || []).forEach(item => {
    const key = `${receipt.poNumber}:${resolveProduct(item)}`;
    received.set(key, (received.get(key) || 0) + Math.max(0, Number(item.receivedQty) || 0));
  }));
  const pending = new Map();
  orders.forEach(order => {
    const lines = new Map();
    (order.itemDetails || []).forEach(item => {
      const id = resolveProduct(item);
      if (id) lines.set(id, (lines.get(id) || 0) + Math.max(0, Number(item.quantity) || 0));
    });
    lines.forEach((ordered, id) => {
      const quantity = Math.max(0, ordered - (received.get(`${order.poNumber}:${id}`) || 0));
      if (!quantity) return;
      const entries = pending.get(id) || [];
      entries.push({ poNumber: order.poNumber, quantity, expectedDate: order.expectedDelivery ? getBusinessDateKey(order.expectedDelivery) : null });
      pending.set(id, entries);
    });
  });
  return products.map(product => {
    // Do not invent zero sales before the product or account had records.
    const created = product.createdAt ? shiftDay(getBusinessDateKey(product.createdAt), 1) : earliestSale;
    const start = [windowStart, earliestSale, created].sort().at(-1);
    const historyDates = [];
    for (let day = start; day < today; day = shiftDay(day, 1)) historyDates.push(day);
    const id = String(product._id);
    const incomingOrders = pending.get(id) || [];
    return {
      productId: id, catalogProductId: product.productId || id, productName: product.name,
      sku: product.sku, category: product.category, unit: product.unit || 'unit',
      currentStock: Math.max(0, Number(product.stock) || 0), reorderLevel: Math.max(0, Number(product.reorderLevel) || 0),
      cost: product.cost ?? null, price: product.price ?? null,
      supplier: product.supplierName || product.suppliers?.[0]?.name || 'Not recorded',
      historyDates, recentDailySales: historyDates.map(day => daily.get(`${id}:${day}`) || 0),
      historyStart: historyDates[0] || null, historyEnd: historyDates.length ? historyEnd : null,
      forecastStartDate: today, forecastGeneratedAt: now.toISOString(),
      incomingOrders, pendingPurchaseOrderQty: incomingOrders.reduce((sum, order) => sum + order.quantity, 0)
    };
  });
}

async function loadInsightData(userId, now = new Date()) {
  const today = getBusinessDateKey(now);
  const owner = new mongoose.Types.ObjectId(String(userId));
  // Original fulfilled sales measure recorded demand. Replacement issues are not new demand.
  const salesMatch = { userId: owner, status: { $in: ['Completed', 'Returned', 'Partial Return'] } };
  const [products, firstSale, dailySales, orders] = await Promise.all([
    Product.find({ userId, archived: { $ne: true } }).lean(),
    Sale.findOne(salesMatch).sort({ createdAt: 1 }).select('createdAt').lean(),
    Sale.aggregate([
      { $match: { ...salesMatch, createdAt: { $gte: getBusinessDayBoundsFromKey(shiftDay(today, -56)).start, $lt: getBusinessDayBoundsFromKey(today).start } } },
      { $unwind: '$items' },
      { $group: { _id: { product: { $toString: '$items.product' }, day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: getBusinessTimeZone() } } }, quantity: { $sum: '$items.quantity' } } }
    ]),
    PurchaseOrder.find({ userId, archived: { $ne: true }, status: { $in: ['Pending', 'Partial'] } }).select('poNumber itemDetails expectedDelivery').lean()
  ]);
  const receipts = orders.length ? await Receiving.find({ userId, poNumber: { $in: orders.map(order => order.poNumber) } }).select('poNumber receivedItems').lean() : [];
  return buildInsightRows({ products, firstSale, dailySales, orders, receipts, now });
}
module.exports = { loadInsightData, buildInsightRows, shiftDay };
