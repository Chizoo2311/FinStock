// One rule for the whole system, matching server/utils/productStockStatus.js: a product is low when its
// stock is at or below its reorder level; a product without a reorder level (0 or not set) uses 26.
export const DEFAULT_REORDER_LEVEL = 26;

export const effectiveReorderLevel = (reorderLevel) => {
  const level = Number(reorderLevel);
  return Number.isFinite(level) && level > 0 ? level : DEFAULT_REORDER_LEVEL;
};

export const stockStatusOf = (stock, reorderLevel) => {
  const quantity = Number(stock) || 0;
  if (quantity <= 0) return 'Out of Stock';
  return quantity <= effectiveReorderLevel(reorderLevel) ? 'Low Stock' : 'In Stock';
};
