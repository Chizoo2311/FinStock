const express = require('express');
const { z } = require('zod');
const { authenticateToken } = require('../middleware/auth');
const { validateBody, validateParams } = require('../middleware/validation');
const controller = require('../controllers/notificationController');

const router = express.Router();
const objectIdParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
router.use(authenticateToken);
router.get('/', controller.listNotifications);
router.patch('/read', validateBody(z.object({ ids: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100) })), controller.markRead);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/archive', validateParams(objectIdParam), controller.archiveNotification);
router.patch('/:id/unarchive', validateParams(objectIdParam), controller.unarchiveNotification);
router.delete('/:id', validateParams(objectIdParam), controller.deleteNotification);

module.exports = router;
