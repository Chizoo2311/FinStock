const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateQuery } = require('../middleware/validation');
const cashController = require('../controllers/cashController');
const router = express.Router();
router.use(authenticateToken, requirePermission('paymentsCash'));

const balanceSchema = z.object({
  openingBalance: z.number().min(0).max(99999999),
  reason: z.string().max(500).optional()
});

const adjustmentSchema = z.object({
  type: z.enum(['add', 'remove']),
  amount: z.number().positive().max(99999999),
  reason: z.string().min(1).max(100),
  notes: z.string().max(500).optional()
}).superRefine((value, context) => {
  if (['Other', 'Correction'].includes(value.reason) && !String(value.notes || '').trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: 'Remarks are required for Other or Correction' });
  }
});

const adjustmentsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional()
});

const summaryQuerySchema = z.object({
  preset: z.enum(['today', 'yesterday', 'this-week', 'this-month', 'last-month']).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  search: z.string().optional(),
  adjustmentType: z.enum(['all', 'add', 'remove']).optional(),
  activityType: z.enum(['all', 'in', 'out', 'opening', 'sales', 'adjustments']).optional()
});

const reconciliationSchema = z.object({
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  actualCash: z.number().min(0).max(99999999),
  notes: z.string().max(500).optional()
});

// ===== ROUTES =====

router.get('/balance', cashController.getCashBalance);
router.put('/balance', validateBody(balanceSchema), cashController.updateCashBalance);
router.get('/summary', validateQuery(summaryQuerySchema), cashController.getCashSummary);
router.get('/adjustments', validateQuery(adjustmentsQuerySchema), cashController.getCashAdjustments);
router.post('/adjustments', validateBody(adjustmentSchema), cashController.createCashAdjustment);
router.get('/reconciliations', validateQuery(summaryQuerySchema), cashController.getCashReconciliations);
router.post('/reconciliations', validateBody(reconciliationSchema), cashController.createCashReconciliation);

module.exports = router;
