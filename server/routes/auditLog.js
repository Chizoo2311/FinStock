const express = require('express');
const { z } = require('zod');
const { authenticateToken, requireAnyPermission } = require('../middleware/auth');
const { validateQuery } = require('../middleware/validation');
const auditLogController = require('../controllers/auditLogController');

const router = express.Router();

router.use(authenticateToken, requireAnyPermission(['salesReports', 'settings', 'settingsSystemActivity']));

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  entity: z.string().optional(),
  action: z.string().optional(),
  actor: z.string().optional(),
  q: z.string().optional(),
  days: z.coerce.number().int().min(1).max(3650).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional()
});

router.get('/', validateQuery(paginationSchema), auditLogController.getAllLogs);
router.get('/filters', auditLogController.getFilterOptions);

module.exports = router;
