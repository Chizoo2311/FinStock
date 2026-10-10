const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const stockMovementController = require('../controllers/stockMovementController');
const router = express.Router();
router.use(authenticateToken, requirePermission('stockManagement'));

const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const movementSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  product: z.string().regex(/^[0-9a-fA-F]{24}$/),
  type: z.enum(['Stock In', 'Stock Out', 'Adjustment']),
  direction: z.enum(['increase', 'decrease']).optional(),
  quantity: z.number().int().positive().max(99999),
  reason: z.string().trim().max(100).optional(),
  batch: z.string().trim().max(80).optional(),
  supplier: z.string().trim().max(120).optional(),
  reference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  currentStock: z.number().optional()
});

const dateText = z.string().trim().max(40).refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date');
const movementQuerySchema = z.object({
  type: z.string().trim().max(20).optional(),
  startDate: dateText.optional(),
  endDate: dateText.optional()
});

// ===== ROUTES =====

// Stats must come before /:id to avoid routing conflict
router.get('/stats/summary', stockMovementController.getStatsSummary);

// Standard CRUD routes
router.post('/', validateBody(movementSchema), stockMovementController.createMovement);
router.get('/', validateQuery(movementQuerySchema), stockMovementController.getAllMovements);
router.get('/:id', validateParams(objectIdParam), stockMovementController.getMovement);

module.exports = router;
