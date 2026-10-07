const { z } = require('zod');
const { validateBody } = require('./validation');
const { requireReportSection } = require('../utils/reportPermissions');

const text = z.string().max(500).optional();
const quantity = z.number().finite().min(0).max(1e12).optional();
const item = z.object({
  productId: text, catalogProductId: text, sku: text, name: text,
  productName: text, category: text, supplier: text, unit: text, status: text,
  currentQty: quantity, currentStock: quantity, reorderLevel: quantity,
  maxStock: quantity, cost: quantity, price: quantity,
  historyDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(366).optional(),
  recentDailySales: z.array(z.number().finite().min(0).max(1e12)).min(1).max(366).optional()
});
const validateInsightRequest = validateBody(z.object({
  type: z.enum(['inventory', 'sales']),
  horizon: z.coerce.number().refine(value => [7, 14, 30].includes(value), 'Choose a 7, 14 or 30 day horizon'),
  reportData: z.array(item).max(10000).optional()
}));
const authorizeInsightRequest = (req, res, next) => requireReportSection(
  req.body.type === 'sales' ? 'salesReports' : 'inventoryReports', 'insights'
)(req, res, next);

module.exports = { validateInsightRequest, authorizeInsightRequest };
