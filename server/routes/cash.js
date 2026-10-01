const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission, requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery } = require('../middleware/validation');
const cashController = require('../controllers/cashController');
const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => (
  req.method === 'GET' && ['/balance', '/summary', '/adjustments'].includes(req.path)
    ? requireAnyPermission(['paymentsCash', 'salesReports'])(req, res, next)
    : requirePermission('paymentsCash')(req, res, next)
));

const balanceSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100).optional(),
  openingBalance: z.number().min(0).max(99999999),
  reason: z.string().max(500).optional(),
  remarks: z.string().max(500).optional()
});

const openingCashSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100).optional(),
  openingAmount: z.number().min(0).max(99999999),
  remarks: z.string().trim().max(500).optional()
}).strict();

const adjustmentSchema = z.object({
  type: z.enum(['add', 'remove']),
  amount: z.number().positive().max(99999999),
  reason: z.string().min(1).max(100),
  notes: z.string().max(500).optional(),
  linkedTransactionId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  referenceNo: z.string().trim().max(80).optional(),
  relatedModule: z.string().trim().max(80).optional(),
  clientRequestId: z.string().trim().max(100).optional()
}).superRefine((value, context) => {
  if (['Other', 'Correction'].includes(value.reason) && !String(value.notes || '').trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: 'Remarks are required for Other or Correction' });
  }
});

const adjustmentsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional()
});

const transactionsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional()
});

const summaryQuerySchema = z.object({
  preset: z.enum(['all', 'today', 'yesterday', 'last-7', 'this-week', 'this-month', 'last-month']).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  search: z.string().optional(),
  adjustmentType: z.enum(['all', 'add', 'remove']).optional(),
  adjustedBy: z.string().max(120).optional(),
  cashier: z.string().max(120).optional(),
  activityType: z.enum(['all', 'in', 'out', 'opening', 'sales', 'exchanges', 'adjustments']).optional()
});

const reconciliationSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100).optional(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  actualCash: z.number().min(0).max(99999999),
  notes: z.string().max(500).optional()
});

// ===== ROUTES =====

router.get('/balance', cashController.getCashBalance);
router.post('/opening', validateBody(openingCashSchema), cashController.setOpeningCash);
// Kept as a compatibility alias for older clients. It follows the same
// set-once rule and can no longer update an existing daily opening.
router.put('/balance', validateBody(balanceSchema), cashController.updateCashBalance);
router.get('/summary', validateQuery(summaryQuerySchema), cashController.getCashSummary);
router.get('/transactions', validateQuery(transactionsQuerySchema), cashController.getLinkableTransactions);
router.get('/adjustments', validateQuery(adjustmentsQuerySchema), cashController.getCashAdjustments);
router.post('/adjustments', validateBody(adjustmentSchema), cashController.createCashAdjustment);
router.get('/reconciliations', validateQuery(summaryQuerySchema), cashController.getCashReconciliations);
router.post('/reconciliations', validateBody(reconciliationSchema), cashController.createCashReconciliation);

module.exports = router;
