const express = require('express');
const { z } = require('zod');
const { authenticateToken } = require('../middleware/auth');
const { validateBody, validateParams, validateQuery } = require('../middleware/validation');
const controller = require('../controllers/notificationController');

const router = express.Router();
const objectIdParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
router.use(authenticateToken);
router.use(async (req, res, next) => {
  if (req.method !== 'GET' || req.path !== '/') return next();
  try { await require('../utils/notifications').retryFailedNotifications(req.user.effectiveUserId); }
  catch (error) { console.warn('Notification retry service unavailable'); }
  next();
});
router.get('/', validateQuery(z.object({
  archived: z.enum(['true', 'false']).optional(),
  unread: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  category: z.enum(['inventory', 'sales', 'system']).optional(),
  actor: z.string().max(129).optional(),
  range: z.enum(['all', 'today', 'yesterday', 'last-7', 'last-30', '7', '30']).optional(),
  search: z.string().max(120).optional()
})), controller.listNotifications);
router.patch('/read', validateBody(z.object({ ids: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100) })), controller.markRead);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/archive', validateParams(objectIdParam), controller.archiveNotification);
router.patch('/:id/unarchive', validateParams(objectIdParam), controller.unarchiveNotification);
router.delete('/:id', validateParams(objectIdParam), controller.deleteNotification);

module.exports = router;
