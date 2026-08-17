const express = require('express');
const { z } = require('zod');
const { authenticateToken, requirePermission, requireAnyPermission } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validation');
const productController = require('../controllers/productController');
const router = express.Router();
router.use(authenticateToken);

const requireProductReadAccess = requireAnyPermission(['productCatalog', 'pointOfSale', 'transactions']);

const objectIdParam = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/)
});

const categoryParam = z.object({
  category: z.string().min(1)
});

const listQuerySchema = z.object({
  category: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional()
});

const categoryCreateSchema = z.object({
  name: z.string().min(1).max(64),
  description: z.string().max(500).optional(),
  image: z.string().optional(),
  type: z.string().max(32).optional()
});

const productCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  brand: z.string().optional(),
  size: z.string().optional(),
  weight: z.string().optional(),
  material: z.string().optional(),
  color: z.string().optional(),
  sku: z.string().min(1),
  barcode: z.string().optional(),
  cost: z.number().nonnegative(),
  price: z.number().nonnegative(),
  stock: z.number().optional(),
  reorderLevel: z.number().nonnegative().optional(),
  reorderQuantity: z.number().nonnegative().optional(),
  condition: z.enum(['New', 'Damaged', 'Returned']).optional(),
  discount: z.number().optional(),
  variants: z.array(z.any()).optional(),
  supplierName: z.string().optional(),
  supplierContact: z.string().optional(),
  supplierPhone: z.string().optional(),
  suppliers: z.array(z.any()).optional(),
  batchNumber: z.string().optional(),
  expiryDate: z.string().optional(),
  productImages: z.array(z.any()).optional()
});

const productUpdateSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  brand: z.string().optional(),
  size: z.string().optional(),
  weight: z.string().optional(),
  material: z.string().optional(),
  color: z.string().optional(),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  cost: z.number().nonnegative().optional(),
  price: z.number().nonnegative().optional(),
  stock: z.number().optional(),
  reorderLevel: z.number().nonnegative().optional(),
  reorderQuantity: z.number().nonnegative().optional(),
  condition: z.enum(['New', 'Damaged', 'Returned']).optional(),
  discount: z.number().optional(),
  variants: z.array(z.any()).optional(),
  supplierName: z.string().optional(),
  supplierContact: z.string().optional(),
  supplierPhone: z.string().optional(),
  suppliers: z.array(z.any()).optional(),
  batchNumber: z.string().optional(),
  expiryDate: z.string().optional(),
  productImages: z.array(z.any()).optional()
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
