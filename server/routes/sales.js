const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { authenticateToken, requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const { validateInternalServiceToken } = require('../middleware/internalServiceAuth');
const salesController = require('../controllers/salesController');
const router = express.Router();
router.use(authenticateToken);


const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const saleItemSchema = z.object({
  productId: z.string().optional(),
  product: z.string().optional(),
  _id: z.string().optional(),
  quantity: z.number().int().positive()
});

const saleCreateSchema = z.object({
  items: z.array(saleItemSchema).min(1),
  customerName: z.string().optional(),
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
    z.string().regex(/^\d+$/, 'Customer contact number must contain digits only').max(15).optional()
  ),
  customerAddress: z.preprocess(
    (value) => {
      if (value === '' || value === null || value === undefined) return undefined;
      return typeof value === 'string' ? value.trim() : value;
    },
    z.string().max(160).optional()
  ),
  paymentMethod: z.string().optional(),
  deliveryDate: z.string().optional(),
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
    z.number().min(0).optional()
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
    z.number().min(0).optional()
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
  notes: z.string().optional()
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
    quantity: z.number().int().positive(),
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
  payment: z.string().optional(),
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



// COMPLETE sale route (before /:id to prevent routing conflicts)
router.post('/complete', requireAnyPermission(['pointOfSale', 'transactions']), transactionWriteLimiter, validateBody(saleCreateSchema), salesController.completeSale);

// ID-based routes (/:id patterns)
router.get('/', requireAnyPermission(['salesReports', 'transactions']), validateQuery(salesQuerySchema), salesController.getAllSales);
router.get('/:id', requireAnyPermission(['salesReports', 'transactions']), validateParams(objectIdParam), salesController.getSale);
router.post('/:id/email-receipt', requireAnyPermission(['transactions', 'pointOfSale']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleEmailReceiptSchema), salesController.emailSaleReceipt);
// Return workflow: request -> approve -> complete
router.post('/:id/return-request', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.requestSaleReturn);
router.post('/:id/return-assess', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.assessSaleReturn);
router.post('/:id/return-approve', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.approveSaleReturn);
router.post('/:id/return-reject', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.rejectSaleReturn);
router.post('/:id/return-cancel', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.cancelSaleReturn);
router.post('/:id/return-complete', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.processSaleReturn);
// Legacy single-step return endpoint (maps to complete)
router.post('/:id/return', requireAnyPermission(['returnsRefunds']), transactionWriteLimiter, validateParams(objectIdParam), validateBody(saleReturnSchema), salesController.processSaleReturn);

module.exports = router;
