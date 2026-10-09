const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const supplierController = require('../controllers/supplierController');
const router = express.Router();
router.use(authenticateToken, requirePermission('supplyProcurement'));

const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const listQuerySchema = z.object({
  status: z.enum(['all', 'Active', 'Inactive']).optional(),
  search: z.string().trim().max(100).optional()
});

const supplierCategorySchema = z.string().trim().min(1).max(64);

const leadTimeSchema = z.number().int().min(1).max(365).nullable().optional();

const supplierCreateSchema = z.object({
  company: z.string().trim().min(1).max(64),
  contactPerson: z.string().trim().min(1).max(64).regex(/^[A-Za-z\s]+$/, 'Contact person must contain letters and spaces only'),
  phone: z.string().trim().min(1).max(15).regex(/^\+639\d{9}$/, 'Phone number must be a valid Philippine mobile number in +639XXXXXXXXX format'),
  email: z.string().trim().email().max(254),
  address: z.string().trim().max(200).optional(),
  categories: z.array(supplierCategorySchema).max(50).optional(),
  notes: z.string().trim().max(500).optional(),
  leadTimeDays: leadTimeSchema,
  status: z.enum(['Active', 'Inactive']).optional()
});

const supplierUpdateSchema = z.object({
  company: z.string().trim().max(64).optional(),
  contactPerson: z.string().trim().max(64).regex(/^[A-Za-z\s]+$/, 'Contact person must contain letters and spaces only').optional(),
  phone: z.string().trim().max(15).regex(/^\+639\d{9}$/, 'Phone number must be a valid Philippine mobile number in +639XXXXXXXXX format').optional(),
  email: z.string().trim().email().max(254).optional(),
  address: z.string().trim().max(200).optional(),
  categories: z.array(supplierCategorySchema).max(50).optional(),
  notes: z.string().trim().max(500).optional(),
  leadTimeDays: leadTimeSchema,
  status: z.enum(['Active', 'Inactive']).optional()
});

// ===== ROUTES =====

// GET all suppliers
router.get('/', validateQuery(listQuerySchema), supplierController.getAllSuppliers);

// GET archived suppliers
router.get('/archived', supplierController.getArchivedSuppliers);

// GET single supplier
router.get('/:id', validateParams(objectIdParam), supplierController.getSupplier);

// CREATE supplier
router.post('/', validateBody(supplierCreateSchema), supplierController.createSupplier);

// UPDATE supplier
router.put('/:id', validateParams(objectIdParam), validateBody(supplierUpdateSchema), supplierController.updateSupplier);

// UPDATE supplier status
router.patch('/:id/status', validateParams(objectIdParam), validateBody(supplierUpdateSchema), supplierController.updateSupplierStatus);

// ARCHIVE supplier
router.patch('/:id/archive', validateParams(objectIdParam), supplierController.archiveSupplier);

// RESTORE supplier
router.patch('/:id/restore', validateParams(objectIdParam), supplierController.restoreSupplier);

// DELETE supplier
router.delete('/:id', validateParams(objectIdParam), supplierController.deleteSupplier);

module.exports = router;
