const router = require('express').Router();
const { authenticateToken, requireAnyPermission } = require('../middleware/auth');
router.use(authenticateToken, requireAnyPermission(['transactions']));
router.get('/', require('../controllers/transactionsController').list);
module.exports = router;
