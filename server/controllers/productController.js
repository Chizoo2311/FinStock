const { resolveArchiveNames } = require('../utils/archiveNames');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const ProductCategory = require('../models/ProductCategory');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const { logAudit, safeAuditLog } = require('../utils/auditLog');
const { logSuspicious } = require('../utils/suspicious');
const { notifyInventoryStateChange } = require('../utils/notifications');
const { containsRegex, exactRegex } = require('../utils/querySafety');

const productStockStatus = require('../utils/productStockStatus');
const { DEFAULT_REORDER_LEVEL } = productStockStatus;
const svgToDataUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const DEFAULT_CATEGORY_IMAGE = svgToDataUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#EFF6FF"/><rect x="24" y="24" width="192" height="132" rx="18" fill="#DBEAFE"/><path d="M56 126h128" stroke="#1E3A8A" stroke-width="10" stroke-linecap="round"/><path d="M72 112l28-32 24 24 32-38 28 34" fill="none" stroke="#1E3A8A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="72" r="12" fill="#FACC15"/></svg>'
);
const DEFAULT_PRODUCT_IMAGE = svgToDataUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#F8FAFC"/><rect x="42" y="34" width="156" height="112" rx="18" fill="#E2E8F0"/><path d="M78 62h84l18 18v38a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12V74a12 12 0 0 1 12-12Z" fill="#1E3A8A"/><path d="M78 62l42 24 42-24" fill="none" stroke="#F8FAFC" stroke-width="8" stroke-linejoin="round"/><path d="M120 86v44" stroke="#F8FAFC" stroke-width="8" stroke-linecap="round"/><path d="M24 146h192" stroke="#CBD5E1" stroke-width="8" stroke-linecap="round"/></svg>'
);
const normalizeCategoryImage = (image) => String(image || '').trim() || DEFAULT_CATEGORY_IMAGE;
const normalizeProductImages = (images) => {
  const normalized = Array.isArray(images)
    ? images.map((image) => String(image || '').trim()).filter(Boolean)
    : [];
  return normalized.length ? [normalized[0]] : [DEFAULT_PRODUCT_IMAGE];
};
const withCategoryDefaults = (category) => ({
  ...category,
  image: normalizeCategoryImage(category?.image)
});
const withProductDefaults = (product) => ({
  ...product,
  // Recalculated on read so a status stored under an older rule is never shown.
  status: productStockStatus(Number(product?.stock || 0), product?.reorderLevel),
  productImages: normalizeProductImages(product?.productImages)
});

// Helper to normalize variants
const normalizeVariants = (variants) => {
  if (!Array.isArray(variants)) return [];
  return variants
    .filter((variant) => {
      if (!variant) return false;
      const name = String(variant.name || '').trim();
      const sku = String(variant.sku || '').trim();
      const price = variant.price;
      return name && sku && price !== undefined && price !== null && price !== '';
    })
    .map((variant) => ({
      name: String(variant.name || '').trim(),
      sku: String(variant.sku || '').trim(),
      price: parseFloat(variant.price) || 0
    }));
};

const normalizeSuppliers = (suppliers) => {
  if (!Array.isArray(suppliers)) return [];
  return suppliers
    .map((supplier) => {
      if (typeof supplier === 'string') {
        const name = supplier.trim();
        return name ? { supplierId: null, name, contact: '', phone: '', cost: 0 } : null;
      }

      if (!supplier || typeof supplier !== 'object') return null;

      const name = String(supplier.name || '').trim();
      if (!name) return null;

      return {
        supplierId: mongoose.Types.ObjectId.isValid(supplier.supplierId)
          ? supplier.supplierId
          : null,
        name,
        contact: String(supplier.contact || supplier.supplierContact || '').trim(),
        phone: String(supplier.phone || supplier.supplierPhone || '').trim(),
        cost: Math.max(0, parseFloat(supplier.cost) || 0)
      };
    })
    .filter(Boolean);
};

const sanitizeCategoryPayload = ({ name, description, image, type }) => ({
  name: String(name || '').trim(),
  description: String(description || '').trim(),
  image: String(image || '').trim(),
  type: String(type || 'Default').trim() || 'Default'
});

const CATEGORY_NAME_REGEX = /^[A-Za-z\s]+$/;
const transactionsUnavailable = (error) => /Transaction numbers are only allowed|replica set/i.test(error?.message || '');

const getAllCategories = async (req, res, next) => {
  try {
    const categories = await ProductCategory.find({
      userId: req.user.effectiveUserId
    })
      .sort({ createdAt: -1 })
      .lean();

    const normalizedCategories = categories.map(withCategoryDefaults);

    res.json({
      success: true,
      categories: normalizedCategories,
      count: normalizedCategories.length
    });
  } catch (error) {
    next(error);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const payload = sanitizeCategoryPayload(req.body || {});
    const userId = req.user?.effectiveUserId || req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }

    if (!payload.name) {
      return res.status(400).json({ message: 'Category name is required' });
    }

    if (payload.name.length > 64) {
      return res.status(400).json({ message: 'Category name must be 64 characters or less' });
    }

    if (!CATEGORY_NAME_REGEX.test(payload.name)) {
      return res.status(400).json({ message: 'Category name must contain letters and spaces only' });
    }

    if (payload.description.length > 500) {
      return res.status(400).json({ message: 'Category description must be 500 characters or less' });
    }

    if (payload.image && !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(payload.image)) {
      return res.status(400).json({ message: 'Category image must be a valid image data URL' });
    }

    const existingCategory = await ProductCategory.findOne({
      userId,
      name: exactRegex(payload.name)
    });

    if (existingCategory) {
      return res.status(409).json({ message: 'Category already exists' });
    }

    const category = new ProductCategory({
      ...payload,
      userId
    });

    const savedCategory = await category.save();
    await safeAuditLog({
      req,
      entity: 'ProductCategory',
      action: 'Create',
      details: { category: savedCategory }
    });
    logSuspicious(req, 'sensitive_action', 'product_category_create', {
      entityId: savedCategory._id?.toString?.() || null,
      categoryName: savedCategory.name
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      category: withCategoryDefaults(savedCategory.toObject())
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category already exists' });
    }
    next(error);
  }
};

const deleteCategory = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid category ID' });
    }

    const existing = await ProductCategory.findOne({ _id: id, userId: req.user.effectiveUserId }).select('name').lean();
    if (!existing) {
      return res.status(404).json({ message: 'Category not found' });
    }
    const inUse = await Product.countDocuments({
      userId: req.user.effectiveUserId,
      category: exactRegex(existing.name),
      archiveDeletedAt: null
    });
    if (inUse > 0) {
      return res.status(409).json({
        message: `${inUse} ${inUse === 1 ? 'product uses' : 'products use'} ${existing.name}. Move ${inUse === 1 ? 'it' : 'them'} to another category first. Nothing was removed.`
      });
    }

    const category = await ProductCategory.findOneAndDelete({
      _id: id,
      userId: req.user.effectiveUserId
    });

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    await safeAuditLog({
      req,
      entity: 'ProductCategory',
      action: 'Delete',
      details: { category }
    });

    res.json({
      success: true,
      message: 'Category removed successfully'
    });
  } catch (error) {
    next(error);
  }
};

const updateCategory = async (req, res, next) => {
  let session;
  try {
    const { id } = req.params;
    const payload = sanitizeCategoryPayload(req.body || {});
    const userId = req.user?.effectiveUserId || req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid category ID' });
    }

    if (!payload.name) {
      return res.status(400).json({ message: 'Category name is required' });
    }

    if (payload.name.length > 64) {
      return res.status(400).json({ message: 'Category name must be 64 characters or less' });
    }

    if (!CATEGORY_NAME_REGEX.test(payload.name)) {
      return res.status(400).json({ message: 'Category name must contain letters and spaces only' });
    }

    if (payload.description.length > 500) {
      return res.status(400).json({ message: 'Category description must be 500 characters or less' });
    }

    if (payload.image && !/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(payload.image)) {
      return res.status(400).json({ message: 'Category image must be a valid image data URL' });
    }

    const category = await ProductCategory.findOne({
      _id: id,
      userId
    });

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    const existingCategory = await ProductCategory.findOne({
      _id: { $ne: id },
      userId,
      name: exactRegex(payload.name)
    });

    if (existingCategory) {
      return res.status(409).json({ message: 'Category already exists' });
    }

    const previousName = category.name;
    category.name = payload.name;
    category.description = payload.description;
    category.image = payload.image;
    category.type = payload.type;

    // Products and suppliers store the category by name, so a rename must reach them in the same commit.
    let savedCategory;
    let renamedProducts = 0;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      savedCategory = await category.save({ session });
      renamedProducts = 0;
      if (previousName !== payload.name) {
        const result = await Product.updateMany(
          { userId, category: exactRegex(previousName) },
          { $set: { category: payload.name, updatedAt: new Date() } },
          { session }
        );
        renamedProducts = result.modifiedCount || 0;
        await Supplier.updateMany(
          { userId, categories: previousName },
          { $set: { 'categories.$[entry]': payload.name } },
          { session, arrayFilters: [{ entry: previousName }] }
        );
      }
      await logAudit({
        req,
        session,
        entity: 'ProductCategory',
        action: 'Update',
        details: { category: savedCategory, previousName, renamedProducts }
      });
    });

    res.json({
      success: true,
      message: 'Category updated successfully',
      category: withCategoryDefaults(savedCategory.toObject()),
      renamedProducts
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category already exists' });
    }
    if (transactionsUnavailable(error)) {
      return res.status(503).json({ message: 'Safe transaction processing is unavailable. The category was not changed. Try again later.' });
    }
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// Get all products
const getAllProducts = async (req, res, next) => {
  try {
    const { category, status, search } = req.query;
    
    const filter = { userId: req.user.effectiveUserId, archived: false };

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (search) {
      const searchPattern = containsRegex(search);
      filter.$or = [
        { name: searchPattern },
        { sku: searchPattern },
        { brand: searchPattern },
        { barcode: searchPattern }
      ];
    }

    const products = await Product.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const normalizedProducts = products.map(withProductDefaults);

    res.json({
      success: true,
      products: normalizedProducts,
      count: normalizedProducts.length
    });
  } catch (error) {
    next(error);
  }
};

// Get archived products
const getArchivedProducts = async (req, res, next) => {
  try {
    const { category, search } = req.query;
    const filter = { userId: req.user.effectiveUserId, archived: true, archiveDeletedAt: null };

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (search) {
      const searchPattern = containsRegex(search);
      filter.$or = [
        { name: searchPattern },
        { sku: searchPattern },
        { category: searchPattern },
        { archivedBy: searchPattern }
      ];
    }

    const products = await Product.find(filter)
      .sort({ archivedAt: -1, updatedAt: -1 })
      .lean();

    const normalizedProducts = (await resolveArchiveNames(products, req.user.effectiveUserId)).map(withProductDefaults);
    res.json({
      success: true,
      products: normalizedProducts,
      count: normalizedProducts.length
    });
  } catch (error) {
    next(error);
  }
};

// Get single product
const getProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }

    const product = await Product.findOne({
      _id: id,
      userId: req.user.effectiveUserId
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({
      success: true,
      product: withProductDefaults(product.toObject())
    });
  } catch (error) {
    next(error);
  }
};

// Create product
const createProduct = async (req, res, next) => {
  let session;
  try {
    const {
      name,
      description,
      category,
      subcategory,
      brand,
      size,
      weight,
      material,
      color,
      sku,
      barcode,
      cost,
      price,
      stock,
      reorderLevel,
      reorderQuantity,
      condition,
      discount,
      variants,
      supplierName,
      supplierContact,
      supplierPhone,
      suppliers,
      batchNumber,
      expiryDate,
      productImages
    } = req.body;

    const userId = req.user?.effectiveUserId || req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Product name is required' });
    }

    if (!sku || !sku.trim()) {
      return res.status(400).json({ message: 'SKU is required' });
    }

    if (cost === undefined || cost === null) {
      return res.status(400).json({ message: 'Cost is required' });
    }

    if (price === undefined || price === null) {
      return res.status(400).json({ message: 'Price is required' });
    }

    if (!normalizeSuppliers(suppliers).length && !String(supplierName || '').trim()) {
      return res.status(400).json({ message: 'Select at least one supplier. The product was not added.' });
    }

    if (Number(price) < Number(cost)) {
      return res.status(400).json({ message: 'Selling price cannot be lower than cost. The product was not added.' });
    }

    const existingSku = await Product.findOne({
      sku: sku.trim().toUpperCase(),
      userId
    });

    if (existingSku) {
      return res.status(409).json({ message: 'SKU already exists for this product' });
    }

    const newProduct = new Product({
      name: name.trim(),
      description: description?.trim() || '',
      category: category || 'Other',
      subcategory: subcategory?.trim() || '',
      brand: brand?.trim() || '',
      size: size?.trim() || '',
      weight: weight?.trim() || '',
      material: material?.trim() || '',
      color: color?.trim() || '',
      sku: sku.trim().toUpperCase(),
      barcode: barcode?.trim() || '',
      cost: parseFloat(cost) || 0,
      price: parseFloat(price) || 0,
      stock: parseInt(stock) || 0,
      reorderLevel: Math.max(0, parseInt(reorderLevel) || 0),
      reorderQuantity: Math.max(0, parseInt(reorderQuantity) || 0),
      condition: ['New', 'Damaged', 'Returned'].includes(condition) ? condition : 'New',
      discount: parseFloat(discount) || 0,
      variants: normalizeVariants(variants),
      supplierName: supplierName?.trim() || '',
      supplierContact: supplierContact?.trim() || '',
      supplierPhone: supplierPhone?.trim() || '',
      suppliers: normalizeSuppliers(suppliers),
      batchNumber: batchNumber?.trim() || '',
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      productImages: normalizeProductImages(productImages),
      userId
    });

    // Opening stock is written to Stock Movement History in the same commit, so the history
    // always adds up to the stock on hand.
    let savedProduct;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      newProduct.$session(session);
      savedProduct = await newProduct.save({ session });
      if (savedProduct.stock > 0) {
        await StockMovement.create([{
          product: savedProduct._id,
          type: 'Stock In',
          quantity: savedProduct.stock,
          reason: 'Opening stock',
          notes: 'Initial stock entered when the product was added',
          performedBy: req.user?.email || 'User',
          performedByName: String(req.user?.fullName || '').trim(),
          date: new Date(),
          currentStock: savedProduct.stock,
          userId
        }], { session });
      }
      await logAudit({
        req,
        session,
        entity: 'Product',
        action: 'Create',
        details: { product: savedProduct }
      });
    });
    await notifyInventoryStateChange({ ownerId: userId, product: savedProduct, previousStatus: '' }).catch(() => null);
    logSuspicious(req, 'sensitive_action', 'product_create', {
      entityId: savedProduct._id?.toString?.() || null,
      sku: savedProduct.sku
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      product: withProductDefaults(savedProduct.toObject())
    });
  } catch (error) {
    if (error.code === 11000) {
      const dupKey = error.keyPattern?.sku ? 'sku' : error.keyValue && Object.keys(error.keyValue)[0];
      let message = 'Duplicate key error';
      if (dupKey === 'sku') message = 'SKU already exists, please use a different SKU';
      else if (dupKey === 'productId') message = 'Product identifier conflict, please try again';
      else if (dupKey) message = `${dupKey} already exists, please use a different value`;
      return res.status(409).json({ message });
    }
    if (transactionsUnavailable(error)) {
      return res.status(503).json({ message: 'Safe transaction processing is unavailable. The product was not added. Try again later.' });
    }
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// Update product
const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?.effectiveUserId || req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid user token' });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }

    const product = await Product.findOne({
      _id: id,
      userId
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const {
      name,
      description,
      category,
      subcategory,
      brand,
      size,
      weight,
      material,
      color,
      sku,
      barcode,
      cost,
      price,
      stock,
      reorderLevel,
      reorderQuantity,
      condition,
      discount,
      variants,
      supplierName,
      supplierContact,
      supplierPhone,
      suppliers,
      batchNumber,
      expiryDate,
      productImages
    } = req.body;

    if (sku && sku.trim().toUpperCase() !== product.sku) {
      const existingSku = await Product.findOne({
        sku: sku.trim().toUpperCase(),
        userId,
        _id: { $ne: id }
      });

      if (existingSku) {
        return res.status(409).json({ message: 'SKU already exists for another product' });
      }

      product.sku = sku.trim().toUpperCase();
    }

    if (name) product.name = name.trim();
    if (description !== undefined) product.description = description.trim();
    if (category) product.category = category;
    if (subcategory !== undefined) product.subcategory = subcategory.trim();
    if (brand !== undefined) product.brand = brand.trim();
    if (size !== undefined) product.size = size.trim();
    if (weight !== undefined) product.weight = weight.trim();
    if (material !== undefined) product.material = material.trim();
    if (color !== undefined) product.color = color.trim();
    if (barcode !== undefined) product.barcode = barcode.trim();
    if (cost !== undefined) product.cost = parseFloat(cost);
    if (price !== undefined) product.price = parseFloat(price);
    // Checked against the values the product will have, so sending only one of the two cannot slip past.
    if ((cost !== undefined || price !== undefined) && Number(product.price) < Number(product.cost)) {
      return res.status(400).json({ message: 'Selling price cannot be lower than cost. No product changes were saved.' });
    }
    if (stock !== undefined) return res.status(400).json({ message: 'Use Stock Management to change existing stock. No product changes were saved.' });
    if (reorderLevel !== undefined) product.reorderLevel = Math.max(0, parseInt(reorderLevel) || 0);
    if (reorderQuantity !== undefined) product.reorderQuantity = Math.max(0, parseInt(reorderQuantity) || 0);
    if (condition !== undefined && ['New', 'Damaged', 'Returned'].includes(condition)) product.condition = condition;
    if (discount !== undefined) product.discount = parseFloat(discount);
    if (variants) product.variants = normalizeVariants(variants);
    if (supplierName !== undefined) product.supplierName = supplierName.trim();
    if (supplierContact !== undefined) product.supplierContact = supplierContact.trim();
    if (supplierPhone !== undefined) product.supplierPhone = supplierPhone.trim();
    if (suppliers !== undefined) product.suppliers = normalizeSuppliers(suppliers);
    if (batchNumber !== undefined) product.batchNumber = batchNumber.trim();
    if (expiryDate !== undefined) product.expiryDate = expiryDate ? new Date(expiryDate) : null;
    if (productImages !== undefined) product.productImages = normalizeProductImages(productImages);

    const previousStatus = product.status;
    const updatedProduct = await product.save();
    await notifyInventoryStateChange({ ownerId: userId, product: updatedProduct, previousStatus }).catch(() => null);
    await safeAuditLog({
      req,
      entity: 'Product',
      action: 'Update',
      details: { product: updatedProduct }
    });
    logSuspicious(req, 'sensitive_action', 'product_update', {
      entityId: updatedProduct._id?.toString?.() || null,
      sku: updatedProduct.sku
    });

    res.json({
      success: true,
      message: 'Product updated successfully',
      product: withProductDefaults(updatedProduct.toObject())
    });
  } catch (error) {
    if (error.code === 11000) {
      const dupKey = error.keyPattern?.sku ? 'sku' : error.keyValue && Object.keys(error.keyValue)[0];
      let message = 'Duplicate key error';
      if (dupKey === 'sku') message = 'SKU already exists, please use a different SKU';
      else if (dupKey === 'productId') message = 'Product identifier conflict, please try again';
      else if (dupKey) message = `${dupKey} already exists, please use a different value`;
      return res.status(409).json({ message });
    }
    next(error);
  }
};

// Archive product
const archiveProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        userId: req.user.effectiveUserId
      },
      {
        archived: true,
        archivedAt: new Date(),
        archivedBy: req.user?.fullName || req.user?.email || req.user?.id || 'Unknown user'
      },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    
    await safeAuditLog({
      req,
      entity: 'Product',
      action: 'Archive',
      details: { product }
    });
    logSuspicious(req, 'sensitive_action', 'product_archive', {
      entityId: product._id?.toString?.() || null,
      sku: product.sku
    });

    res.json({
      success: true,
      message: 'Product archived successfully',
      product
    });
  } catch (error) {
    next(error);
  }
};

// Restore archived product
const restoreProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        userId: req.user.effectiveUserId,
        archived: true,
        archiveDeletedAt: null
      },
      {
        archived: false,
        archivedAt: null,
        archivedBy: ''
      },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ message: 'Archived product not found' });
    }

    await safeAuditLog({
      req,
      entity: 'Product',
      action: 'Restore',
      details: { product }
    });
    logSuspicious(req, 'sensitive_action', 'product_restore', {
      entityId: product._id?.toString?.() || null,
      sku: product.sku
    });

    return res.json({
      success: true,
      message: 'Product restored successfully',
      product: withProductDefaults(product.toObject())
    });
  } catch (error) {
    next(error);
  }
};

// Get products by category
const getProductsByCategory = async (req, res, next) => {
  try {
    const { category } = req.params;

    const products = await Product.find({
      userId: req.user.effectiveUserId,
      category,
      archived: false
    }).lean();

    res.json({
      success: true,
      products,
      count: products.length
    });
  } catch (error) {
    next(error);
  }
};

// Get low stock products
const getLowStockProducts = async (req, res, next) => {
  try {
    const products = await Product.find({
      userId: req.user.effectiveUserId,
        archived: false,
        $expr: {
          $and: [
            { $gt: ['$stock', 0] },
            { $lte: ['$stock', { $cond: [{ $gt: [{ $ifNull: ['$reorderLevel', 0] }, 0] }, '$reorderLevel', DEFAULT_REORDER_LEVEL] }] }
          ]
        }
      }).lean();

    res.json({
      success: true,
      products,
      count: products.length
    });
  } catch (error) {
    next(error);
  }
};

// Get out of stock products
const getOutOfStockProducts = async (req, res, next) => {
  try {
    const products = await Product.find({
      userId: req.user.effectiveUserId,
      archived: false,
      stock: 0
    }).lean();

    res.json({
      success: true,
      products,
      count: products.length
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllCategories,
  createCategory,
  deleteCategory,
  updateCategory,
  getAllProducts,
  getProduct,
  createProduct,
  updateProduct,
  getArchivedProducts,
  archiveProduct,
  restoreProduct,
  getProductsByCategory,
  getLowStockProducts,
  getOutOfStockProducts,
  normalizeVariants
};
