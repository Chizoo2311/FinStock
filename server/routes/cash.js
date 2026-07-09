const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateQuery } = require('../middleware/validation');
const cashController = require('../controllers/cashController');
const router = express.Router();
router.use(authenticateToken, requirePermission('paymentsCash'));

const balanceSchema = z.object({
  openingBalance: z.number().min(0).max(99999999)
});

const adjustmentSchema = z.object({
  type: z.enum(['add', 'remove']).optional(),
  amount: z.number().positive().max(99999999),
  reason: z.string().min(1),
  notes: z.string().max(500).optional()
});

const adjustmentsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional()
});

// ===== ROUTES =====

router.get('/balance', cashController.getCashBalance);
router.put('/balance', validateBody(balanceSchema), cashController.updateCashBalance);
router.get('/adjustments', validateQuery(adjustmentsQuerySchema), cashController.getCashAdjustments);
router.post('/adjustments', validateBody(adjustmentSchema), cashController.createCashAdjustment);

module.exports = router;
