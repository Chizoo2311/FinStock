const express = require('express');
const { validateReportPermissions } = require('../utils/reportPermissions');
const { body, param } = require('express-validator');
const router = express.Router();
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateExpress } = require('../middleware/validation');
const userController = require('../controllers/userController');
const { isStrongPassword } = require('../controllers/authController');

// Get all users
router.get('/', authenticateToken, requirePermission('userManagement'), userController.getAllUsers);

// Get archived staff users
router.get('/archived', authenticateToken, requirePermission('userManagement'), userController.getArchivedUsers);

// Create user
router.post('/', authenticateToken, requirePermission('userManagement'), [
  body('fullName').trim().notEmpty().matches(/^[A-Za-z\s]+$/).isLength({ max: 129 }),
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('role').isIn(['employee', 'staff']),
  body('customRoleName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 64 }),
  body('ownerContactNumber').optional().trim().matches(/^\d{0,11}$/).withMessage('Phone number must contain digits only and be 11 digits or less'),
  body('phone').optional().trim().matches(/^\d{0,11}$/).withMessage('Phone number must contain digits only and be 11 digits or less'),
  body('password')
    .isLength({ min: 8, max: 128 })
    .custom(isStrongPassword)
    .withMessage('Use a non-common password with 8+ characters, upper, lower, number and symbol; maximum 72 UTF-8 bytes'),
  body('permissions').optional().isObject().custom(validateReportPermissions)
], validateExpress, userController.createUser);

// Update user
router.put('/:id', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId(),
  body('fullName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 129 }),
  body('email').optional().trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('role').optional().isIn(['employee', 'staff']),
  body('customRoleName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 64 }),
  body('ownerContactNumber').optional().trim().matches(/^\d{0,11}$/).withMessage('Phone number must contain digits only and be 11 digits or less'),
  body('phone').optional().trim().matches(/^\d{0,11}$/).withMessage('Phone number must contain digits only and be 11 digits or less'),
  body('permissions').optional().isObject().custom(validateReportPermissions),
  body('isActive').optional().isBoolean()
], validateExpress, userController.updateUser);

// Update only user status (isActive)
router.patch('/:id/status', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId(),
  body('isActive').isBoolean()
], validateExpress, userController.updateUserStatus);

// Archive staff user
router.patch('/:id/archive', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId()
], validateExpress, userController.archiveUser);

// Restore archived staff user
router.patch('/:id/restore', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId()
], validateExpress, userController.restoreUser);

// Delete staff user (kept as archive for existing callers)
router.delete('/:id', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId()
], validateExpress, userController.deleteUser);

module.exports = router;
