module.exports = function productStockStatus(stock, reorderLevel) {
  const low = Math.max(typeof reorderLevel === 'number' ? reorderLevel : 26, 26);
  if (stock === 0) return 'Out of Stock';
  if (stock >= 1000) return 'Overstocked';
  return stock <= low ? 'Low Stock' : 'In Stock';
};
