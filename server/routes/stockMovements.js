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
  product: z.string().min(1),
  type: z.enum(['Stock In', 'Stock Out', 'Adjustment']),
  quantity: z.number().int(),
  reason: z.string().optional(),
  batch: z.string().optional(),
  supplier: z.string().optional(),
  reference: z.string().optional(),
  notes: z.string().optional(),
  currentStock: z.number().optional()
});

const movementQuerySchema = z.object({
  type: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional()
});

// ===== ROUTES =====

// Stats must come before /:id to avoid routing conflict
router.get('/stats/summary', stockMovementController.getStatsSummary);

// Standard CRUD routes
router.post('/', validateBody(movementSchema), stockMovementController.createMovement);
router.get('/', validateQuery(movementQuerySchema), stockMovementController.getAllMovements);
router.get('/:id', validateParams(objectIdParam), stockMovementController.getMovement);
router.delete('/:id', validateParams(objectIdParam), stockMovementController.deleteMovement);

module.exports = router;
