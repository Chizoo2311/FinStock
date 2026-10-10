import { stockStatusOf } from '../../../utils/stockStatus.mjs';
import ViewIcon from '../../../components/ViewIcon';
import StyledSelect from '../../../components/StyledSelect';
import ActionMenuButton from '../../../components/ActionMenuButton';
import { PackagePlus } from 'lucide-react';
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { businessQueryOptions, readableQueryData, queryClient } from '../../../services/queryCache';
import { createPortal } from 'react-dom';
import {
  Search,
  Plus,
  Edit,
  Archive,
  Package,
  Upload,
  X,
  ChevronDown,
  DollarSign,
  Grid,
  Layers,
  AlertTriangle,
  CheckCircle,
  Info
} from 'lucide-react';
import SupplierCreateModal from '../../../components/SupplierCreateModal';
import { productAPI, supplierAPI } from '../../../services/api';
import { confirmAction, notify } from '../../../services/notify';
import '../CSS/ProductCatalog.css';
import '../CSS/UserManagement.css';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { InlineEmptyState, InlineLoader, LoadingSkeleton, ProcessingButton, TableStateRow } from '../../../components/SystemState';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { getErrorMessage } from '../../../utils/errorMessages';
import { csvRows } from '../../../utils/csvExport';

const legacyCategories = ['Tiles', 'Fixtures', 'Lighting', 'Furniture', 'Adhesives'];
const svgToDataUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
const DEFAULT_CATEGORY_IMAGE = svgToDataUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#EFF6FF"/><rect x="24" y="24" width="192" height="132" rx="18" fill="#DBEAFE"/><path d="M56 126h128" stroke="#1E3A8A" stroke-width="10" stroke-linecap="round"/><path d="M72 112l28-32 24 24 32-38 28 34" fill="none" stroke="#1E3A8A" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="72" r="12" fill="#FACC15"/></svg>'
);
const DEFAULT_PRODUCT_IMAGE = svgToDataUrl(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#F8FAFC"/><rect x="42" y="34" width="156" height="112" rx="18" fill="#E2E8F0"/><path d="M78 62h84l18 18v38a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12V74a12 12 0 0 1 12-12Z" fill="#1E3A8A"/><path d="M78 62l42 24 42-24" fill="none" stroke="#F8FAFC" stroke-width="8" stroke-linejoin="round"/><path d="M120 86v44" stroke="#F8FAFC" stroke-width="8" stroke-linecap="round"/><path d="M24 146h192" stroke="#CBD5E1" stroke-width="8" stroke-linecap="round"/></svg>'
);
const initialCategoryOptions = [
  { name: 'Tiles', description: 'Floor & wall tiles', type: 'Tile', icon: Grid, image: '' },
  { name: 'Doors', description: 'Interior & exterior doors', type: 'Fixture', icon: Layers, image: '' },
  { name: 'Accessories', description: 'Hardware & accessories', type: 'Fixture', icon: Package, image: '' },
  { name: 'Adhesive', description: 'Tile & construction adhesives', type: 'Adhesive', icon: CheckCircle, image: '' },
  { name: 'Grout', description: 'Tile grout & sealants', type: 'Adhesive', icon: CheckCircle, image: '' },
  { name: 'Toilet Bowls', description: 'Toilet bowls & fixtures', type: 'Fixture', icon: Package, image: '' },
  { name: 'Furnitures', description: 'Home & office furniture', type: 'Furniture', icon: Layers, image: '' },
  { name: 'Lights', description: 'Lighting fixtures & bulbs', type: 'Lighting', icon: Info, image: '' },
  { name: 'PVC Panel', description: 'PVC wall & ceiling panels', type: 'Fixture', icon: Grid, image: '' },
  { name: 'Water Tank', description: 'Water storage tanks', type: 'Fixture', icon: Package, image: '' },
  { name: 'Water Pump', description: 'Water pumps & motors', type: 'Fixture', icon: Package, image: '' },
  { name: 'K-Sink', description: 'Kitchen sinks', type: 'Fixture', icon: Package, image: '' }
];
const CATEGORY_NAME_REGEX = /^[A-Za-z\s]+$/;
const PRODUCT_NAME_REGEX = /^[A-Za-z0-9\s]+$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const supplierSupportsCategory = (supplier, category) => (supplier.categories || []).some(
  (value) => String(value).trim().toLowerCase() === String(category || '').trim().toLowerCase()
);

const ProductCatalog = ({ setHeaderActions }) => {
  const [openMenu, setOpenMenu] = useState(null);
  const [actionMenuPosition, setActionMenuPosition] = useState(null);
  const productMenuRefs = useRef({});
  const productActionMenuRef = useRef(null);
  const productActionTriggerRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [visibleProductCount, setVisibleProductCount] = useState(10);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showStockDropdown, setShowStockDropdown] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [showCategoryCreateModal, setShowCategoryCreateModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');
  const [newCategoryImage, setNewCategoryImage] = useState('');
  const [newCategoryImageName, setNewCategoryImageName] = useState('');
  const categoryImageInputRef = useRef(null);
  const categoryImageReaderRef = useRef(null);
  const [readingCategoryImage, setReadingCategoryImage] = useState(false);
  const categorySave = useAsyncAction();
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [productImageName, setProductImageName] = useState('');
  const [showBasicInfoErrors, setShowBasicInfoErrors] = useState(false);
  const [_showBrandInput, _setShowBrandInput] = useState(false);
  const [_newBrandName, _setNewBrandName] = useState('');
  const [newAttributeName, setNewAttributeName] = useState('');
  const [newAttributeValue, setNewAttributeValue] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [showSupplierCreateModal, setShowSupplierCreateModal] = useState(false);
  const [supplierQuery, setSupplierQuery] = useState('');
  
  const [isEditingWizard, setIsEditingWizard] = useState(false);
  const [editWizardProductId, setEditWizardProductId] = useState(null);
  const stepsContainerRef = useRef(null);

  // Modal states
  const [viewModalProduct, setViewModalProduct] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);

  // API states
  const productsOptions = businessQueryOptions('products', {}, productAPI.getAll);
  const productsQuery = useQuery(productsOptions);
  const readableProducts = readableQueryData(productsQuery);
  const products = useMemo(() => (readableProducts || []).map((product) => ({
    ...product,
    productImages: product.productImages?.length ? product.productImages : [DEFAULT_PRODUCT_IMAGE],
  })), [readableProducts]);
  const setProducts = (update) => {
    queryClient.setQueryData(productsOptions.queryKey, (current) => current ? update(current) : current);
    // A committed record response is useful immediately, but only the list
    // refresh can confirm the rest of the inventory after concurrent writes.
    void queryClient.invalidateQueries({ queryKey: productsOptions.queryKey, refetchType: 'none' });
  };
  const loading = productsQuery.isPending;
  const fetchProducts = () => productsQuery.refetch({ cancelRefetch: false });
  const [error, setError] = useState(null);
  const loadError = productsQuery.error ? getErrorMessage(productsQuery.error, 'Products could not be refreshed. Previously loaded data may be out of date. Try again.') : '';
  const [submitting, setSubmitting] = useState(false);

  const categoriesRead = useCachedQuery('product-category-options', {}, async () => {
    const data = await productAPI.getCategories();
    const mergedByName = new Map(initialCategoryOptions.map((category) => [category.name.toLowerCase(), category]));
    data.forEach((category) => mergedByName.set(category.name.toLowerCase(), {
      _id: category._id, name: category.name,
      description: category.description || 'Custom category',
      type: category.type || 'Default',
      image: category.image || DEFAULT_CATEGORY_IMAGE,
      icon: Package
    }));
    return Array.from(mergedByName.values());
  }, { fallback: initialCategoryOptions });
  const categoryOptions = categoriesRead.data;
  const setCategoryOptions = categoriesRead.setData;

  // Form data for the wizard
  const [formData, setFormData] = useState({
    productType: null,
    productStructure: 'Simple',
    productName: '',
    shortDescription: '',
    description: '',
    category: '',
    subcategory: '',
    brand: '',
    productImages: [],
    size: '',
    weight: '',
    material: '',
    color: '',
    sku: '',
    barcode: '',
    variants: [],
    customAttributes: [],
    components: [],
    supplierName: '',
    supplierContact: '',
    supplierPhone: '',
    suppliers: [],
    batchNumber: '',
    expiryDate: '',
    status: 'In Stock',
    stock: '',
    cost: '',
    price: '',
    wholesalePrice: '',
    discountable: false,
    initialStock: '',
    reorderLevel: '',
    reorderQuantity: '',
    lowStockAlert: true,
    discount: '',
    termsAccepted: false
  });

  const categorySelectOptions = Array.from(
    new Set([...legacyCategories, ...categoryOptions.map((option) => option.name)])
  );
  const isDefaultCategoryImage = (image) => {
    const value = String(image || '').trim();
    return value === DEFAULT_CATEGORY_IMAGE
      || value === `data:image/svg+xml;base64,${btoa(decodeURIComponent(DEFAULT_CATEGORY_IMAGE.split(',')[1]))}`;
  };
  const isBuiltInCategory = (categoryName) =>
    initialCategoryOptions.some((category) => category.name.toLowerCase() === String(categoryName || '').toLowerCase());
  const categoryFilters = ['All Categories', ...categorySelectOptions];
  const stockStatuses = ['All Stock Status', 'In Stock', 'Low Stock', 'Out of Stock'];
  const defaultBrands = ['American Standard', 'Kohler', 'Toto', 'Grohe', 'Delta'];
  const _tileBrands = [
    'Mariwasa',
    'Niro Granite',
    'FCM',
    'HCG',
    'Grohe',
    'American Standard',
    'Boysen',
    'Davies'
  ];
  const [_brandOptions, _setBrandOptions] = useState(defaultBrands);
  const suppliersRead = useCachedQuery('suppliers', {}, () => supplierAPI.getAll(), { fallback: [] });
  const supplierOptions = useMemo(() => suppliersRead.data.filter((supplier) => supplier.status === 'Active' && supplier.company), [suppliersRead.data]);
  const setSupplierOptions = suppliersRead.setData;

  const steps = [
    { number: 1, actualStep: 1, label: 'Category' },
    { number: 2, actualStep: 2, label: 'Basic Info' },
    { number: 3, actualStep: 5, label: 'Inventory & Pricing' },
    { number: 4, actualStep: 6, label: 'Supplier' },
    { number: 5, actualStep: 7, label: 'Review & Save' }
  ];

  const visibleStepIndex = Math.max(0, steps.findIndex((step) => step.actualStep === currentStep));
  const progressPercent = steps.length > 1
    ? (visibleStepIndex / (steps.length - 1)) * 100
    : 0;
  const isFinalVisibleStep = currentStep === steps[steps.length - 1].actualStep;

  const handleVisiblePreviousStep = () => {
    if (currentStep === 5) {
      setCurrentStep(2);
      return;
    }

    if (currentStep === 6) {
      setCurrentStep(5);
      return;
    }

    if (currentStep === 7) {
      setCurrentStep(6);
      return;
    }

    handlePreviousStep();
  };

  const belowCostAcceptedRef = useRef('');
  const validateVisibleStep = () => {
    if (currentStep === 1) {
      if (!String(formData.category || '').trim()) {
        notify.warning('Please select a category first.');
        return false;
      }
      return true;
    }

    if (currentStep === 2) {
      const productName = String(formData.productName || '').trim();
      const productCode = String(formData.sku || '').trim();
      const missingName = !productName;
      const invalidName = productName && !PRODUCT_NAME_REGEX.test(productName);
      const nameTooLong = productName.length > 64;
      const missingSku = !productCode;
      const skuTooLong = productCode.length > 64;

      if (missingName || invalidName || nameTooLong || missingSku || skuTooLong) {
        setShowBasicInfoErrors(true);
        if (missingName || missingSku) {
          notify.warning('Please complete Product Name and Product Code.');
        } else if (invalidName) {
          notify.warning('Product name must contain letters, numbers, and spaces only.');
        } else if (nameTooLong || skuTooLong) {
          notify.warning('Product name and product code must be 64 characters or less.');
        }
        return false;
      }

      setShowBasicInfoErrors(false);
      return true;
    }

    if (currentStep === 5) {
      const requiredFields = [
        String(formData.cost ?? '').trim(),
        String(formData.price ?? '').trim(),
        String(formData.initialStock ?? '').trim(),
        String(formData.reorderLevel ?? '').trim(),
        String(formData.reorderQuantity ?? '').trim()
      ];

      if (requiredFields.some((value) => value === '')) {
        notify.warning('Please complete all required Inventory & Pricing fields except Wholesale Price.');
        return false;
      }

      // The server rejects these too; a product without a cost cannot be put on a purchase order.
      if (!(Number(formData.cost) > 0)) {
        notify.warning('Cost must be greater than 0.');
        return false;
      }
      if (!(Number(formData.price) > 0)) {
        notify.warning('Selling price must be greater than 0.');
        return false;
      }
      if (Number(formData.price) < Number(formData.cost) && belowCostAcceptedRef.current !== `${formData.cost}|${formData.price}`) {
        // Allowed (clearance, promos), but never by accident: the same values must be submitted twice.
        belowCostAcceptedRef.current = `${formData.cost}|${formData.price}`;
        notify.warning('Selling price is lower than cost, so each sale loses money. Select Next again to keep these values.');
        return false;
      }

      return true;
    }

    return true;
  };

  const handleVisibleNextStep = () => {
    if (!validateVisibleStep()) {
      return;
    }

    if (currentStep === 2) {
      setCurrentStep(5);
      return;
    }

    if (currentStep === 5) {
      setCurrentStep(6);
      return;
    }

    if (currentStep === 6) {
      setCurrentStep(7);
      return;
    }

    handleNextStep();
  };

  const resolveStatus = (product) => {
    return stockStatusOf(product?.stock, product?.reorderLevel ?? product?.reorderPoint);
  };

  const formatPeso = (value) =>
    `₱${Math.max(0, Number(value) || 0).toLocaleString('en-PH', {
      maximumFractionDigits: 0
    })}`;

  const formatStatusLabel = (status) => String(status || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^\w/, (char) => char.toUpperCase());

  const getProductUnit = (product) => product?.unit || 'pcs';

  const getReorderPoint = (product) =>
    Math.max(0, Number(product?.reorderLevel ?? product?.reorderPoint ?? 0) || 0);

  const getStockMetrics = (product) => {
    const currentStock = Math.max(0, Number(product?.stock ?? 0) || 0);
    const unitPrice = Math.max(0, Number(product?.price ?? 0) || 0);
    const reorderPoint = getReorderPoint(product);
    const stockPercent = reorderPoint > 0
      ? Math.min(100, Math.max(0, Math.round((currentStock / reorderPoint) * 100)))
      : currentStock > 0 ? 100 : 0;

    return {
      currentStock,
      unitPrice,
      reorderPoint,
      stockPercent,
      vsReorder: currentStock - reorderPoint,
      stockValue: currentStock * unitPrice,
      reorderValue: reorderPoint * unitPrice,
      unit: getProductUnit(product)
    };
  };

  const getProductDetail = (product) => {
    const byCategory = {
      Tiles: [product.tileType, product.texture],
      Doors: [product.doorType, product.material],
      'Toilet Bowls': [product.bowlType, product.material],
      Lights: [product.lightType, product.colorTemperature],
      'Water Tank': [product.material, product.orientation],
      'Water Pump': [product.pumpType, product.horsepower],
      'K-Sink': [product.material, product.finish],
      'PVC Panel': [product.texture, product.color]
    };

    const fallbackPairs = [
      product.material,
      product.finish,
      product.texture,
      product.tileType,
      product.doorType,
      product.bowlType,
      product.lightType,
      product.colorTemperature,
      product.wattage,
      product.color
    ];

    const parts = (byCategory[product.category] || fallbackPairs)
      .map((value) => String(value || '').trim())
      .filter(Boolean)
      .slice(0, 2);

    return parts.length ? parts.join(' • ') : 'N/A';
  };

  const filteredProducts = () => {
    let filtered = products;
    const normalize = (value) => String(value || '').trim().toLowerCase();
    const normalizedCategoryFilter = normalize(categoryFilter);
    const normalizedStockFilter = normalize(stockFilter);
    const normalizedSearch = normalize(searchQuery);

    if (categoryFilter !== 'all') {
      filtered = filtered.filter(p => normalize(p.category) === normalizedCategoryFilter);
    }

    if (stockFilter !== 'all') {
      filtered = filtered.filter(p => normalize(resolveStatus(p)) === normalizedStockFilter);
    }

    if (normalizedSearch) {
      filtered = filtered.filter(p =>
        normalize(p.name).includes(normalizedSearch) ||
        normalize(p.sku).includes(normalizedSearch) ||
        normalize(p.brand).includes(normalizedSearch) ||
        normalize(p.barcode).includes(normalizedSearch) ||
        normalize(p.category).includes(normalizedSearch)
      );
    }

    return filtered;
  };

  const filteredList = filteredProducts();
  const visibleProductList = filteredList.slice(0, visibleProductCount);

  useEffect(() => {
    setVisibleProductCount(10);
  }, [searchQuery, categoryFilter, stockFilter]);

  const getStatusClass = (status) => {
    switch (status) {
      case 'In Stock':
        return 'in-stock';
      case 'Low Stock':
        return 'low-stock';
      case 'Out of Stock':
        return 'out-of-stock';
      default:
        return '';
    }
  };

  const getActionMenuPosition = (trigger, menuEl = null) => {
    const rect = trigger.getBoundingClientRect();
    const margin = 12;
    const menuWidth = Math.min(314, window.innerWidth - (margin * 2));
    const menuHeight = menuEl?.offsetHeight || 274;
    const left = Math.min(
      Math.max(margin, rect.right - menuWidth),
      window.innerWidth - menuWidth - margin
    );
    const hasRoomBelow = rect.bottom + menuHeight + margin <= window.innerHeight;
    const top = hasRoomBelow
      ? rect.bottom + 8
      : Math.max(margin, rect.top - menuHeight - 8);

    return { top, left };
  };

  const toggleActionMenu = (productId, trigger) => {
    if (openMenu === productId) {
      setOpenMenu(null);
      setActionMenuPosition(null);
      productActionTriggerRef.current = null;
      return;
    }

    if (trigger) {
      productActionTriggerRef.current = trigger;
      setActionMenuPosition(getActionMenuPosition(trigger));
    }
    setOpenMenu(productId);
  };

  // Close action menu when clicking outside any open menu
  useEffect(() => {
    const handleClickOutsideMenu = (e) => {
      if (!openMenu) return;
      const el = productActionTriggerRef.current || productMenuRefs.current[openMenu];
      const menuEl = productActionMenuRef.current;
      if (el && !el.contains(e.target) && (!menuEl || !menuEl.contains(e.target))) {
        setOpenMenu(null);
        setActionMenuPosition(null);
        productActionTriggerRef.current = null;
      }
    };
    if (openMenu) window.addEventListener('click', handleClickOutsideMenu);
    return () => window.removeEventListener('click', handleClickOutsideMenu);
  }, [openMenu]);

  useLayoutEffect(() => {
    if (!openMenu || !productActionTriggerRef.current || !productActionMenuRef.current) return;

    setActionMenuPosition(getActionMenuPosition(
      productActionTriggerRef.current,
      productActionMenuRef.current
    ));
  }, [openMenu]);

  useEffect(() => {
    if (!openMenu) return undefined;

    let frameId = null;
    const repositionActionMenu = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        if (!productActionTriggerRef.current) {
          setOpenMenu(null);
          setActionMenuPosition(null);
          return;
        }

        setActionMenuPosition(getActionMenuPosition(
          productActionTriggerRef.current,
          productActionMenuRef.current
        ));
      });
    };

    window.addEventListener('scroll', repositionActionMenu, true);
    window.addEventListener('resize', repositionActionMenu);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', repositionActionMenu, true);
      window.removeEventListener('resize', repositionActionMenu);
    };
  }, [openMenu]);

  // ===== ACTION HANDLERS =====

  // View Product Handler
  const handleViewProduct = (product) => {
    setViewModalProduct(product);
    setOpenMenu(null);
    setActionMenuPosition(null);
    productActionTriggerRef.current = null;
  };

  const handleCloseViewModal = () => {
    setViewModalProduct(null);
  };

  // Edit Product Handler
  const handleEditProduct = (product) => {
    setOpenMenu(null);
    setActionMenuPosition(null);
    productActionTriggerRef.current = null;
    setIsEditingWizard(true);
    setEditWizardProductId(product._id);
    setFormData({
      productType: product.productType || null,
      productStructure: product.productStructure || 'Simple',
      productName: product.name || '',
      shortDescription: product.shortDescription || '',
      description: product.description || '',
      category: product.category || '',
      subcategory: product.subcategory || '',
      brand: product.brand || '',
      productImages: product.productImages || [],
      size: product.size || '',
      weight: product.weight || '',
      material: product.material || '',
      color: product.color || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      variants: product.variants || [],
      customAttributes: product.customAttributes || [],
      components: product.components || [],
      supplierName: product.supplierName || '',
      supplierContact: product.supplierContact || '',
      supplierPhone: product.supplierPhone || '',
      suppliers: product.suppliers || [],
      batchNumber: product.batchNumber || '',
      expiryDate: product.expiryDate ? String(product.expiryDate).slice(0, 10) : '',
      status: product.status || 'In Stock',
      stock: product.stock ?? '',
      cost: product.cost ?? '',
      price: product.price ?? '',
      wholesalePrice: product.wholesalePrice ?? '',
      discountable: Boolean(product.discountable),
      initialStock: product.initialStock ?? product.stock ?? '',
      reorderLevel: product.reorderLevel ?? '',
      reorderQuantity: product.reorderQuantity ?? '',
      lowStockAlert: product.lowStockAlert ?? true,
      discount: product.discount ?? '',
      termsAccepted: false
    });
    setCurrentStep(1);
    setShowAddProductModal(true);
    setOpenMenu(null);
  };

  const handleSaveEdit = async () => {
    try {
      setSubmitting(true);
      const updatedProduct = await productAPI.update(editingProduct._id, editingProduct);
      setProducts((current) => current.map((p) => (
        p._id === updatedProduct._id ? updatedProduct : p
      )));
      setEditingProduct(null);
      setError(null);
      notify.success(`Product "${updatedProduct.name}" updated successfully.`);
    } catch (err) {
      console.error('Failed to update product:', err);
      setError(err.response?.data?.message || 'Failed to update product');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingProduct(null);
  };

  // (Manage variants UI removed)

  // Archive Handler
  const handleArchiveProduct = async (product) => {
    setOpenMenu(null);
    setActionMenuPosition(null);
    productActionTriggerRef.current = null;
    const confirmed = await confirmAction({
      title: 'Archive product?',
      text: `${product.name} will move to Settings > Archive. You can restore it later.`,
      confirmText: 'Archive',
      cancelText: 'Cancel',
      icon: 'warning'
    });

    if (!confirmed) return;

    try {
      setSubmitting(true);
      await productAPI.archive(product._id);
      setProducts((current) => current.filter(p => p._id !== product._id));
      notify.success('Product archived successfully');
      setError(null);
    } catch (err) {
      console.error('Failed to archive product:', err);
      const msg = err.response?.data?.message || 'Failed to archive product';
      notify.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const renderProductActionMenu = (product) => {
    if (!actionMenuPosition || typeof document === 'undefined') return null;

    return createPortal(
      <div
        ref={productActionMenuRef}
        className="pc-action-menu pc-action-menu-portal"
        style={{
          top: `${actionMenuPosition.top}px`,
          left: `${actionMenuPosition.left}px`
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pc-action-menu-header">
          <span className="pc-action-menu-label">Quick Actions</span>
        </div>
        <button type="button" className="pc-action-menu-item" onClick={() => handleViewProduct(product)}>
          <span className="pc-action-menu-icon view"><ViewIcon /></span>
          <span className="pc-action-menu-text">
            <strong>View Details</strong>
            <small>Inspect product information</small>
          </span>
        </button>
        <button type="button" className="pc-action-menu-item" onClick={() => handleEditProduct(product)}>
          <span className="pc-action-menu-icon edit"><Edit size={16} /></span>
          <span className="pc-action-menu-text">
            <strong>Edit Product</strong>
            <small>Update fields and pricing</small>
          </span>
        </button>
        <div className="pc-action-menu-divider" />
        <button type="button" className="pc-action-menu-item danger" onClick={() => handleArchiveProduct(product)}>
          <span className="pc-action-menu-icon danger"><Archive size={16} /></span>
          <span className="pc-action-menu-text">
            <strong>Archive Product</strong>
            <small>Move this item to archive</small>
          </span>
        </button>
      </div>,
      document.body
    );
  };

  // Manage variants UI removed

  // Archive confirmation UI removed

  // ===== ORIGINAL CODE CONTINUES =====

  const normalizeProductImagePayload = async (images) => {
    if (!Array.isArray(images) || !images.length) return [];

    const toDataUrl = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Failed to read product image.'));
      reader.readAsDataURL(file);
    });

    const normalized = [];
    for (const image of images) {
      if (!image) continue;
      if (typeof image === 'string') {
        if (image.trim()) normalized.push(image.trim());
        continue;
      }
      if (image instanceof File) {
        if (!image.type.startsWith('image/')) {
          throw new Error('Only image files are allowed for product images.');
        }
        if (image.size > MAX_IMAGE_BYTES) {
          throw new Error('Each product image must be 5MB or less.');
        }
        normalized.push(await toDataUrl(image));
      }
    }

    return normalized;
  };

  const handleNextStep = async () => {
    if (currentStep === 2) {
      const missingName = !formData.productName.trim();
      const invalidName = formData.productName.trim() && !PRODUCT_NAME_REGEX.test(formData.productName.trim());
      const nameTooLong = formData.productName.length > 64;
      const missingSku = !formData.sku.trim();
      const skuTooLong = formData.sku.length > 64;
      if (missingName || invalidName || nameTooLong || missingSku || skuTooLong) {
        setShowBasicInfoErrors(true);
        return;
      }
      setShowBasicInfoErrors(false);
    }

    if (currentStep < steps.length) {
      setCurrentStep(currentStep + 1);
    } else {
      try {

        setSubmitting(true);
        setError(null);
        // SKU must be provided manually; no auto-generation
        let sku = formData.sku?.trim();
        if (!sku) {
          setError('SKU is required. Please enter a SKU.');
          setSubmitting(false);
          return;
        }

        const sanitizedVariants = Array.isArray(formData.variants)
          ? formData.variants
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
              }))
          : [];
        const normalizedProductImages = await normalizeProductImagePayload(formData.productImages);

        const newProduct = {
          name: String(formData.productName || 'Unnamed Product').trim(),
          description: String(formData.description || formData.shortDescription || '').trim(),
          category: String(formData.category || 'Other').trim(),
          subcategory: String(formData.subcategory || '').trim(),
          brand: String(formData.brand || 'N/A').trim(),
          size: String(formData.size || '').trim(),
          weight: String(formData.weight || '').trim(),
          material: String(formData.material || '').trim(),
          color: String(formData.color || '').trim(),
          barcode: String(formData.barcode || '').trim(),
          sku: String(sku).trim().toUpperCase(),
          status: String(formData.status || 'In Stock').trim(),
          cost: Math.max(0, parseFloat(formData.cost) || 0),
          price: Math.max(0, parseFloat(formData.price) || 0),
          stock: Math.max(0, parseInt(formData.initialStock || formData.stock) || 0),
          variants: sanitizedVariants,
          components: Array.isArray(formData.components) ? formData.components : [],
          customAttributes: Array.isArray(formData.customAttributes) ? formData.customAttributes : [],
          productStructure: String(formData.productStructure || 'Simple').trim(),
          supplierName: String(formData.supplierName || '').trim(),
          supplierContact: String(formData.supplierContact || '').trim(),
          supplierPhone: String(formData.supplierPhone || '').trim(),
          suppliers: (Array.isArray(formData.suppliers) ? formData.suppliers : []).map((supplier) => (
            typeof supplier === 'string' ? supplier : {
              supplierId: supplier.supplierId || null,
              name: supplier.name,
              contact: supplier.contact || supplier.supplierContact || '',
              phone: supplier.phone || supplier.supplierPhone || '',
              cost: Math.max(0, Number(supplier.cost) || 0)
            }
          )),
          productImages: normalizedProductImages,
          wholesalePrice: Math.max(0, parseFloat(formData.wholesalePrice) || 0),
          reorderLevel: Math.max(0, parseInt(formData.reorderLevel) || 0),
          reorderQuantity: Math.max(0, parseInt(formData.reorderQuantity) || 0),
          lowStockAlert: Boolean(formData.lowStockAlert),
          discountable: Boolean(formData.discountable)
        };

        if (isEditingWizard && editWizardProductId) {
          delete newProduct.stock;
          const updatedProduct = await productAPI.update(editWizardProductId, newProduct);
          setProducts((current) => current.map((p) => (
            p._id === updatedProduct._id
              ? {
                  ...updatedProduct,
                  productImages: Array.isArray(updatedProduct.productImages) && updatedProduct.productImages.length
                    ? updatedProduct.productImages
                    : [DEFAULT_PRODUCT_IMAGE]
                }
              : p
          )));
          setIsEditingWizard(false);
          setEditWizardProductId(null);
          setShowAddProductModal(false);
          resetForm();
          notify.success(`Product "${updatedProduct.name}" updated successfully.`);
        } else {
          const confirmed = await confirmAction({
            title: 'Add this product?',
            text: `You are about to add ${newProduct.name} (${newProduct.sku}).`,
            confirmText: 'Add Product',
            cancelText: 'Cancel'
          });

          if (!confirmed) {
            setSubmitting(false);
            return;
          }

          const createdProduct = await productAPI.create(newProduct);
          setProducts((current) => [
            ...current.filter((product) => product._id !== createdProduct._id),
            {
              ...createdProduct,
              productImages: Array.isArray(createdProduct.productImages) && createdProduct.productImages.length
                ? createdProduct.productImages
                : [DEFAULT_PRODUCT_IMAGE]
            }
          ]);
          setShowAddProductModal(false);
          resetForm();
          notify.success(`Product "${createdProduct.name}" created successfully.`);
        }
      } catch (err) {
        console.error('❌ Failed to add product:', err);
        if (err.response?.status === 409) {
          setError('SKU already exists. Please use a unique product code.');
        } else {
          const errorMsg = getErrorMessage(err, 'Could not save the product. Your entries are kept; please try again.');
          setError(errorMsg);
        }
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handlePreviousStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const resetForm = () => {
    setCurrentStep(1);
    setShowBasicInfoErrors(false);
    _setShowBrandInput(false);
    _setNewBrandName('');
    setNewAttributeName('');
    setNewAttributeValue('');
    setProductImageName('');
    setShowSupplierDropdown(false);
    setSupplierQuery('');
    resetCategoryCreateForm();
    setFormData({
      productType: null,
      productStructure: 'Simple',
      productName: '',
      shortDescription: '',
      description: '',
      category: '',
      subcategory: '',
      brand: '',
      productImages: [],
      size: '',
      weight: '',
      material: '',
      color: '',
      sku: '',
      barcode: '',
      variants: [],
      customAttributes: [],
      components: [],
      supplierName: '',
      supplierContact: '',
      supplierPhone: '',
      suppliers: [],
      batchNumber: '',
      expiryDate: '',
      status: 'In Stock',
      stock: '',
      cost: '',
      price: '',
      wholesalePrice: '',
      discountable: false,
      initialStock: '',
      reorderLevel: '',
      reorderQuantity: '',
      lowStockAlert: true,
      discount: '',
      termsAccepted: false
    });
  };

  const handleCloseModal = () => {
    setShowAddProductModal(false);
    setShowCategoryCreateModal(false);
    resetCategoryCreateForm();
    setIsEditingWizard(false);
    setEditWizardProductId(null);
    resetForm();
  };

  useEffect(() => {
    if (!showAddProductModal) return;
    const container = stepsContainerRef.current;
    if (!container) return;
    const activeStep = container.querySelector(`[data-step="${currentStep}"]`);
    if (activeStep) {
      activeStep.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentStep, showAddProductModal]);

  const buildBarcodeFromSku = (skuValue) => {
    const trimmedSku = String(skuValue || '').trim();
    if (!trimmedSku) return '';
    return `BC-${trimmedSku.toUpperCase()}`;
  };

  const addVariant = () => {
    const newVariant = {
      id: Date.now(),
      name: '',
      sku: '',
      price: '',
    };
    setFormData({
      ...formData,
      variants: [...(formData.variants || []), newVariant]
    });
  };

  const removeVariant = (variantId) => {
    setFormData({
      ...formData,
      variants: (formData.variants || []).filter(v => v.id !== variantId)
    });
  };

  const updateVariant = (variantId, field, value) => {
    setFormData({
      ...formData,
      variants: (formData.variants || []).map(v => 
        v.id === variantId ? { ...v, [field]: value } : v
      )
    });
  };

  const addComponent = () => {
    const newComponent = {
      id: Date.now(),
      name: '',
      quantity: ''
    };
    setFormData({
      ...formData,
      components: [...(formData.components || []), newComponent]
    });
  };

  const removeComponent = (componentId) => {
    setFormData({
      ...formData,
      components: (formData.components || []).filter(c => c.id !== componentId)
    });
  };

  const updateComponent = (componentId, field, value) => {
    setFormData({
      ...formData,
      components: (formData.components || []).map(c =>
        c.id === componentId ? { ...c, [field]: value } : c
      )
    });
  };

  const resolveCategoryType = (categoryName) => {
    const matchedOption = categoryOptions.find((option) => option.name === categoryName);
    if (matchedOption?.type) return matchedOption.type;

    const fallbackMap = {
      Tiles: 'Tile',
      Fixtures: 'Fixture',
      Lighting: 'Lighting',
      Furniture: 'Furniture',
      Adhesives: 'Adhesive'
    };

    return fallbackMap[categoryName] || 'Default';
  };

  const handleSelectCategory = (category) => {
    const selectedName = category?.name || '';
    setFormData({
      ...formData,
      category: selectedName,
      suppliers: (formData.suppliers || []).filter((link) => supplierOptions.some((supplier) =>
        (supplier._id === link.supplierId || supplier.company === (link.name || link))
        && supplierSupportsCategory(supplier, selectedName))),
      productType: resolveCategoryType(selectedName)
    });
  };

  const resetCategoryCreateForm = () => {
    handleRemoveCategoryImage();
    setEditingCategoryId(null);
    setNewCategoryName('');
    setNewCategoryDescription('');
    setNewCategoryImage('');
    setNewCategoryImageName('');
  };

  const handleRemoveCategoryImage = () => {
    categoryImageReaderRef.current?.abort();
    categoryImageReaderRef.current = null;
    setReadingCategoryImage(false);
    setNewCategoryImage('');
    setNewCategoryImageName('');
    if (categoryImageInputRef.current) categoryImageInputRef.current.value = '';
  };

  const handleCategoryImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notify.warning('Please upload an image file.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      notify.warning('Category image must be 5MB or less.');
      event.target.value = '';
      return;
    }

    categoryImageReaderRef.current?.abort();
    const reader = new FileReader();
    categoryImageReaderRef.current = reader;
    setReadingCategoryImage(true);
    reader.onload = () => {
      if (categoryImageReaderRef.current !== reader) return;
      const result = typeof reader.result === 'string' ? reader.result : '';
      setNewCategoryImage(result);
      setNewCategoryImageName(file.name);
      setReadingCategoryImage(false);
      categoryImageReaderRef.current = null;
    };
    reader.onerror = () => {
      if (categoryImageReaderRef.current !== reader) return;
      setReadingCategoryImage(false);
      categoryImageReaderRef.current = null;
      if (categoryImageInputRef.current) categoryImageInputRef.current.value = '';
      notify.error('Could not read the category image. Please select it again.');
    };
    reader.readAsDataURL(file);
  };

  const handleProductImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      notify.warning('Please upload an image file.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      notify.warning('Product image must be 5MB or less.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setFormData((prev) => ({ ...prev, productImages: result ? [result] : [] }));
      setProductImageName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveStep1Category = async () => {
    const selectedCategory = categoryOptions.find(
      (category) => category.name.toLowerCase() === String(formData.category || '').toLowerCase()
    );

    if (!selectedCategory) {
      notify.warning('Please select a category first.');
      return;
    }

    if (isBuiltInCategory(selectedCategory.name)) {
      setFormData((prev) => ({ ...prev, category: '', productType: null }));
      notify.info('Category selection cleared.');
      return;
    }

    const confirmed = await confirmAction({
      title: 'Remove this category?',
      text: `${selectedCategory.name} will be removed from your saved categories.`,
      confirmText: 'Remove',
      cancelText: 'Cancel'
    });

    if (!confirmed) return;

    try {
      if (selectedCategory._id) {
        await productAPI.deleteCategory(selectedCategory._id);
      }

      setCategoryOptions((prev) =>
        prev.filter((category) => category.name.toLowerCase() !== selectedCategory.name.toLowerCase())
      );
      setFormData((prev) => ({ ...prev, category: '', productType: null }));
      notify.success(`Category "${selectedCategory.name}" removed.`);
    } catch (err) {
      notify.error(err.response?.data?.message || 'Failed to remove category.');
    }
  };

  const handleEditStep1Category = () => {
    const selectedCategory = categoryOptions.find(
      (category) => category.name.toLowerCase() === String(formData.category || '').toLowerCase()
    );

    if (!selectedCategory) {
      notify.warning('Please select a category first.');
      return;
    }

    if (isBuiltInCategory(selectedCategory.name)) {
      notify.info('Built-in categories cannot be edited.');
      return;
    }

    setEditingCategoryId(selectedCategory._id || null);
    setNewCategoryName(selectedCategory.name || '');
    setNewCategoryDescription(selectedCategory.description || '');
    setNewCategoryImage(isDefaultCategoryImage(selectedCategory.image) ? '' : selectedCategory.image || '');
    setNewCategoryImageName('');
    setShowCategoryCreateModal(true);
  };

  const handleCreateCategory = () => categorySave.run(async () => {
    if (readingCategoryImage) return;
    const trimmedName = newCategoryName.trim();
    if (!trimmedName) {
      notify.warning('Category name is required.');
      return;
    }

    if (trimmedName.length > 64) {
      notify.warning('Category name must be 64 characters or less.');
      return;
    }

    if (!CATEGORY_NAME_REGEX.test(trimmedName)) {
      notify.warning('Category name must contain letters and spaces only.');
      return;
    }

    if (newCategoryDescription.trim().length > 500) {
      notify.warning('Category description must be 500 characters or less.');
      return;
    }

    const alreadyExists = categorySelectOptions.some(
      (existing) => existing.toLowerCase() === trimmedName.toLowerCase()
        && !categoryOptions.some((category) => category._id === editingCategoryId
          && category.name.toLowerCase() === existing.toLowerCase())
    );

    if (alreadyExists) {
      notify.warning('Category already exists.');
      return;
    }

    const isEditingCategory = Boolean(editingCategoryId);

    const confirmed = await confirmAction({
      title: isEditingCategory ? 'Save category changes?' : 'Add this category?',
      text: isEditingCategory
        ? `You are about to update ${trimmedName}.`
        : `You are about to add ${trimmedName} as a product category.`,
      confirmText: isEditingCategory ? 'Save Changes' : 'Add Category',
      cancelText: 'Cancel'
    });

    if (!confirmed) {
      return;
    }

    try {
      const payload = {
        name: trimmedName,
        description: newCategoryDescription.trim() || 'Custom category',
        image: newCategoryImage,
        type: 'Default'
      };

      const savedCategory = isEditingCategory
        ? await productAPI.updateCategory(editingCategoryId, payload)
        : await productAPI.createCategory(payload);

      const newCategory = {
        _id: savedCategory._id,
        name: savedCategory.name,
        description: savedCategory.description || 'Custom category',
        type: savedCategory.type || 'Default',
        image: savedCategory.image || DEFAULT_CATEGORY_IMAGE,
        icon: Package
      };

      setCategoryOptions((prev) => {
        const withoutDuplicate = prev.filter(
          (category) =>
            category._id !== newCategory._id
            && category.name.toLowerCase() !== newCategory.name.toLowerCase()
        );
        return [...withoutDuplicate, newCategory];
      });
      setFormData({ ...formData, category: trimmedName, productType: 'Default', suppliers: [] });
      // A rename is carried over to the products that used the old name; reload them.
      if (isEditingCategory) void fetchProducts();
      resetCategoryCreateForm();
      setShowCategoryCreateModal(false);
      notify.success(`Category "${trimmedName}" ${isEditingCategory ? 'updated' : 'added'}.`);
    } catch (err) {
      notify.error(getErrorMessage(err, `Failed to ${isEditingCategory ? 'update' : 'add'} category. Please try again.`));
    }
  });

  const handleExportProducts = () => {
    if (!filteredList.length) {
      notify.info('No products to export.');
      return;
    }


    const rows = filteredList.map((product) => [
      product.name || '',
      product.sku || '',
      product.barcode || '',
      product.category || '',
      product.supplierName || product.suppliers?.[0]?.name || product.suppliers?.[0] || '',
      resolveStatus(product),
      Number(product.stock ?? 0),
      Number(product.cost ?? 0).toFixed(2),
      Number(product.price ?? 0).toFixed(2)
    ]);

    const csvContent = [
      ['Product Name', 'SKU', 'Barcode', 'Category', 'Supplier', 'Stock Status', 'Stock', 'Cost', 'Price'],
      ...rows
    ]
      .map((row) => csvRows([row]))
      .join('\n');

    const timestamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `product-catalog-${timestamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    notify.success(`Exported ${filteredList.length} product${filteredList.length === 1 ? '' : 's'}.`);
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <div className="catalog-header-actions product-catalog-header-actions">
        <button
          className="catalog-action-btn export-btn owner-export-icon-btn"
          onClick={handleExportProducts}
          type="button"
          aria-label="Export products"
          title="Export products"
        >
          <Upload size={18} />
        </button>
        <button
          className="catalog-action-btn add-btn owner-header-primary"
          onClick={() => {
            setIsEditingWizard(false);
            setEditWizardProductId(null);
            resetForm();
            setShowAddProductModal(true);
          }}
          type="button"
        >
          <span className="owner-header-primary__icon" aria-hidden="true"><PackagePlus size={18} /></span>
          <span className="owner-header-primary__label">Add Product</span>
        </button>
      </div>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, products, searchQuery, setHeaderActions, stockFilter]);

  const renderStep1Classification = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Select Product Category</h3>
      {categoriesRead.loading && <InlineLoader label="Preparing categories" />}
      {categoriesRead.error && <SystemState state="error" compact message={categoriesRead.error} actionLabel="Retry" onAction={categoriesRead.reload} />}
      <p className="wizard-content-subtitle">
        Select the product category to load the appropriate fields.
      </p>
      <div className="product-type-grid category-grid">
        {categoryOptions.map((category) => {
          const Icon = category.icon || Package;
          const showCategoryImage = Boolean(category.image) && !isDefaultCategoryImage(category.image);
          return (
          <button
            key={category.name}
            className={`product-type-card category-card ${formData.category === category.name ? 'active' : ''}`}
            onClick={() => handleSelectCategory(category)}
            type="button"
          >
            {showCategoryImage ? (
              <img src={category.image} alt={category.name} className="category-card-image" />
            ) : (
              <Icon size={28} />
            )}
            <span className="category-title">{category.name}</span>
            <span className="category-desc">{category.description}</span>
          </button>
          );
        })}
        <button
          type="button"
          className="product-type-card category-card category-create-card"
          onClick={() => {
            resetCategoryCreateForm();
            setShowCategoryCreateModal(true);
          }}
        >
          <Plus size={28} />
          <span className="category-title">Add Category</span>
          <span className="category-desc">Create a new category for this product.</span>
        </button>
      </div>
    </div>
  );

  const renderStep2BasicInfo = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Basic Product Information</h3>

      <div className="basic-info-grid">
        <div className="form-group">
          <label className="form-label">Product Name <span className="required-indicator">*</span></label>
          <input
            type="text"
            className="form-input wizard-input"
            placeholder="Enter product name"
            value={formData.productName}
            onChange={(e) => {
              const nextValue = e.target.value.replace(/[^A-Za-z0-9\s]/g, '');
              setFormData({ ...formData, productName: nextValue.slice(0, 64) });
            }}
            maxLength={64}
          />
          {showBasicInfoErrors && !formData.productName.trim() && (
            <span className="form-error">Product name is required</span>
          )}
          {showBasicInfoErrors && formData.productName.trim() && !PRODUCT_NAME_REGEX.test(formData.productName.trim()) && (
            <span className="form-error">Product name must contain letters, numbers, and spaces only</span>
          )}
          {showBasicInfoErrors && formData.productName.length > 64 && (
            <span className="form-error">Product name must be 64 characters or less</span>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Product Code <span className="required-indicator">*</span></label>
          <input
            type="text"
            className="form-input wizard-input"
            placeholder="e.g., TILE-CER-001"
            value={formData.sku}
            onChange={(e) => {
              const nextSku = e.target.value.slice(0, 64);
              setFormData({
                ...formData,
                sku: nextSku,
                barcode: buildBarcodeFromSku(nextSku)
              });
            }}
            maxLength={64}
          />
          {showBasicInfoErrors && !formData.sku.trim() && (
            <span className="form-error">Product code is required</span>
          )}
          {showBasicInfoErrors && formData.sku.length > 64 && (
            <span className="form-error">Product code must be 64 characters or less</span>
          )}
        </div>

      </div>

      <div className="form-group">
        <label className="form-label">Product Images</label>
        <label className="category-image-upload">
          <input
            type="file"
            accept="image/*"
            className="category-image-input"
            onChange={handleProductImageChange}
          />
          {formData.productImages?.length ? (
            <div className="category-image-preview-wrap product-image-preview-card">
              <img
                src={formData.productImages[0]}
                alt="Product preview"
                className="category-image-preview product-image-preview-large"
              />
              <span className="category-image-name">{productImageName || 'Selected image'}</span>
              <button
                type="button"
                className="product-image-remove-btn"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setFormData((prev) => ({ ...prev, productImages: [] }));
                  setProductImageName('');
                }}
                aria-label="Remove product image"
                title="Remove image"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div className="category-image-placeholder">
              <Upload size={28} />
              <div>
                <p>Drag & drop images here</p>
                <span>or click to browse • One image only</span>
              </div>
            </div>
          )}
        </label>
      </div>
    </div>
  );

  const renderStep3Specifications = () => {
    const categoryName = formData.category || 'Default';
    const dynamicFieldsByCategory = {
      'K-Sink': [
        {
          key: 'numberOfBowls',
          label: 'Number of Bowls',
          type: 'select',
          options: ['Single', 'Double']
        },
        {
          key: 'material',
          label: 'Material',
          type: 'select',
          options: ['Stainless Steel', 'Granite Composite', 'Quarts']
        },
        {
          key: 'finish',
          label: 'Finish',
          type: 'select',
          options: ['Hairline', 'Satin', 'Honeycomb', 'Mirror']
        }
      ],
      'Water Pump': [
        { key: 'horsepower', label: 'Horsepower (HP)', placeholder: 'Enter horsepower (hp)' },
        {
          key: 'pumpType',
          label: 'Pump Type',
          type: 'select',
          options: ['Shollow Well', 'Booster', 'Submersible', 'Jet Jump']
        }
      ],
      'Water Tank': [
        { key: 'capacity', label: 'Capacity (Liters)', placeholder: 'Enter capacity (liters)' },
        {
          key: 'orientation',
          label: 'Orientation',
          type: 'select',
          options: ['Horizontal', 'Vertical']
        },
        {
          key: 'material',
          label: 'Material',
          type: 'select',
          options: ['Polyethylene', 'Stainless Steel', 'Fiberglass']
        }
      ],
      'Lights': [
        {
          key: 'wattage',
          label: 'Wattage',
          type: 'select',
          options: ['5W', '7W', '9W', '12W', '15W', '18W', '24W', '36W']
        },
        {
          key: 'colorTemperature',
          label: 'Color Temperature',
          type: 'select',
          options: ['Warm White', 'Cool White', 'Daylight']
        },
        {
          key: 'lightType',
          label: 'Type',
          type: 'select',
          options: ['Pin Light', 'Bulb', 'Panel', 'Tube', 'Spotlight', 'Chandelier']
        },
        { key: 'voltage', label: 'Voltage', placeholder: 'Enter voltage' }
      ],
      'Toilet Bowls': [
        {
          key: 'bowlType',
          label: 'Bowl Type',
          type: 'select',
          options: ['One-piece', 'Two-piece', 'Smart', 'Round', 'Elongated']
        },
        {
          key: 'material',
          label: 'Material',
          type: 'select',
          options: ['Vitreous China', 'Ceramic', 'Porcelain']
        },
        { key: 'color', label: 'Color', placeholder: 'e.g., White, Ivory', type: 'color' }
      ],
      'Doors': [
        { key: 'width', label: 'Width (cm)', placeholder: 'Enter width (cm)' },
        { key: 'height', label: 'Height (cm)', placeholder: 'Enter height (cm)' },
        {
          key: 'doorType',
          label: 'Door Type',
          type: 'select',
          options: ['Glass Panel', 'Classic', 'Curve Wooden', 'Flush', 'French']
        },
        {
          key: 'material',
          label: 'Material',
          type: 'select',
          options: ['Wood', 'MDF', 'PVC', 'Fiberglass', 'Metal']
        },
        { key: 'finish', label: 'Finish', placeholder: 'Search finish...', icon: Search }
      ],
      'Tiles': [
        {
          key: 'size',
          label: 'Size',
          type: 'select',
          options: ['20x20cm', '30x30cm', '30x60cm', '40x40cm', '60x60cm', '80x80cm']
        },
        {
          key: 'tileType',
          label: 'Tile Type',
          type: 'select',
          options: ['Granite', 'Ceramic', 'Porcelain', 'Vitrified', 'Mosaic']
        },
        {
          key: 'texture',
          label: 'Texture',
          type: 'select',
          options: ['Matte', 'Glossy', 'Rough', 'Embossed', 'Polished']
        },
        { key: 'color', label: 'Color', placeholder: 'e.g., White, Ivory', type: 'color' },
        { key: 'weight', label: 'Weight (kg)', placeholder: 'Enter weight (kg)' }
      ],
      'PVC Panel': [
        { key: 'texture', label: 'Texture', placeholder: 'Search texture...', icon: Search },
        { key: 'color', label: 'Color', placeholder: 'e.g., White, Ivory', type: 'color' },
        { key: 'weight', label: 'Weight (kg)', placeholder: 'Enter weight (kg)' }
      ]
    };

    const dynamicFields = dynamicFieldsByCategory[categoryName] || [];
    const updateField = (key, value) => setFormData({ ...formData, [key]: value });

    const addCustomAttribute = () => {
      const trimmedName = newAttributeName.trim();
      if (!trimmedName) return;
      const updatedAttributes = [
        ...(formData.customAttributes || []),
        {
          id: Date.now(),
          name: trimmedName,
          value: newAttributeValue.trim()
        }
      ];
      setFormData({ ...formData, customAttributes: updatedAttributes });
      setNewAttributeName('');
      setNewAttributeValue('');
    };

    const removeCustomAttribute = (attributeId) => {
      const updatedAttributes = (formData.customAttributes || []).filter((attr) => attr.id !== attributeId);
      setFormData({ ...formData, customAttributes: updatedAttributes });
    };

    return (
      <div className="product-wizard-content">
        <div className="specs-header">
          {categoryName !== 'Default' && (
            <span className="specs-pill">{categoryName}</span>
          )}
          <span className="specs-subtitle">Dynamic fields for this category</span>
        </div>

        {dynamicFields.length ? (
          <div className="specs-grid">
            {dynamicFields.map((field) => (
              <div key={field.key} className="form-group">
                <label className="form-label">{field.label}</label>
                {field.type === 'select' ? (
                  <StyledSelect
                    aria-label={field.label}
                    className="form-input wizard-input"
                    value={formData[field.key] || ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                  >
                    <option value="">Select {field.label.toLowerCase()}</option>
                    {field.options?.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </StyledSelect>
                ) : field.type === 'color' ? (
                  <input
                    type="text"
                    className="form-input wizard-input"
                    placeholder={field.placeholder}
                    value={formData[field.key] || ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                  />
                ) : field.icon ? (
                  <div className="input-with-icon">
                    <field.icon size={16} />
                    <input
                      type="text"
                      className="form-input wizard-input"
                      placeholder={field.placeholder}
                      value={formData[field.key] || ''}
                      onChange={(e) => updateField(field.key, e.target.value)}
                    />
                  </div>
                ) : (
                  <input
                    type="text"
                    className="form-input wizard-input"
                    placeholder={field.placeholder}
                    value={formData[field.key] || ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          <SystemState state="empty" compact icon={Info} title="No category-specific fields" message="This category uses the default fields. Add custom attributes below when needed." />
        )}

        <div className="specs-divider" />

        <div className="custom-attributes">
          <div className="custom-attributes-header">
            <h4>Custom Attributes</h4>
            <p>Add any additional specifications</p>
          </div>
          <div className="custom-attributes-row">
            <input
              type="text"
              className="form-input wizard-input"
              placeholder="Attribute name"
              value={newAttributeName}
              onChange={(e) => setNewAttributeName(e.target.value)}
            />
            <input
              type="text"
              className="form-input wizard-input"
              placeholder="Attribute value"
              value={newAttributeValue}
              onChange={(e) => setNewAttributeValue(e.target.value)}
            />
          </div>
          <button className="form-btn-secondary add-attribute-btn" type="button" onClick={addCustomAttribute}>
            <Plus size={16} />
            Add Attribute
          </button>
          {formData.customAttributes?.length ? (
            <div className="custom-attributes-list">
              {formData.customAttributes.map((attr) => (
                <div key={attr.id} className="custom-attribute-item">
                  <div>
                    <strong>{attr.name}</strong>
                    <span>{attr.value || '—'}</span>
                  </div>
                  <button
                    className="variant-remove-btn"
                    type="button"
                    onClick={() => removeCustomAttribute(attr.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  const renderStep4VariantsComponents = () => (
    <div className="product-wizard-content">
      <div className="variant-type-section">
        <h3 className="wizard-content-title">Product Type</h3>
        <div className="product-structure-grid">
          {[
            { value: 'Simple', title: 'Simple', subtitle: 'Single product, no variants' },
            { value: 'Variant', title: 'Variant', subtitle: 'Has sizes, colors, etc.' },
            { value: 'Bundle', title: 'Bundle / Kit', subtitle: 'Includes components' }
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              className={`product-structure-card ${
                formData.productStructure === option.value ? 'active' : ''
              }`}
              onClick={() => setFormData({ ...formData, productStructure: option.value })}
            >
              <div className="structure-title">{option.title}</div>
              <div className="structure-subtitle">{option.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      {formData.productStructure === 'Variant' && (
        <div className="variant-components-section">
          <div className="section-header-row">
            <div>
              <h4>Product Variants</h4>
              <p>Each variant has its own SKU, barcode, price, and stock</p>
            </div>
            <button className="um-btn-primary" type="button" onClick={addVariant}>
              <Plus size={16} />
              Add Variant
            </button>
          </div>
          {formData.variants && formData.variants.length > 0 ? (
            <div className="variants-list">
              {formData.variants.map((variant, index) => (
                <div key={variant.id} className="variant-item">
                  <div className="variant-header">
                    <h4>Variant {index + 1}</h4>
                    <button
                      className="variant-remove-btn"
                      onClick={() => removeVariant(variant.id)}
                      title="Remove variant"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Variant Name</label>
                      <input
                        type="text"
                        className="form-input wizard-input"
                        placeholder="e.g., Red Color, Large Size"
                        value={variant.name}
                        onChange={(e) => updateVariant(variant.id, 'name', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Variant SKU</label>
                      <input
                        type="text"
                        className="form-input wizard-input"
                        placeholder="e.g., TILE-RED-001"
                        value={variant.sku}
                        onChange={(e) => updateVariant(variant.id, 'sku', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Variant Price</label>
                    <div className="form-input-prefix">
                      <span className="prefix">₱</span>
                      <input
                        type="number"
                        className="form-input wizard-input"
                        placeholder="0.00"
                        value={variant.price}
                        onChange={(e) => { const v = Math.min(Math.max(parseFloat(e.target.value) || 0, 0), 999999); updateVariant(variant.id, 'price', v); }}
                        min="0"
                        max="999999"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <SystemState state="empty" compact icon={Layers} title="No variants yet" message="Add the first size, color, or other sellable option." actionLabel="Add variant" onAction={addVariant} actionIcon={Plus} />
          )}
        </div>
      )}

      {formData.productStructure === 'Bundle' && (
        <div className="variant-components-section">
          <div className="section-header-row">
            <div>
              <h4>Product Components</h4>
              <p>Items included in this bundle (stock deducted individually)</p>
            </div>
            <button className="um-btn-primary" type="button" onClick={addComponent}>
              <Plus size={16} />
              Add Component
            </button>
          </div>

          {formData.components && formData.components.length > 0 ? (
            <div className="components-list">
              {formData.components.map((component, index) => (
                <div key={component.id} className="component-item">
                  <div className="variant-header">
                    <h4>Component {index + 1}</h4>
                    <button
                      className="variant-remove-btn"
                      onClick={() => removeComponent(component.id)}
                      title="Remove component"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Component Name</label>
                      <input
                        type="text"
              className="form-input wizard-input"
                        placeholder="e.g., Faucet"
                        value={component.name}
                        onChange={(e) => updateComponent(component.id, 'name', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Quantity</label>
                      <input
                        type="number"
              className="form-input wizard-input"
                        placeholder="0"
                        value={component.quantity}
                        onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseInt(e.target.value) || 0, 0), 99999); updateComponent(component.id, 'quantity', v); }}
                        min="0"
                        max="99999"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <SystemState state="empty" compact icon={Grid} title="No bundle components yet" message="Add the items included with this product." actionLabel="Add component" onAction={addComponent} actionIcon={Plus} />
          )}
        </div>
      )}
    </div>
  );

  const renderStep5InventoryPricing = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Inventory & Pricing</h3>
      
      <div className="inventory-pricing-grid">
        <div className="ip-card">
          <div className="ip-card-header">
            <DollarSign size={18} />
            <h4>Pricing</h4>
          </div>

          <div className="form-group">
            <label className="form-label">Cost Price <span className="required-indicator">*</span></label>
            <div className="form-input-prefix">
              <span className="prefix">₱</span>
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="0.00"
                value={formData.cost}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseFloat(e.target.value) || 0, 0), 999999); setFormData({ ...formData, cost: v }); }}
                min="0"
                max="999999"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Selling Price <span className="required-indicator">*</span></label>
            <div className="form-input-prefix">
              <span className="prefix">₱</span>
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="0.00"
                value={formData.price}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseFloat(e.target.value) || 0, 0), 999999); setFormData({ ...formData, price: v }); }}
                min="0"
                max="999999"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Wholesale Price <span className="form-hint">(optional)</span></label>
            <div className="form-input-prefix">
              <span className="prefix">₱</span>
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="0.00"
                value={formData.wholesalePrice}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseFloat(e.target.value) || 0, 0), 999999); setFormData({ ...formData, wholesalePrice: v }); }}
                min="0"
                max="999999"
              />
            </div>
          </div>

        </div>

        <div className="ip-card">
          <div className="ip-card-header">
            <Package size={18} />
            <h4>Stock</h4>
          </div>

          <div className="form-group">
            <label className="form-label">{isEditingWizard ? 'Current Stock Quantity' : 'Initial Stock Quantity'} <span className="required-indicator">*</span></label>
            <div className="unit-input-row">
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="0"
                value={formData.initialStock}
                disabled={isEditingWizard}
                title={isEditingWizard ? 'Change stock through Stock Management' : undefined}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseInt(e.target.value) || 0, 0), 99999); setFormData({ ...formData, initialStock: v }); }}
                min="0"
                max="99999"
              />
              <span className="unit-label">units</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Reorder Level <span className="required-indicator">*</span></label>
            <div className="unit-input-row">
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="10"
                value={formData.reorderLevel}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseInt(e.target.value) || 0, 0), 99999); setFormData({ ...formData, reorderLevel: v }); }}
                min="0"
                max="99999"
              />
              <span className="unit-label">units</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Reorder Quantity <span className="required-indicator">*</span></label>
            <div className="unit-input-row">
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="50"
                value={formData.reorderQuantity}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseInt(e.target.value) || 0, 0), 99999); setFormData({ ...formData, reorderQuantity: v }); }}
                min="0"
                max="99999"
              />
              <span className="unit-label">units</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );

  const renderStep6Supplier = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Supplier</h3>
      {suppliersRead.loading && <InlineLoader label="Preparing suppliers" />}
      {suppliersRead.error && <SystemState state="error" compact message={suppliersRead.error} actionLabel="Retry" onAction={suppliersRead.reload} />}
      {(() => {
        const selectedSuppliers = Array.isArray(formData.suppliers) ? formData.suppliers : [];
        const getSupplierName = (supplier) => supplier?.name || supplier;
        const getSupplierNames = () =>
          selectedSuppliers.map((supplier) => getSupplierName(supplier)).filter(Boolean);
        const selectedNames = getSupplierNames();
        const matchingSupplierOptions = supplierOptions.filter((supplier) => supplierSupportsCategory(supplier, formData.category));
        const filteredSupplierOptions = matchingSupplierOptions.filter((supplier) =>
          supplier.company.toLowerCase().includes(supplierQuery.toLowerCase())
        );

        const goToAddSupplier = () => {
          setShowSupplierDropdown(false);
          setSupplierQuery('');
          setShowSupplierCreateModal(true);
        };

        const removeSupplier = (name) => {
          const updatedSuppliers = selectedSuppliers.filter((supplier) => getSupplierName(supplier) !== name);
          setFormData({ ...formData, suppliers: updatedSuppliers });
        };

        const addSupplier = (supplier) => {
          if (!supplier?.company) return;
          if (selectedNames.includes(supplier.company)) return;
          setFormData({
            ...formData,
            suppliers: [
              ...selectedSuppliers,
              {
                supplierId: supplier._id,
                name: supplier.company,
                contact: supplier.contactPerson || '',
                phone: supplier.phone || '',
                cost: Math.max(0, Number(formData.cost) || 0)
              }
            ]
          });
          setSupplierQuery('');
        };

        const updateSupplierCost = (name, value) => {
          const nextValue = value === '' ? '' : Math.max(0, Number(value) || 0);
          setFormData({
            ...formData,
            suppliers: selectedSuppliers.map((supplier) => (
              getSupplierName(supplier) === name
                ? { ...supplier, cost: nextValue }
                : supplier
            ))
          });
        };

        return (
      <div className="supplier-section">
        <div className="supplier-select">
          <button
            type="button"
            className="supplier-select-trigger"
            onClick={() => setShowSupplierDropdown(!showSupplierDropdown)}
          >
            <span>
              {selectedNames.length
                ? `${selectedNames.length} supplier${selectedNames.length > 1 ? 's' : ''} selected`
                : 'Search and select supplier...'}
            </span>
            <ChevronDown size={18} className={showSupplierDropdown ? 'supplier-chevron open' : 'supplier-chevron'} />
          </button>

          {showSupplierDropdown && (
            <div className="supplier-dropdown">
              <div className="supplier-search">
                <Search size={16} />
                <input
                  type="text"
                  className="form-input wizard-input"
                  placeholder="Search and select supplier..."
                  value={supplierQuery}
                  onChange={(e) => setSupplierQuery(sanitizeSearchInput(e.target.value))}
                  maxLength={SEARCH_MAX_LENGTH}
                />
              </div>
              <div className="supplier-options">
                {filteredSupplierOptions.length ? (
                  filteredSupplierOptions.map((supplier) => {
                    const isSelected = selectedNames.includes(supplier.company);
                    return (
                      <button
                        key={supplier._id}
                        type="button"
                        className={`supplier-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          if (isSelected) {
                            removeSupplier(supplier.company);
                          } else {
                            addSupplier(supplier);
                          }
                        }}
                      >
                        <span>{supplier.company}</span>
                        <span className="supplier-option-status">
                          {isSelected ? 'Selected' : 'Select'}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <InlineEmptyState icon={Package} title={matchingSupplierOptions.length ? 'No suppliers match this search' : 'No suppliers for this category'} message={matchingSupplierOptions.length ? 'Try another supplier name.' : `No active suppliers provide ${formData.category}.`} />
                )}
              </div>
            </div>
          )}
        </div>

        {selectedSuppliers.length > 0 ? (
          <div className="supplier-cards">
            {selectedSuppliers.map((supplier) => (
              <div key={getSupplierName(supplier)} className="supplier-card">
                <div className="supplier-card-header">
                  <h5>{getSupplierName(supplier)}</h5>
                  <button type="button" onClick={() => removeSupplier(getSupplierName(supplier))} aria-label={`Remove ${getSupplierName(supplier)}`}>
                    <X size={16} />
                  </button>
                </div>
                <label className="supplier-cost-field">
                  <span>Purchase cost for this supplier</span>
                  <div>
                    <span>₱</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={supplier?.cost ?? formData.cost ?? ''}
                      onChange={(event) => updateSupplierCost(getSupplierName(supplier), event.target.value)}
                      aria-label={`Purchase cost from ${getSupplierName(supplier)}`}
                    />
                  </div>
                </label>
              </div>
            ))}
          </div>
        ) : (
          <SystemState state="empty" compact icon={Package} title="No suppliers assigned yet" message="Search above to link an existing supplier, or add a new supplier." actionLabel="Add supplier" onAction={goToAddSupplier} actionIcon={Plus} />
        )}
      </div>
        );
      })()}
    </div>
  );

  const renderStep7ReviewSummary = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Review & Save</h3>

      <div className="review-card">
        <div className="review-card-header">
          <Package size={18} />
          <h4>Basic Information</h4>
        </div>
        <div className="review-grid">
          <div className="review-item">
            <span>Category:</span>
            <strong>{formData.category || '—'}</strong>
          </div>
          <div className="review-item">
            <span>Product Name:</span>
            <strong>{formData.productName || '—'}</strong>
          </div>
          <div className="review-item">
            <span>Product Code:</span>
            <strong>{formData.sku || '—'}</strong>
          </div>
          <div className="review-item">
            <span>Barcode:</span>
            <strong>{formData.barcode || '—'}</strong>
          </div>
          <div className="review-item">
            <span>Brand:</span>
            <strong>{formData.brand || '—'}</strong>
          </div>
          <div className="review-item">
            <span>Type:</span>
            <span className="review-pill">{formData.productStructure || 'Simple'}</span>
          </div>
        </div>
      </div>

      <div className="review-card">
        <div className="review-card-header">
          <DollarSign size={18} />
          <h4>Pricing & Inventory</h4>
        </div>
        <div className="review-grid">
          <div className="review-item">
            <span>Cost Price:</span>
            <strong>₱{formData.cost || '0'}</strong>
          </div>
          <div className="review-item">
            <span>Selling Price:</span>
            <strong>₱{formData.price || '0'}</strong>
          </div>
          <div className="review-item">
            <span>Initial Stock:</span>
            <strong>{formData.initialStock || '0'} units</strong>
          </div>
          <div className="review-item">
            <span>Reorder Level:</span>
            <strong>{formData.reorderLevel || '—'}</strong>
          </div>
        </div>
      </div>

      <div className="review-card">
        <div className="review-card-header">
          <Package size={18} />
          <h4>Suppliers ({formData.suppliers?.length || 0})</h4>
        </div>
        {formData.suppliers?.length ? (
          <div className="review-supplier-list">
            {formData.suppliers.map((supplier) => (
              <div key={supplier.name} className="review-supplier-row">
                <span>{supplier.name}</span>
                <strong>₱{Number(supplier.cost ?? formData.cost ?? 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
              </div>
            ))}
          </div>
        ) : (
          <SystemState state="empty" compact icon={Package} title="No suppliers assigned" message="You can still save the product and link a supplier later." />
        )}
      </div>
    </div>
  );

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return renderStep1Classification();
      case 2:
        return renderStep2BasicInfo();
      case 3:
        return renderStep3Specifications();
      case 4:
        return renderStep4VariantsComponents();
      case 5:
        return renderStep5InventoryPricing();
      case 6:
        return renderStep6Supplier();
      case 7:
        return renderStep7ReviewSummary();
      default:
        return renderStep1Classification();
    }
  };

  const ProductCard = ({ product }) => (
    <div className="mobile-product-card">
      <div className="mobile-card-header">
        <div
          className="mobile-card-menu"
          ref={el => productMenuRefs.current[product._id] = el}
        >
          <ActionMenuButton
                          expanded={openMenu === product._id}
                          label={`Actions for ${product.name || 'product'}`}
                          onClick={(event) => toggleActionMenu(product._id, event.currentTarget)}
                        />
          {openMenu === product._id && renderProductActionMenu(product)}
        </div>
      </div>

      <div className="mobile-card-body">
        <div className="mobile-product-main">
          <div className="mobile-product-info">
            <h3 className="mobile-product-name">{product.name}</h3>
            <p className="mobile-product-brand">{product.brand || 'N/A'} • {product.detail || getProductDetail(product)}</p>
          </div>
        </div>

        <div className="mobile-product-meta">
          <div className="mobile-meta-row">
            <span className="mobile-meta-label">SKU:</span>
            <span className="sku-text">{product.sku}</span>
          </div>
          <div className="mobile-meta-row">
            <span className="mobile-meta-label">Category:</span>
            <span className="mobile-meta-value">
              {product.category} - {product.subcategory}
            </span>
          </div>
          <div className="mobile-meta-row">
            <span className="mobile-meta-label">Size:</span>
            <span className="mobile-meta-value">{product.size}</span>
          </div>
        </div>

        <div className="mobile-card-footer">
          <div className="mobile-price-section">
            <div className="mobile-price-row">
              <span className="mobile-price-label">Cost:</span>
              <span className="mobile-price-value">₱{product.cost.toLocaleString()}</span>
            </div>
            <div className="mobile-price-row">
              <span className="mobile-price-label">Price:</span>
              <span className="mobile-price-value price-highlight">₱{product.price.toLocaleString()}</span>
            </div>
          </div>
          <div className="mobile-stock-section">
            <span className="stock-label">{product.stock} {product.unit || 'pcs'}</span>
            <span className={`status-badge ${getStatusClass(resolveStatus(product))}`}>
              {resolveStatus(product)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

return (
    <div className="catalog-page">
      {/* ERROR NOTIFICATION */}
      {error && (
        <div style={{
          padding: '12px 16px',
          marginBottom: '16px',
          backgroundColor: '#fee2e2',
          color: '#991b1b',
          borderRadius: '4px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>{error}</span>
          <button 
            onClick={() => setError(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px' }}
          >
            ×
          </button>
        </div>
      )}

      {/* PAGE HEADER */}
      <div className="catalog-header">
        <div className="catalog-header-left">
          <h1>Product Catalog</h1>
          <p>Manage your products, inventory, and pricing</p>
        </div>
        <div className="catalog-header-actions">
          <button
            className="catalog-action-btn export-btn owner-export-icon-btn"
            onClick={handleExportProducts}
            type="button"
            aria-label="Export products"
            title="Export products"
          >
            <Upload size={18} />
          </button>
          {/* Removed filter with settings UI */}
          <button
            className="catalog-action-btn add-btn"
            onClick={() => {
              setIsEditingWizard(false);
              setEditWizardProductId(null);
              resetForm();
              setShowAddProductModal(true);
            }}
          >
            <Plus size={18} />
            Add Product
          </button>
        </div>
      </div>

      {/* LOADING STATE */}
      {loading ? (
        <LoadingSkeleton rows={7} label="Loading products" />
      ) : loadError && products.length === 0 ? (
        <SystemState state="error" title="Products could not be loaded" message={loadError} actionLabel="Retry" onAction={fetchProducts} />
      ) : (
        <>
          {productsQuery.isFetching && !loading && <InlineLoader label="Refreshing products..." />}
          {loadError && <SystemState state="error" compact title="Product data may be out of date" message={loadError} actionLabel="Retry" onAction={fetchProducts} />}
          <div className="catalog-results-panel">
          <div className="products-table-wrapper desktop-view">
            <div className="catalog-table-header">
              <div className="catalog-table-title-wrap">
                <Package size={20} />
                <div>
                  <div className="catalog-table-title-row">
                    <h2 className="catalog-table-title">Products</h2>
                    <span className="count-badge">{filteredList.length}</span>
                  </div>
                  <p className="catalog-table-subtitle">All items available for sale</p>
                </div>
              </div>

              <div className="search-filter-right">
                <div className="search-box1">
                  <Search size={20} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search by name, SKU or category..."
                    className="search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                  {searchQuery && (
                    <button className="clear-btn" onClick={() => setSearchQuery('')}>
                      <X size={16} />
                    </button>
                  )}
                </div>

                <div className="filter-dropdowns">
                  <div className="filter-dropdown-container">
                    <button
                      className={`filter-dropdown-btn ${(categoryFilter !== 'all' || showCategoryDropdown) ? 'active' : ''}`}
                      onClick={() => {
                        setShowCategoryDropdown(!showCategoryDropdown);
                        setShowStockDropdown(false);
                      }}
                    >
                      <span>{categoryFilter === 'all' ? 'All Categories' : categoryFilter}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showCategoryDropdown && (
                      <div className="filter-dropdown-menu">
                        {categoryFilters.map((cat, index) => (
                          <button
                            key={index}
                            className={`filter-dropdown-item ${
                              (cat === 'All Categories' && categoryFilter === 'all') ||
                              cat === categoryFilter
                                ? 'active'
                                : ''
                            }`}
                            onClick={() => {
                              setCategoryFilter(cat === 'All Categories' ? 'all' : cat);
                              setShowCategoryDropdown(false);
                            }}
                          >
                            {(cat === 'All Categories' && categoryFilter === 'all') ||
                            (cat !== 'All Categories' && cat === categoryFilter) ? (
                              <span className="checkmark">✓</span>
                            ) : null}
                            <span>{cat}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="filter-dropdown-container">
                    <button
                      className={`filter-dropdown-btn ${(stockFilter !== 'all' || showStockDropdown) ? 'active' : ''}`}
                      onClick={() => {
                        setShowStockDropdown(!showStockDropdown);
                        setShowCategoryDropdown(false);
                      }}
                    >
                      <span>{stockFilter === 'all' ? 'All Stock Status' : stockFilter}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showStockDropdown && (
                      <div className="filter-dropdown-menu">
                        {stockStatuses.map((status, index) => (
                          <button
                            key={index}
                            className={`filter-dropdown-item ${
                              (status === 'All Stock Status' && stockFilter === 'all') ||
                              status === stockFilter
                                ? 'active'
                                : ''
                            }`}
                            onClick={() => {
                              setStockFilter(status === 'All Stock Status' ? 'all' : status);
                              setShowStockDropdown(false);
                            }}
                          >
                            {(status === 'All Stock Status' && stockFilter === 'all') ||
                            (status !== 'All Stock Status' && status === stockFilter) ? (
                              <span className="checkmark">✓</span>
                            ) : null}
                            <span>{status}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            {/* TABLE */}
            <div className="products-table-scroll">
              <table className="products-table">
              <thead>
                <tr>
                  <th className="product-col">Product</th>
                  <th className="category-col">Category</th>
                  <th className="price-col">Price</th>
                  <th className="stock-col">On hand</th>
                  <th className="status-col">Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProductList.length ? visibleProductList.map(product => (
                  <tr key={product._id} className="product-row">
                    <td className="product-col">
                      <div className="product-info">
                        <div className="product-details">
                          <div className="product-name">{product.name}</div>
                          <div className="product-sku-pill">{product.sku || 'N/A'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="category-col">
                      <div className="category-info">
                        <div className="category-main">{product.category}</div>
                        <div className="category-sub">{product.subcategory}</div>
                      </div>
                    </td>
                    <td className="price-col">
                      <span className="price-value">₱{product.price.toLocaleString()}</span>
                    </td>
                    <td className="stock-col">
                      <span className="stock-value">{product.stock} {product.unit || 'pcs'}</span>
                    </td>
                    <td className="status-col">
                      <span className={`status-badge ${getStatusClass(resolveStatus(product))}`}>
                        {resolveStatus(product)}
                      </span>
                    </td>
                    <td className="actions-col">
                      <div
                        style={{ position: 'relative' }}
                        ref={el => productMenuRefs.current[product._id] = el}
                      >
                        <ActionMenuButton
                          expanded={openMenu === product._id}
                          label={`Actions for ${product.name || 'product'}`}
                          onClick={(event) => toggleActionMenu(product._id, event.currentTarget)}
                        />
                        {openMenu === product._id && renderProductActionMenu(product)}
                      </div>
                    </td>
                  </tr>
                )) : (
                  <TableStateRow
                    colSpan={6}
                    state="empty"
                    icon={Package}
                    title={products.length ? 'No products match these filters' : 'No products yet'}
                    message={products.length ? 'Clear the search and filters to see every product.' : 'Add the first product to start tracking inventory and sales.'}
                    actionLabel={products.length ? 'Clear filters' : 'Add Product'}
                    onAction={products.length ? () => { setSearchQuery(''); setCategoryFilter('all'); setStockFilter('all'); } : () => { resetForm(); setShowAddProductModal(true); }}
                    actionIcon={products.length ? X : Plus}
                  />
                )}
              </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARD VIEW WITH INTEGRATED SEARCH AND FILTERS */}
          <div className="mobile-view">
            {/* SEARCH AND FILTER - INSIDE MOBILE CONTAINER */}
            <div className="mobile-search-filter-bar">
              {/* PRODUCTS COUNT */}
              <div className="products-count-inside">
                <h2>Products</h2>
                <span className="count-badge">{filteredList.length}</span>
              </div>

              <div className="search-box">
                <Search size={20} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search products..."
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
                  maxLength={SEARCH_MAX_LENGTH}
                />
                {searchQuery && (
                  <button className="clear-btn" onClick={() => setSearchQuery('')}>
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="filter-dropdowns-mobile">
                <div className="filter-dropdown-container">
                  <button
                    className={`filter-dropdown-btn ${(categoryFilter !== 'all' || showCategoryDropdown) ? 'active' : ''}`}
                    onClick={() => {
                      setShowCategoryDropdown(!showCategoryDropdown);
                      setShowStockDropdown(false);
                    }}
                  >
                    <span>{categoryFilter === 'all' ? 'Category' : categoryFilter}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showCategoryDropdown && (
                    <div className="filter-dropdown-menu">
                      {categoryFilters.map((cat, index) => (
                        <button
                          key={index}
                          className={`filter-dropdown-item ${
                            (cat === 'All Categories' && categoryFilter === 'all') ||
                            cat === categoryFilter
                              ? 'active'
                              : ''
                          }`}
                          onClick={() => {
                            setCategoryFilter(cat === 'All Categories' ? 'all' : cat);
                            setShowCategoryDropdown(false);
                          }}
                        >
                          {(cat === 'All Categories' && categoryFilter === 'all') ||
                          (cat !== 'All Categories' && cat === categoryFilter) ? (
                            <span className="checkmark">✓</span>
                          ) : null}
                          <span>{cat}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="filter-dropdown-container">
                  <button
                    className={`filter-dropdown-btn ${(stockFilter !== 'all' || showStockDropdown) ? 'active' : ''}`}
                    onClick={() => {
                      setShowStockDropdown(!showStockDropdown);
                      setShowCategoryDropdown(false);
                    }}
                  >
                    <span>{stockFilter === 'all' ? 'All Stock Status' : stockFilter}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showStockDropdown && (
                    <div className="filter-dropdown-menu">
                      {stockStatuses.map((status, index) => (
                        <button
                          key={index}
                          className={`filter-dropdown-item ${
                            (status === 'All Stock Status' && stockFilter === 'all') ||
                            status === stockFilter
                              ? 'active'
                              : ''
                          }`}
                          onClick={() => {
                            setStockFilter(status === 'All Stock Status' ? 'all' : status);
                            setShowStockDropdown(false);
                          }}
                        >
                          {(status === 'All Stock Status' && stockFilter === 'all') ||
                          (status !== 'All Stock Status' && status === stockFilter) ? (
                            <span className="checkmark">✓</span>
                          ) : null}
                          <span>{status}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* MOBILE CARDS */}
            <div className="mobile-cards-container">
              {visibleProductList.map(product => (
                <ProductCard key={product._id} product={product} />
              ))}
              {!visibleProductList.length && (
                <SystemState
                  state="empty"
                  compact
                  icon={Package}
                  title={products.length ? 'No products match these filters' : 'No products yet'}
                  message={products.length ? 'Clear the search and filters to see every product.' : 'Add the first product to begin.'}
                  actionLabel={products.length ? 'Clear filters' : 'Add Product'}
                  onAction={products.length ? () => { setSearchQuery(''); setCategoryFilter('all'); setStockFilter('all'); } : () => { resetForm(); setShowAddProductModal(true); }}
                  actionIcon={products.length ? X : Plus}
                />
              )}
            </div>

          </div>
          {filteredList.length > 0 && (
            <div className="st-pagination">
              <span className="st-pagination-info">
                Showing {visibleProductList.length} of {filteredList.length} products
              </span>
              {visibleProductList.length < filteredList.length && (
                <div className="st-pagination-controls">
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setVisibleProductCount((count) => count + 10)}
                  >
                    See More
                  </button>
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setVisibleProductCount(filteredList.length)}
                  >
                    Show All
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </>
      )}

      {/* MODALS - RENDERED INLINE TO AVOID REACT ERRORS */}
      {viewModalProduct && (() => {
        const metrics = getStockMetrics(viewModalProduct);
        const statusLabel = formatStatusLabel(resolveStatus(viewModalProduct));

        return (
        <div className="pc-modal-overlay">
          <div className="pc-modal product-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="product-detail-modal-header">
              <div className="product-detail-heading">
                <div className="product-detail-icon"><Package size={24} /></div>
                <div>
                  <h2>{viewModalProduct.name}</h2>
                  <p>SKU {viewModalProduct.sku || 'N/A'}</p>
                </div>
              </div>
              <button className="product-detail-close" onClick={handleCloseViewModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            <div className="product-detail-body">
              <div className="product-detail-badges">
                <span className={`detail-badge ${getStatusClass(resolveStatus(viewModalProduct))}`}>{statusLabel}</span>
                <span className="detail-badge category">{viewModalProduct.category || 'Uncategorized'}</span>
              </div>

              <section className="stock-level-card">
                <div className="stock-level-top">
                  <div className="stock-level-title">
                    <Layers size={18} />
                    <span>Stock vs reorder point</span>
                  </div>
                  <strong>{metrics.stockPercent}%</strong>
                </div>
                <div className="stock-progress-track">
                  <div className={`stock-progress-fill ${getStatusClass(resolveStatus(viewModalProduct))}`} style={{ width: `${metrics.stockPercent}%` }} />
                </div>
                <div className="stock-progress-labels">
                  <span>0</span>
                  <span>Reorder point {metrics.reorderPoint}</span>
                </div>
              </section>

              <section className="stock-summary-card">
                <div className="stock-summary-item">
                  <span>On hand</span>
                  <strong>{metrics.currentStock} {metrics.unit}</strong>
                </div>
                <div className="stock-summary-item">
                  <span>Vs reorder</span>
                  <strong className={metrics.vsReorder < 0 ? 'negative' : 'positive'}>{metrics.vsReorder}</strong>
                </div>
                <div className="stock-summary-item">
                  <span>Stock value</span>
                  <strong>{formatPeso(metrics.stockValue)}</strong>
                </div>
              </section>

              <div className="detail-info-grid">
                <section className="detail-info-card">
                  <h3>Product Information</h3>
                  <div className="detail-info-row"><span>Category</span><strong>{viewModalProduct.category || 'N/A'}</strong></div>
                  <div className="detail-info-row"><span>Unit price</span><strong>{formatPeso(metrics.unitPrice)}</strong></div>
                  <div className="detail-info-row"><span>Unit</span><strong>{metrics.unit}</strong></div>
                </section>

                <section className="detail-info-card">
                  <h3>Stock Levels</h3>
                  <div className="detail-info-row"><span>Reorder point</span><strong>{metrics.reorderPoint} {metrics.unit}</strong></div>
                  <div className="detail-info-row"><span>Reorder value</span><strong>{formatPeso(metrics.reorderValue)}</strong></div>
                </section>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
      {editingProduct && (
        <div className="pc-modal-overlay">
          <div className="pc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Edit Product</h2>
                <p className="um-modal-subtitle">{editingProduct.sku}</p>
              </div>
              <button className="um-modal-close" onClick={handleCancelEdit} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <div className="um-modal-body">
              <div className="edit-form">
                <div className="form-section">
                  <h4 className="form-section-title">Basic Information</h4>
                  <div className="form-group">
                    <label className="form-label">Product Name</label>
                    <input type="text" className="form-input wizard-input" value={editingProduct.name} onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Description</label>
                    <textarea className="form-textarea wizard-textarea" value={editingProduct.description || ''} onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })} />
                  </div>
                </div>
                <div className="form-section">
                  <h4 className="form-section-title">Pricing</h4>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Cost Price</label>
                      <div className="form-input-prefix">
                        <span className="prefix">₱</span>
                        <input type="number" className="form-input wizard-input" value={editingProduct.cost} onChange={(e) => { const v = parseFloat(e.target.value) || 0; setEditingProduct({ ...editingProduct, cost: Math.min(Math.max(v, 0), 999999) }); }} min="0" max="999999" />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Selling Price</label>
                      <div className="form-input-prefix">
                        <span className="prefix">₱</span>
                        <input type="number" className="form-input wizard-input" value={editingProduct.price} onChange={(e) => { const v = parseFloat(e.target.value) || 0; setEditingProduct({ ...editingProduct, price: Math.min(Math.max(v, 0), 999999) }); }} min="0" max="999999" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-secondary" onClick={handleCancelEdit} disabled={submitting}>Cancel</button>
              <button className="um-btn-primary" onClick={handleSaveEdit} disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </div>
        </div>
      )}
      {/* Manage variants and archive UI removed */}

      {/* ADD PRODUCT MODAL - MULTI-STEP WIZARD */}
      {showAddProductModal && (
        <div className="pc-modal-overlay">
          <div className="pc-modal-wide" onClick={(e) => e.stopPropagation()}>
            {showSupplierCreateModal && (
              <SupplierCreateModal
                category={formData.category}
                availableCategories={categorySelectOptions}
                onClose={() => setShowSupplierCreateModal(false)}
                onCreated={(supplier) => {
                  setSupplierOptions((previous) => [...previous.filter((entry) => entry._id !== supplier._id), supplier]);
                  const matchesCategory = supplierSupportsCategory(supplier, formData.category);
                  if (matchesCategory) setFormData((previous) => ({
                    ...previous,
                    suppliers: [...(previous.suppliers || []), {
                      supplierId: supplier._id, name: supplier.company,
                      contact: supplier.contactPerson || '', phone: supplier.phone || '',
                      cost: Math.max(0, Number(previous.cost) || 0)
                    }]
                  }));
                  setShowSupplierCreateModal(false);
                  notify.success(matchesCategory
                    ? `Supplier "${supplier.company}" added and linked to this product draft.`
                    : `Supplier "${supplier.company}" added. It does not supply this product category.`);
                }}
              />
            )}
            {showCategoryCreateModal && (
              <div className="category-create-overlay" onClick={() => {
                if (categorySave.processing) return;
                setShowCategoryCreateModal(false);
                resetCategoryCreateForm();
              }}>
                <div className="um-modal category-create-modal" onClick={(e) => e.stopPropagation()}>
                  <div className="um-modal-header">
                    <div>
                      <h2 className="um-modal-title">{editingCategoryId ? 'Edit Category' : 'Add Category'}</h2>
                      <p className="um-modal-subtitle">
                        {editingCategoryId ? 'Update this saved category for your products.' : 'Create a new category and use it in this product.'}
                      </p>
                    </div>
                    <button
                      className="um-modal-close"
                      onClick={() => {
                        setShowCategoryCreateModal(false);
                        resetCategoryCreateForm();
                      }}
                      aria-label={editingCategoryId ? 'Close edit category modal' : 'Close add category modal'}
                      disabled={categorySave.processing}
                      type="button"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="um-modal-body">
                    <div className="form-group">
                      <label className="form-label">Category Name</label>
                      <input
                        type="text"
                        className="form-input wizard-input"
                        placeholder="Enter category name"
                        value={newCategoryName}
                        disabled={categorySave.processing}
                        onChange={(e) => {
                          const nextValue = e.target.value.replace(/[^A-Za-z\s]/g, '');
                          setNewCategoryName(nextValue.slice(0, 64));
                        }}
                        maxLength={64}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Description</label>
                      <textarea
                        className="form-textarea wizard-textarea"
                        placeholder="Enter a short category description"
                        value={newCategoryDescription}
                        disabled={categorySave.processing}
                        onChange={(e) => setNewCategoryDescription(e.target.value)}
                        maxLength={500}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Category Image</label>
                      <label className="category-image-upload" htmlFor="category-image-upload">
                        <input
                          id="category-image-upload"
                          ref={categoryImageInputRef}
                          disabled={categorySave.processing}
                          type="file"
                          accept="image/*"
                          className="category-image-input"
                          onChange={handleCategoryImageChange}
                        />
                        {newCategoryImage ? (
                          <div className="category-image-preview-wrap">
                            <img src={newCategoryImage} alt="Category preview" className="category-image-preview" />
                            <span className="category-image-name">{newCategoryImageName || 'Selected image'}</span>
                          </div>
                        ) : (
                          <div className="category-image-placeholder">
                            <Upload size={18} />
                            <span>Upload category image</span>
                          </div>
                        )}
                      </label>
                      {readingCategoryImage && <InlineLoader label="Reading image..." />}
                      {(newCategoryImage || readingCategoryImage) && (
                        <button
                          type="button"
                          className="category-image-remove"
                          onClick={handleRemoveCategoryImage}
                          disabled={categorySave.processing}
                        >
                          <X size={16} /> Remove Image
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="um-modal-footer">
                    <button
                      className="um-btn-secondary"
                      disabled={categorySave.processing}
                      onClick={() => {
                        setShowCategoryCreateModal(false);
                        resetCategoryCreateForm();
                      }}
                      type="button"
                    >
                      Cancel
                    </button>
                    <ProcessingButton className="um-btn-primary" onClick={handleCreateCategory}
                      processing={categorySave.processing} processingLabel="Saving category..." disabled={readingCategoryImage}>
                      {editingCategoryId ? 'Save Changes' : 'Add Category'}
                    </ProcessingButton>
                  </div>
                </div>
              </div>
            )}

            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">{isEditingWizard ? 'Edit Product' : 'Add New Product'}</h2>
                <p className="um-modal-subtitle">
                  Step {visibleStepIndex + 1} of {steps.length}: {steps[visibleStepIndex].label}
                </p>
              </div>
              <button 
                className="um-modal-close"
                onClick={handleCloseModal}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <div className="um-modal-body" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
              {/* Step Indicator */}
              <div
                className="product-wizard-steps"
                ref={stepsContainerRef}
                style={{ '--wizard-progress': `${progressPercent}%` }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {steps.map((step) => (
                  <div
                    key={step.actualStep}
                    className="wizard-step-item"
                    data-step={step.number}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <span
                      className={`step-number ${
                        step.actualStep < currentStep
                          ? 'completed'
                          : step.actualStep === currentStep
                          ? 'active'
                          : ''
                      }`}
                    >
                      {step.number}
                    </span>
                    <span className="step-label">{step.label}</span>
                  </div>
                ))}
                <div className="wizard-progress" />
              </div>

              {/* Current Step Content */}
              {error && <SystemState state="error" compact title="Product not saved" message={error} />}
              {renderStep()}
            </div>

            <div className={`um-modal-footer ${currentStep === 1 ? 'wizard-footer-step1' : ''}`}>
              {currentStep === 1 && (
                <>
                  <button
                    className="um-btn-secondary"
                    onClick={handleEditStep1Category}
                    disabled={submitting || !formData.category}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    className="um-btn-danger-outline"
                    onClick={handleRemoveStep1Category}
                    disabled={submitting || !formData.category}
                    type="button"
                  >
                    Remove
                  </button>
                </>
              )}
              <div className="wizard-footer-actions">
                <button 
                  className="um-btn-secondary" 
                  onClick={handleVisiblePreviousStep}
                  disabled={currentStep === 1 || submitting}
                >
                  Previous
                </button>
                <button className="um-btn-secondary" onClick={handleCloseModal} disabled={submitting}>
                  Cancel
                </button>
                <button 
                  className="um-btn-primary"
                  onClick={handleVisibleNextStep}
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : isFinalVisibleStep ? (isEditingWizard ? 'Save Changes' : 'Add Product') : 'Next'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default ProductCatalog;
