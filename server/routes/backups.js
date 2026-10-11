const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { authenticateToken, requireOwnerAccount } = require('../middleware/auth');
const { validateBody, validateParams } = require('../middleware/validation');
const controller = require('../controllers/backupController');

const router = express.Router();

// The scheduler has no user session; it proves itself with CRON_SECRET.
router.get('/cron', controller.scheduled);

router.use(authenticateToken, requireOwnerAccount, controller.requireBackupAdmin);

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many backup requests. Wait a few minutes, then try again. Nothing was changed.' }
});
const requestKey = z.string().trim().min(8).max(100);
const password = z.string().min(1).max(128);

router.get('/', controller.list);
router.post('/', writeLimiter, validateBody(z.object({ requestKey }).strict()), controller.create);
router.post('/copies/remove', writeLimiter,
  validateBody(z.object({ database: z.string().trim().min(1).max(64), currentPassword: password }).strict()), controller.removeCopy);
router.post('/:id/restore-copy', writeLimiter,
  validateParams(z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i) })),
  validateBody(z.object({ currentPassword: password, requestKey }).strict()), controller.restoreCopy);

module.exports = router;
