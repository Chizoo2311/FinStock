// Unit cost for a purchase order line, read from the Product Catalog only.
// A supplier link without its own positive cost uses the product's catalog cost.
module.exports = function purchaseUnitCost(product, supplierAssociation) {
  const supplierCost = Number(supplierAssociation?.cost);
  const cost = supplierAssociation && supplierAssociation.cost != null && Number.isFinite(supplierCost) && supplierCost > 0
    ? supplierCost : Number(product?.cost);
  return Number.isFinite(cost) && cost > 0 ? cost : 0;
};
