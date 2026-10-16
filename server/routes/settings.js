const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { authenticateToken, requireAnyPermission } = require('../middleware/auth');
const { validateBody } = require('../middleware/validation');
const settingsController = require('../controllers/settingsController');
const router = express.Router();
router.use(authenticateToken);
router.delete('/archive/:type/:id', requireAnyPermission(['settingsArchive', 'settings']), require('../controllers/archiveController').deleteArchivedRecord);

const requireBusinessSettingsAccess = requireAnyPermission([
  'settings',
  'settingsCompanyInformation',
  'settingsBranding'
]);

const lettersAndSpacesRegex = /^[A-Za-z\s]+$/;
const digitsOnlyRegex = /^\d+$/;
const noWhitespaceRegex = /^\S+$/;
const emailSchema = z.string().email();

const optionalTrimmedString = () =>
  z.string().trim();

const companySchema = z.object({
  businessName: optionalTrimmedString()
    .max(100, 'Business Name must be 100 characters or less.')
    .refine((value) => value === '' || lettersAndSpacesRegex.test(value), 'Business Name must contain letters and spaces only.'),
  businessType: optionalTrimmedString()
    .max(100, 'Business Type/Industry must be 100 characters or less.')
    .refine((value) => value === '' || lettersAndSpacesRegex.test(value), 'Business Type/Industry must contain letters and spaces only.'),
  businessAddress: optionalTrimmedString()
    .max(100, 'Business Address must be 100 characters or less.'),
  contactNumber: z.string()
    .max(11, 'Business Contact Number must be 11 digits.')
    .refine((value) => value === '' || noWhitespaceRegex.test(value), 'Business Contact Number must not contain spaces.')
    .refine((value) => value === '' || digitsOnlyRegex.test(value), 'Business Contact Number must contain numbers only.')
    .refine((value) => value === '' || value.length === 11, 'Business Contact Number must be 11 digits.'),
  businessEmail: z.string()
    .max(64, 'Business Email must be 64 characters or less.')
    .refine((value) => value === '' || noWhitespaceRegex.test(value), 'Business Email must not contain spaces.')
    .refine((value) => value === '' || emailSchema.safeParse(value).success, 'Business Email must be a valid email address.'),
  // Philippine TIN: 9 digits, optionally followed by a 3 to 5 digit branch code, written with dashes.
  tin: z.string().trim().max(20)
    .refine((value) => value === '' || /^\d{3}-\d{3}-\d{3}(-\d{3,5})?$/.test(value), 'TIN must look like 123-456-789-000.')
    .optional(),
  address: optionalTrimmedString().optional(),
  phone: z.string().optional(),
  email: z.string().optional()
}).passthrough();

const settingsUpdateSchema = z.object({
  company: companySchema.optional(),
  branding: z.object({
    logoUrl: z.string().optional()
  }).passthrough().optional()
}).passthrough();
const settingsWriteLimiter = rateLimit({
  windowMs: Number(process.env.SETTINGS_RATE_LIMIT_WINDOW_MS || 60 * 1000),
  max: Number(process.env.SETTINGS_RATE_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many settings update attempts. Please try again later.' }
});

// ===== ROUTES =====

// Printed at the top of receipts, so anyone signed in to the business may read it, including cashiers.
router.get('/receipt-header', settingsController.getReceiptHeader);
router.get('/', requireBusinessSettingsAccess, settingsController.getSettings);
router.post('/edit-access/request-otp', requireBusinessSettingsAccess, settingsWriteLimiter, settingsController.requestSettingsEditOtp);
router.post('/edit-access/verify-otp', requireBusinessSettingsAccess, settingsWriteLimiter, validateBody(z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code.')
})), settingsController.verifySettingsEditOtp);
router.put(
  '/',
  requireBusinessSettingsAccess,
  settingsWriteLimiter,
  settingsController.requireSettingsEditToken,
  validateBody(settingsUpdateSchema),
  settingsController.updateSettings
);

module.exports = router;
