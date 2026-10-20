// Which supplier a replaced item came from.
// FinStock does not record which delivery each sold unit came from, so the answer is only certain when the
// product has a single supplier. With several suppliers, the unit is attributed to the supplier whose delivery
// of that product most recently arrived before the original sale, and marked "likely". With no supplier and no
// delivery on record, it stays unknown. Three queries cover any number of items.
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Receiving = require('../models/Receiving');
const PurchaseOrder = require('../models/PurchaseOrder');
const Sale = require('../models/Sale');

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).toUpperCase();
const isObjectId = (value) => mongoose.Types.ObjectId.isValid(String(value || ''));

const supplierNamesOf = (product) => [...new Set([
  clean(product?.supplierName),
  ...(product?.suppliers || []).map((entry) => clean(typeof entry === 'string' ? entry : entry?.name))
].filter(Boolean))];

// entries: [{ productId, sku, soldAt }]. Returns one { name, certainty, candidates } per entry, in order.
// certainty: 'sure' (single supplier), 'likely' (latest delivery before the sale), 'unknown'.
async function attributeSuppliers(userId, entries) {
  if (!entries.length) return [];
  // Mongoose turns the id into an ObjectId for these queries.
  const owner = userId;
  const ids = [...new Set(entries.map((entry) => String(entry.productId || '')).filter(isObjectId))];
  const skus = [...new Set(entries.map((entry) => upper(entry.sku)).filter(Boolean))];
  const [products, receivings] = await Promise.all([
    Product.find({ userId: owner, $or: [{ _id: { $in: ids } }, { sku: { $in: skus } }] }).select('sku supplierName suppliers').lean(),
    Receiving.find({ userId: owner, $or: [{ 'receivedItems.productId': { $in: ids } }, { 'receivedItems.sku': { $in: skus } }] })
      .select('purchaseOrderId supplier receivedDate receivedItems.productId receivedItems.sku').lean()
  ]);
  const orders = receivings.length ? await PurchaseOrder.find({ userId: owner, _id: { $in: receivings.map((r) => r.purchaseOrderId) } })
    .select('supplier').lean() : [];
  const orderSupplier = new Map(orders.map((order) => [String(order._id), clean(order.supplier)]));

  return entries.map((entry) => {
    const id = String(entry.productId || '');
    const sku = upper(entry.sku);
    const product = products.find((p) => String(p._id) === id) || (sku ? products.find((p) => upper(p.sku) === sku) : null);
    const candidates = supplierNamesOf(product);
    if (candidates.length === 1) return { name: candidates[0], certainty: 'sure', candidates };
    const soldAt = entry.soldAt ? new Date(entry.soldAt).getTime() : Date.now();
    const deliveries = receivings
      .filter((r) => (r.receivedItems || []).some((item) => String(item.productId) === id || (sku && upper(item.sku) === sku)))
      .filter((r) => new Date(r.receivedDate).getTime() <= soldAt)
      .sort((a, b) => new Date(b.receivedDate) - new Date(a.receivedDate));
    const latest = deliveries[0];
    const name = latest ? (clean(latest.supplier) || orderSupplier.get(String(latest.purchaseOrderId)) || '') : '';
    return name ? { name, certainty: 'likely', candidates } : { name: '', certainty: 'unknown', candidates };
  });
}

// When each original sale happened, for a list of sale ids.
async function saleDates(userId, saleIds) {
  const ids = [...new Set(saleIds.map(String).filter(isObjectId))];
  if (!ids.length) return new Map();
  const sales = await Sale.find({ userId, _id: { $in: ids } }).select('createdAt offlineOccurredAt').lean();
  return new Map(sales.map((sale) => [String(sale._id), sale.offlineOccurredAt || sale.createdAt]));
}

module.exports = { attributeSuppliers, saleDates, supplierNamesOf };
