export function insightNextStep(insight, product, suggestedQuantity) {
  const text = String(insight.recommendation || '').toLowerCase();
  const stock = Number(product?.currentQty ?? product?.stock ?? insight.currentStock ?? 0);
  const reorder = Number(product?.reorderLevel ?? insight.reorderLevel ?? 0);
  const rawQuantity = Number(insight.recommendedUnits ?? suggestedQuantity ?? insight.suggestedReorderQty ?? 0);
  const quantity = Number.isFinite(rawQuantity) ? Math.max(0, Math.ceil(rawQuantity)) : 0;
  const productId = product?._id || product?.productId || insight.productId;
  const demand = Math.max(0, Number(insight.forecastDemand ?? insight.expectedTotal ?? 0) || 0);
  const horizon = Number(insight.forecastDays);
  const period = Number.isFinite(horizon) && horizon > 0 ? ` over the next ${horizon} days` : '';
  if (/adjust|recount|stock count|discrepanc/.test(text)) return { kind: 'adjust', label: 'Adjust Stock', message: 'Review the physical count and record a stock correction if needed.', productId };
  if (productId && quantity > 0 && (stock < demand || stock <= reorder || insight.recommendedUnits > 0 || /reorder|restock|replenish|purchase order/.test(text))) return { kind: 'purchase', label: 'Create Purchase Order', message: `Restock ${quantity.toLocaleString()} units${period} to ${stock < demand ? 'cover forecast demand' : 'restore the target stock level'}. ${stock < demand ? `Current stock of ${stock.toLocaleString()} units is below forecast demand of ${demand.toLocaleString()} units.` : `Current stock is ${stock.toLocaleString()} units; the reorder point is ${reorder.toLocaleString()} units.`}`, quantity, productId };
  return { kind: 'movement', label: 'View Stock Movement', message: 'Review this product\'s recent stock activity before deciding on the next inventory action.', productId };
}
export function runInsightNextStep(navigate, action, product, insight) {
  if (!action.productId) return;
  if (action.kind === 'purchase') {
    navigate('/owner/inventory/supply-procurement', { state: { createPurchaseOrder: { requestKey: `insight-${action.productId}-${Date.now()}`, productId: action.productId, quantity: action.quantity, supplierName: product?.supplier || insight.supplier || product?.supplierName || '' } } });
  } else {
    navigate('/owner/inventory/stock-management', { state: { quickAction: action.kind === 'adjust' ? 'stock-adjustment' : 'product-movements', productId: action.productId, productSearch: product?.sku || insight.sku || insight.productName || '' } });
  }
}
