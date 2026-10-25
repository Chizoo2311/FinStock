const { PH_MOBILE_MESSAGE, isBlankOrPhilippineMobile } = require('../utils/phone');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const controller = require('../controllers/replacementController');

const router = express.Router();
router.use((req, res, next) => requireAnyPermission(
  req.method === 'GET' && req.path === '/' ? ['returnsRefunds', 'salesReports'] : ['returnsRefunds']
)(req, res, next));
const replacementWriteLimiter = rateLimit({
  windowMs: Number(process.env.SALES_WRITE_RATE_LIMIT_WINDOW_MS || 60 * 1000),
  max: Number(process.env.SALES_WRITE_RATE_LIMIT_MAX || 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many replacement write requests. Please try again later.' }
});

const id = z.string().regex(/^[0-9a-fA-F]{24}$/);
const deliveryContact = {
  deliveryAddress: z.string().trim().max(300).optional(),
  deliveryContactPerson: z.string().trim().max(120).optional(),
  deliveryContactNumber: z.string().trim().refine(isBlankOrPhilippineMobile, `Contact number ${PH_MOBILE_MESSAGE}`).optional()
};
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
  (value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value,
  'Enter a valid calendar date'
);
const params = z.object({ id });
const replacementRequest = z.object({
  clientRequestId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  saleId: id,
  issueReportedDate: date,
  verificationMethod: z.enum(['Original Receipt Presented', 'Verified Through System Record']),
  customerNotes: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    originalLineIndex: z.number().int().nonnegative(),
    quantity: z.number().int().positive(),
    reason: z.string().max(100),
    remarks: z.string().trim().max(500).optional(),
    resolution: z.enum(['same', 'exchange', 'shortage']),
    exchangeProduct: id.optional(),
    exchangeQuantity: z.number().int().positive().optional()
  }).strict()).min(1).max(100)
}).strict();

router.get('/transactions', validateQuery(z.object({
  search: z.string().max(100).optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  reportedDate: date.optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(1900).max(2200).optional(),
  quick: z.enum(['today', 'yesterday', 'last-7', 'this-week', 'this-month', 'last-month']).optional(),
  sort: z.enum(['newest', 'oldest']).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional()
})), controller.findTransactions);
router.get('/transactions/:id', validateParams(params), controller.transactionItems);
router.get('/products', validateQuery(z.object({ search: z.string().max(100).optional() })), controller.products);
router.post('/preview', validateBody(replacementRequest), controller.preview);
router.post('/', replacementWriteLimiter, validateBody(replacementRequest), controller.create);
router.get('/', validateQuery(z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(['Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled']).optional()
})), controller.list);
router.get('/:id', validateParams(params), controller.get);
router.post('/:id/approve', replacementWriteLimiter, validateParams(params), validateBody(z.object({ approvalRemarks: z.string().trim().max(500).optional() }).strict()), controller.approve);
router.post('/:id/reject', replacementWriteLimiter, validateParams(params), validateBody(z.object({ rejectionReason: z.string().trim().min(1).max(500) }).strict()), controller.reject);
router.post('/:id/schedule', replacementWriteLimiter, validateParams(params), validateBody(z.object({
  fulfillmentMethod: z.enum(['Release Now', 'Customer Pickup', 'Delivery']),
  scheduledDeliveryDate: date.optional(),
  deliveryNotes: z.string().trim().max(500).optional(),
  ...deliveryContact
}).strict()), controller.schedule);

// Kept only as an explicit guard for stale clients. Exchange money is generated
// by completion and never entered through a separate cash-adjustment step.
router.post('/:id/settle', replacementWriteLimiter, validateParams(params), controller.retiredSettlement);
router.post('/:id/complete', replacementWriteLimiter, validateParams(params), validateBody(z.object({
  fulfillmentMethod: z.enum(['Release Now', 'Customer Pickup', 'Delivery']).optional(),
  scheduledDeliveryDate: date.optional(),
  deliveryNotes: z.string().trim().max(500).optional(),
  ...deliveryContact,
  settlementMethod: z.literal('Cash').optional(),
  returns: z.array(z.object({
    originalLineIndex: z.number().int().nonnegative(),
    physicalReturn: z.boolean(),
    handling: z.enum([
      'Return to Sellable Stock',
      'Defective — Do Not Return to Sellable Stock',
      'Damaged — Do Not Return to Sellable Stock',
      'Broken — Do Not Return to Sellable Stock',
      'For Supplier Return',
      'Other'
    ]).optional(),
    remarks: z.string().trim().max(500).optional()
  }).strict()).max(100).default([])
}).strict()), controller.complete);

module.exports = router;
module.exports._test = { replacementRequest };
