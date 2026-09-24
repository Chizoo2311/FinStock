const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission, requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const productController = require('../controllers/productController');
const router = express.Router();
router.use(authenticateToken);

const requireProductReadAccess = requireAnyPermission(['productCatalog', 'pointOfSale', 'transactions', 'inventoryStatus', 'stockManagement', 'inventoryReports', 'salesReports', 'supplyProcurement']);

const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const categoryParam = z.object({
  category: z.string().trim().min(1).max(64)
});

const listQuerySchema = z.object({
  category: z.string().trim().max(64).optional(),
  status: z.string().trim().max(32).optional(),
  search: z.string().trim().max(100).optional()
});

const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(64),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim()
    .max(4 * Math.ceil(5 * 1024 * 1024 / 3) + 256, 'Category image must be 5MB or less.')
    .refine((image) => !image || Buffer.byteLength(image.slice(image.indexOf(',') + 1), 'base64') <= 5 * 1024 * 1024,
      'Category image must be 5MB or less.')
    .optional(),
  type: z.string().trim().max(32).optional()
});

const productImageSchema = z.string().trim()
  .max(4 * Math.ceil(5 * 1024 * 1024 / 3) + 256, 'Product image must be 5MB or less.')
  .refine((image) => !image.includes(';base64,') || Buffer.byteLength(image.slice(image.indexOf(',') + 1), 'base64') <= 5 * 1024 * 1024,
    'Product image must be 5MB or less.');

const productVariantSchema = z.object({
  name: z.string().trim().min(1).max(80),
  sku: z.string().trim().min(1).max(80),
  price: z.number().finite().nonnegative().max(100000000)
}).strict();

const productSupplierSchema = z.union([
  z.string().trim().min(1).max(64),
  z.object({
    supplierId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),
    name: z.string().trim().min(1).max(64),
    contact: z.string().trim().max(64).optional(),
    supplierContact: z.string().trim().max(64).optional(),
    phone: z.string().trim().max(30).optional(),
    supplierPhone: z.string().trim().max(30).optional(),
    cost: z.number().finite().nonnegative().max(100000000).optional()
  }).strict()
]);

const productCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
  category: z.string().trim().max(64).optional(),
  subcategory: z.string().trim().max(64).optional(),
  brand: z.string().trim().max(64).optional(),
  size: z.string().trim().max(64).optional(),
  weight: z.string().trim().max(64).optional(),
  material: z.string().trim().max(64).optional(),
  color: z.string().trim().max(64).optional(),
  sku: z.string().trim().min(1).max(80),
  barcode: z.string().trim().max(80).optional(),
  cost: z.number().finite().nonnegative().max(100000000),
  price: z.number().finite().nonnegative().max(100000000),
  stock: z.number().finite().int().min(0).max(100000000).optional(),
  reorderLevel: z.number().finite().int().nonnegative().max(100000000).optional(),
  reorderQuantity: z.number().finite().int().nonnegative().max(100000000).optional(),
  condition: z.enum(['New', 'Damaged', 'Returned']).optional(),
  discount: z.number().finite().min(0).max(100).optional(),
  variants: z.array(productVariantSchema).max(100).optional(),
  supplierName: z.string().trim().max(64).optional(),
  supplierContact: z.string().trim().max(64).optional(),
  supplierPhone: z.string().trim().max(30).optional(),
  suppliers: z.array(productSupplierSchema).max(100).optional(),
  batchNumber: z.string().trim().max(80).optional(),
  expiryDate: z.string().trim().max(40).optional(),
  productImages: z.array(productImageSchema).max(10).optional()
});

const productUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.string().trim().max(64).optional(),
  subcategory: z.string().trim().max(64).optional(),
  brand: z.string().trim().max(64).optional(),
  size: z.string().trim().max(64).optional(),
  weight: z.string().trim().max(64).optional(),
  material: z.string().trim().max(64).optional(),
  color: z.string().trim().max(64).optional(),
  sku: z.string().trim().min(1).max(80).optional(),
  barcode: z.string().trim().max(80).optional(),
  cost: z.number().finite().nonnegative().max(100000000).optional(),
  price: z.number().finite().nonnegative().max(100000000).optional(),
  stock: z.number().finite().int().min(0).max(100000000).optional(),
  reorderLevel: z.number().finite().int().nonnegative().max(100000000).optional(),
  reorderQuantity: z.number().finite().int().nonnegative().max(100000000).optional(),
  condition: z.enum(['New', 'Damaged', 'Returned']).optional(),
  discount: z.number().finite().min(0).max(100).optional(),
  variants: z.array(productVariantSchema).max(100).optional(),
  supplierName: z.string().trim().max(64).optional(),
  supplierContact: z.string().trim().max(64).optional(),
  supplierPhone: z.string().trim().max(30).optional(),
  suppliers: z.array(productSupplierSchema).max(100).optional(),
  batchNumber: z.string().trim().max(80).optional(),
  expiryDate: z.string().trim().max(40).optional(),
  productImages: z.array(productImageSchema).max(10).optional()
});

// ===== ROUTES =====

// GET saved product categories
router.get('/categories', requireProductReadAccess, productController.getAllCategories);

// CREATE saved product category
router.post('/categories', requirePermission('productCatalog'), validateBody(categoryCreateSchema), productController.createCategory);

// UPDATE saved product category
router.put('/categories/:id', requirePermission('productCatalog'), validateParams(objectIdParam), validateBody(categoryCreateSchema), productController.updateCategory);

// DELETE saved product category
router.delete('/categories/:id', requirePermission('productCatalog'), validateParams(objectIdParam), productController.deleteCategory);
// GET all products
router.get('/', requireProductReadAccess, validateQuery(listQuerySchema), productController.getAllProducts);

// GET archived products
router.get('/archived', requirePermission('productCatalog'), validateQuery(listQuerySchema), productController.getArchivedProducts);

// GET single product
router.get('/:id', requireProductReadAccess, validateParams(objectIdParam), productController.getProduct);

// CREATE product
router.post('/', requirePermission('productCatalog'), validateBody(productCreateSchema), productController.createProduct);

// UPDATE product
router.put('/:id', requirePermission('productCatalog'), validateParams(objectIdParam), validateBody(productUpdateSchema), productController.updateProduct);

// ARCHIVE product
router.patch('/:id/archive', requirePermission('productCatalog'), validateParams(objectIdParam), productController.archiveProduct);

// RESTORE archived product
router.patch('/:id/restore', requirePermission('productCatalog'), validateParams(objectIdParam), productController.restoreProduct);

// DELETE product
router.delete('/:id', requirePermission('productCatalog'), validateParams(objectIdParam), productController.deleteProduct);

// GET products by category
router.get('/category/:category', requireProductReadAccess, validateParams(categoryParam), productController.getProductsByCategory);

// GET low stock products
router.get('/stock/low', requireProductReadAccess, productController.getLowStockProducts);

// GET out of stock products
router.get('/stock/out', requireProductReadAccess, productController.getOutOfStockProducts);

module.exports = router;
