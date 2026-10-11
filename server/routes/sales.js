const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { authenticateToken, requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const { validateInternalServiceToken } = require('../middleware/internalServiceAuth');
const salesController = require('../controllers/salesController');
const replacementController = require('../controllers/replacementController');
const router = express.Router();
router.use(authenticateToken);
router.use('/replacements', require('./replacements'));
router.get('/purchase-orders', requireAnyPermission(['transactions']), require('../controllers/supplierPaymentController').transactions);
router.get('/inventory-replacement-history', requireAnyPermission(['inventoryStatus']), salesController.getInventoryReplacementHistory);


const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const saleItemSchema = z.object({
  productId: z.string().optional(),
  product: z.string().optional(),
  _id: z.string().optional(),
  quantity: z.number().int().positive().max(99999)
});

const discountSnapshotSchema = z.object({
  type: z.enum(['amount', 'percent']),
  value: z.number().min(0)
});

const discountEventSchema = z.object({
  action: z.enum(['applied', 'edited', 'removed']),
  previous: discountSnapshotSchema.nullable().optional(),
  next: discountSnapshotSchema.nullable().optional(),
  reason: z.string().max(80).optional()
});

const saleCreateSchema = z.object({
  offlineCatalog: z.string().max(2000000).optional(),
  offlineOccurredAt: z.string().datetime().optional(),
  offlineTotal: z.number().finite().min(0).optional(),
  clientRequestId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  items: z.array(saleItemSchema).min(1).max(200),
  customerName: z.string().trim().max(120).optional(),
  customerEmail: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      return typeof value === 'string' ? value.trim() : value;
    },
    z.string().email().optional()
  ),
  customerPhone: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      return typeof value === 'string' ? value.trim() : value;
    },
    z.string().regex(/^\d+$/, 'Customer contact number must contain digits only').max(11, 'Customer contact number must be 11 digits or less').optional()
  ),
  customerAddress: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      return typeof value === 'string' ? value.trim() : value;
    },
    z.string().max(160).optional()
  ),
  deliveryDate: z.string().trim().max(40).refine((value) => !value || !Number.isNaN(Date.parse(value)), 'Invalid delivery date').optional(),
  taxRate: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value;
      }
      return value;
    },
    z.number().min(0).max(1000000).optional()
  ),
  deliveryFee: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value;
      }
      return value;
    },
    z.number().min(0).max(1000000).optional()
  ),
  amountTendered: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value;
      }
      return value;
    },
    z.number().optional()
  ),
  changeAmount: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value;
      }
      return value;
    },
    z.number().optional()
  ),
  paymentMethod: z.enum(['Cash', 'GCash', 'Card', 'Bank Transfer', 'Other']).optional(),
  discountType: z.enum(['amount', 'percent']).optional(),
  discountValue: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : value;
      }
      return value;
    },
    z.number().optional()
  ),
  discountEvents: z.array(discountEventSchema).max(20).optional(),
  notes: z.string().trim().max(500).optional()
});

const saleReturnSchema = z.object({
  reason: z.string().trim().max(200, 'Return reason must be 200 characters or less').optional(),
  customerRemarks: z.string().trim().max(500).optional(),
  proofOfPurchaseVerified: z.boolean().optional(),
  verificationMethod: z.enum(['Original Receipt Presented', 'System Transaction Record']).optional(),
  assessmentCondition: z.string().trim().max(120).optional(),
  assessmentFindings: z.string().trim().max(500).optional(),
  overrideReason: z.string().trim().max(300).optional(),
  rejectionReason: z.string().trim().max(300).optional(),
  cancellationReason: z.string().trim().max(300).optional(),
  returnedItemDisposition: z.enum(['Defective', 'Damaged', 'Non-Sellable', 'For Supplier Return', 'For Inspection', 'Sellable / Returned to Stock']).optional(),
  replacementItems: z.array(z.object({
    productId: z.string().optional(),
    product: z.string().optional(),
    _id: z.string().optional(),
    originalLineIndex: z.number().int().nonnegative().optional(),
    name: z.string().optional(),
    productName: z.string().optional(),
    sku: z.string().optional(),
    price: z.number().optional(),
    quantity: z.number().int().nonnegative(),
    total: z.number().optional()
  })).optional(),
  issuedReplacementItems: z.array(z.object({
    productId: z.string().optional(),
    product: z.string().optional(),
    _id: z.string().optional(),
    name: z.string().optional(),
    productName: z.string().optional(),
    sku: z.string().optional(),
    price: z.number().optional(),
    quantity: z.number().int().positive().max(99999),
    total: z.number().optional()
  })).optional()
});

const saleEmailReceiptSchema = z.object({
  email: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      return typeof value === 'string' ? value.trim() : value;
    },
    z.string().email().optional()
  )
});

const salesQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional()
});


const transactionWriteLimiter = rateLimit({
  windowMs: Number(process.env.SALES_WRITE_RATE_LIMIT_WINDOW_MS || 60 * 1000),
  max: Number(process.env.SALES_WRITE_RATE_LIMIT_MAX || 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many sales write requests. Please try again later.' }
});

// ===== ROUTES =====

const requireDiscountPermission = (req, res, next) => {
  const hasDiscount = Number(req.body?.discountValue || 0) > 0;
  const hasDiscountHistory = Array.isArray(req.body?.discountEvents) && req.body.discountEvents.length > 0;
  if (!hasDiscount && !hasDiscountHistory) return next();
  if (req.user?.role === 'admin' || req.user?.role === 'owner') return next();
  if (req.user?.permissions?.applySaleDiscount) return next();
  return res.status(403).json({ message: 'Apply Sale Discount permission is required.' });
};



// COMPLETE sale route (before /:id to prevent routing conflicts)
router.get('/offline-catalog', requireAnyPermission(['pointOfSale']), salesController.getOfflineCatalog);
router.post('/complete', requireAnyPermission(['pointOfSale', 'transactions']), requireDiscountPermission, transactionWriteLimiter, validateBody(saleCreateSchema), salesController.completeSale);

// ID-based routes (/:id patterns)
router.get('/', requireAnyPermission(['salesReports', 'transactions']), validateQuery(salesQuerySchema), salesController.getAllSales);
router.get('/:id', requireAnyPermission(['salesReports', 'transactions']), validateParams(objectIdParam), salesController.getSale);
router.post('/:id/email-receipt', requireAnyPermission(['transactions', 'pointOfSale']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleEmailReceiptSchema), salesController.emailSaleReceipt);
// Stale clients are explicitly directed to the line-level replacement resource.
// Keeping these guards avoids two writable replacement systems.
router.post('/:id/return-request', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return-assess', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return-approve', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return-reject', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return-cancel', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return-complete', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);
router.post('/:id/return', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, replacementController.retired);

module.exports = router;
