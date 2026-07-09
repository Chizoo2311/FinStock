const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateQuery } = require('../middleware/validation');
const inventoryReportController = require('../controllers/inventoryReportController');

const router = express.Router();
router.use(authenticateToken, requirePermission('inventoryReports'));


const reportQuerySchema = z.object({
  dateFilter: z.string().optional(),
  start: z.string().optional(),
  end: z.string().optional()
});



// ===== ROUTES =====

// Inventory Report
router.get('/', validateQuery(reportQuerySchema), inventoryReportController.getReport);

module.exports = router;
