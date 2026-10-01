const express = require('express');
const { body, query, param } = require('express-validator');
const router = express.Router();
const { authThrottle } = require('../middleware/authThrottle');
const { authenticateToken } = require('../middleware/auth');
const { validateExpress } = require('../middleware/validation');
const authController = require('../controllers/authController');
const trustedDeviceController = require('../controllers/trustedDeviceController');
const PHONE_REGEX = /^\d{1,15}$/;
const FULL_NAME_REGEX = /^[A-Za-z\s]+$/;

// Register
router.post('/register', [
  body('inviteToken').trim().isLength({ min: 32, max: 256 }),
  body('businessName').trim().notEmpty().isLength({ max: 100 }),
  body('businessType').trim().notEmpty().isLength({ max: 100 }),
  body('businessAddress').trim().notEmpty().isLength({ max: 200 }),
  body('contactNumber').trim().notEmpty().matches(PHONE_REGEX).withMessage('Business contact number must contain digits only and be 15 characters or less'),
  body('businessEmail').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('fullName').trim().notEmpty().isLength({ max: 100 }).matches(FULL_NAME_REGEX).withMessage('Full name must contain letters and spaces only'),
  body('ownerContactNumber').trim().notEmpty().matches(PHONE_REGEX).withMessage('Contact number must contain digits only and be 15 characters or less'),
  body('ownerEmailAddress').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('password')
    .isLength({ min: 8, max: 128 })
    .custom(authController.isStrongPassword)
    .withMessage('Use a non-common password with 8+ characters, upper, lower, number and symbol; maximum 72 UTF-8 bytes'),
  body('confirmPassword').custom((value, { req }) => value === req.body.password)
], validateExpress, authController.register);

router.get('/register-invite/validate', query('token').isString().bail().trim().isLength({ min: 32, max: 256 }), validateExpress, authController.validateRegistrationInvite);

// Login
router.post('/login', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('password').isLength({ min: 6, max: 128 }),
  body('role').optional().isIn(['owner', 'admin', 'employee', 'staff'])
], validateExpress, authThrottle('login', 10), authController.login);

// Request Email OTP
router.post('/request-email-otp', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 })
], validateExpress, authThrottle('send-code', 5), authController.requestEmailOtp);

// Request Login OTP
router.post('/request-login-otp', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 })
], validateExpress, authThrottle('send-code', 5), authController.requestLoginOtp);

// Verify Login OTP
router.post('/verify-login-otp', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('otp').trim().isLength({ min: 6, max: 6 }).isNumeric(),
  body('role').optional().isString().isLength({ max: 32 }),
  body('trustDevice').optional().custom((value) => typeof value === 'boolean'),
  body('requestKey').optional().isString().matches(/^[A-Za-z0-9_-]{16,128}$/),
  body('requestKey').if(body('trustDevice').equals('true')).notEmpty()
], validateExpress, authThrottle('verify-code', 10), authController.verifyLoginOtp);

// Verify Email OTP
router.post('/verify-email-otp', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('otp').trim().isLength({ min: 6, max: 6 }).isNumeric()
], validateExpress, authThrottle('verify-code', 10), authController.verifyEmailOtp);

// Get Profile
router.get('/profile', authenticateToken, authController.getProfile);

const activeSessions = require('../controllers/activeSessionController');
router.get('/sessions', authenticateToken, activeSessions.list);
router.delete('/sessions/:id', authenticateToken, param('id').custom(value => value === 'all' || /^[a-f0-9]{24}$/i.test(value)), validateExpress, activeSessions.revoke);
router.get('/trusted-devices', authenticateToken, trustedDeviceController.list);
router.delete('/trusted-devices/:id', authenticateToken, param('id').isMongoId(), validateExpress, trustedDeviceController.remove);

// Update Profile
router.put('/profile', authenticateToken, [
  body('currentPassword').optional().isString().isLength({ max: 128 }),
  body('businessName').optional().trim().isLength({ max: 100 }),
  body('businessType').optional().trim().isLength({ max: 100 }),
  body('businessAddress').optional().trim().isLength({ max: 200 }),
  body('contactNumber').optional().trim().isLength({ max: 30 }),
  body('businessEmail').optional().trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body('fullName').optional().trim().isLength({ max: 100 }),
  body('ownerContactNumber').optional().trim().isLength({ max: 30 }),
  body('ownerEmailAddress').optional().trim().isEmail().normalizeEmail().isLength({ max: 254 }),
  body().custom((value, { req }) => {
    const profileUpdateFields = [
      'businessName', 'businessType', 'businessAddress', 'contactNumber',
      'businessEmail', 'fullName', 'ownerContactNumber', 'ownerEmailAddress', 'currentPassword'
    ];
    const keys = Object.keys(req.body || {});
    const invalid = keys.filter((key) => !profileUpdateFields.includes(key));
    if (invalid.length) {
      throw new Error(`Invalid fields: ${invalid.join(', ')}`);
    }
    return true;
  })
], validateExpress, authController.updateProfile);

// Change Password
router.post('/change-password', authenticateToken, [
  body('currentPassword').isLength({ min: 6, max: 128 }),
  body('newPassword')
    .isLength({ min: 8, max: 128 })
    .custom(authController.isStrongPassword)
    .withMessage('Use a non-common password with 8+ characters, upper, lower, number and symbol; maximum 72 UTF-8 bytes')
], validateExpress, authThrottle('change-password', 10), authController.changePassword);

// Logout
router.post('/logout', authenticateToken, authController.logout);

// Forgot Password
router.post('/forgot-password', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 64 })
], validateExpress, authThrottle('send-code', 5), authController.forgotPassword);

// Verify OTP
router.post('/verify-otp', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('otp').trim().isLength({ min: 6, max: 6 }).isNumeric()
], validateExpress, authThrottle('verify-code', 10), authController.verifyOtp);

// Reset Password
router.post('/reset-password', [
  body('email').trim().isEmail().normalizeEmail().isLength({ max: 64 }),
  body('newPassword')
    .isLength({ min: 8, max: 128 })
    .custom(authController.isStrongPassword)
    .withMessage('Use a non-common password with 8+ characters, upper, lower, number and symbol; maximum 72 UTF-8 bytes')
], validateExpress, authController.resetPassword);

module.exports = router;
