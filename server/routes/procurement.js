const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateParams } = require('../middleware/validation');
const procurementController = require('../controllers/procurementController');
const supplierPayments = require('../controllers/supplierPaymentController');

const router = express.Router();
router.use(authenticateToken, requirePermission('supplyProcurement'));

const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const poCreateSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  supplier: z.string().min(1),
  paymentArrangement: z.enum(['Pay Now', 'Pay Upon Receiving']).optional(),
  supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  items: z.number().int().positive().optional(),
  total: z.number().nonnegative().optional(),
  itemDetails: z.array(z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    productName: z.string().min(1).optional(),
    sku: z.string().optional(),
    quantity: z.number().int().positive(),
    unitCost: z.number().nonnegative().optional()
  })).min(1),
  expectedDelivery: z.string().optional(),
  notes: z.string().max(500).optional(),
  status: z.string().optional(),
  poNumber: z.string().optional()
});

const poUpdateSchema = z.object({
  expectedDelivery: z.string().optional(),
  notes: z.string().max(500).optional(),
  status: z.literal('Cancelled').optional()
}).strict().refine((value) => Object.keys(value).length > 0, 'No changes supplied');

const receivingSchema = z.object({
  recordFullPayment: z.boolean().optional(),
  clientRequestId: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  poNumber: z.string().min(1),
  receivedDate: z.string().min(1),
  receivedBy: z.string().optional(), // Legacy clients only; the authenticated full name is authoritative.
  items: z.number().int().positive(),
  receivedItems: z.array(z.object({
    productId: z.string().min(1),
    productName: z.string().min(1),
    sku: z.string().optional(),
    orderedQty: z.number().int().nonnegative().optional(),
    receivedQty: z.number().int().positive()
  })).optional(),
  supplierDocumentReference: z.string().max(100).optional(),
  notes: z.string().max(200).optional()
});

// ===== ROUTES =====

// Purchase Orders
router.get('/purchase-orders', procurementController.getAllPurchaseOrders);
router.get('/purchase-orders/archived', procurementController.getArchivedPurchaseOrders);
router.post('/purchase-orders', validateBody(poCreateSchema), procurementController.createPurchaseOrder);
router.patch('/purchase-orders/:id', validateParams(objectIdParam), validateBody(poUpdateSchema), procurementController.updatePurchaseOrder);
router.delete('/purchase-orders/:id', validateParams(objectIdParam), procurementController.deletePurchaseOrder);
router.patch('/purchase-orders/:id/restore', validateParams(objectIdParam), procurementController.restorePurchaseOrder);
router.get('/purchase-orders/:id/payments', validateParams(objectIdParam), supplierPayments.list);
router.post('/purchase-orders/:id/payments', requirePermission('paymentsCash'), validateParams(objectIdParam), validateBody(z.object({
  clientRequestId: z.string().trim().min(8).max(100).regex(/^[A-Za-z0-9._:-]+$/),
  amount: z.number().finite().positive().max(99999999).optional(),
  notes: z.string().trim().max(500).optional()
}).strict()), supplierPayments.create);

// Receivings
router.get('/receivings', procurementController.getAllReceivings);
router.post('/receivings', validateBody(receivingSchema), procurementController.createReceiving);

module.exports = router;
