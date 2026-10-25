const { PH_MOBILE_MESSAGE, isBlankOrPhilippineMobile } = require('../utils/phone');
const express = require('express');
const { validateReportPermissions } = require('../utils/reportPermissions');
const { body, param } = require('express-validator');
const router = express.Router();
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateExpress } = require('../middleware/validation');
const userController = require('../controllers/userController');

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
  body('ownerContactNumber').optional().trim().custom(isBlankOrPhilippineMobile).withMessage(`Phone number ${PH_MOBILE_MESSAGE}`),
  body('phone').optional().trim().custom(isBlankOrPhilippineMobile).withMessage(`Phone number ${PH_MOBILE_MESSAGE}`),
  body('permissions').optional().isObject().custom(validateReportPermissions)
], validateExpress, userController.createUser);

// Update user
router.put('/:id', authenticateToken, requirePermission('userManagement'), [
  param('id').isMongoId(),
  body('fullName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 129 }),
  body('email').optional().trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('role').optional().isIn(['employee', 'staff']),
  body('customRoleName').optional().trim().matches(/^[A-Za-z\s]+$/).isLength({ max: 64 }),
  body('ownerContactNumber').optional().trim().custom(isBlankOrPhilippineMobile).withMessage(`Phone number ${PH_MOBILE_MESSAGE}`),
  body('phone').optional().trim().custom(isBlankOrPhilippineMobile).withMessage(`Phone number ${PH_MOBILE_MESSAGE}`),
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
