// One rule for the whole system: a product is low when its stock is at or below its reorder level.
// A product without a reorder level (0 or not set) uses 26.
const DEFAULT_REORDER_LEVEL = 26;
const effectiveReorderLevel = (reorderLevel) => {
  const level = Number(reorderLevel);
  return Number.isFinite(level) && level > 0 ? level : DEFAULT_REORDER_LEVEL;
};

function productStockStatus(stock, reorderLevel) {
  if (stock === 0) return 'Out of Stock';
  if (stock >= 1000) return 'Overstocked';
  return stock <= effectiveReorderLevel(reorderLevel) ? 'Low Stock' : 'In Stock';
}

module.exports = productStockStatus;
module.exports.effectiveReorderLevel = effectiveReorderLevel;
module.exports.DEFAULT_REORDER_LEVEL = DEFAULT_REORDER_LEVEL;
