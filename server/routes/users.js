const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { validateExpress } = require('../middleware/validation');
const userController = require('../controllers/userController');
const { isStrongPassword } = require('../controllers/authController');

// Get all users
router.get('/', authenticateToken, requireAdmin, userController.getAllUsers);

// Get archived staff users
router.get('/archived', authenticateToken, requireAdmin, userController.getArchivedUsers);

// Create user
router.post('/', authenticateToken, requireAdmin, [
  body('fullName').trim().notEmpty().matches(/^[A-Za-z\s]+$/).isLength({ max: 129 }),
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('role').isIn(['owner', 'admin', 'employee', 'staff']),
  body('customRoleName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 64 }),
  body('ownerContactNumber').optional().trim().isLength({ max: 30 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('password')
    .isLength({ min: 8, max: 128 })
    .custom(isStrongPassword)
    .withMessage('Password must be at least 8 characters and include upper, lower, number, and symbol'),
  body('permissions').optional().isObject()
], validateExpress, userController.createUser);

// Update user
router.put('/:id', authenticateToken, requireAdmin, [
  param('id').isMongoId(),
  body('fullName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 129 }),
  body('email').optional().trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('role').optional().isIn(['owner', 'admin', 'employee', 'staff']),
  body('customRoleName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 64 }),
  body('permissions').optional().isObject(),
  body('isActive').optional().isBoolean()
], validateExpress, userController.updateUser);

// Update only user status (isActive)
router.patch('/:id/status', authenticateToken, requireAdmin, [
  param('id').isMongoId(),
  body('isActive').isBoolean()
], validateExpress, userController.updateUserStatus);

// Archive staff user
router.patch('/:id/archive', authenticateToken, requireAdmin, [
  param('id').isMongoId()
], validateExpress, userController.archiveUser);

// Restore archived staff user
router.patch('/:id/restore', authenticateToken, requireAdmin, [
  param('id').isMongoId()
], validateExpress, userController.restoreUser);

// Delete staff user (kept as archive for existing callers)
router.delete('/:id', authenticateToken, requireAdmin, [
  param('id').isMongoId()
], validateExpress, userController.deleteUser);

module.exports = router;
