import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Plus,
  MoreVertical,
  MoreHorizontal,
  Eye,
  Edit,
  Trash2,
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
import { useNavigate } from 'react-router-dom';
import { productAPI, supplierAPI } from '../../../services/api';
import { confirmAction, notify } from '../../../services/notify';
import '../CSS/ProductCatalog.css';
import '../CSS/UserManagement.css';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';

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

const ProductCatalog = () => {
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState(null);
  const productMenuRefs = useRef({});
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showStockDropdown, setShowStockDropdown] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showCategoryCreateModal, setShowCategoryCreateModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');
  const [newCategoryImage, setNewCategoryImage] = useState('');
  const [newCategoryImageName, setNewCategoryImageName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [productImageName, setProductImageName] = useState('');
  const [showBasicInfoErrors, setShowBasicInfoErrors] = useState(false);
  const [_showBrandInput, _setShowBrandInput] = useState(false);
  const [_newBrandName, _setNewBrandName] = useState('');
  const [newAttributeName, setNewAttributeName] = useState('');
  const [newAttributeValue, setNewAttributeValue] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [supplierQuery, setSupplierQuery] = useState('');
  
  const [isEditingWizard, setIsEditingWizard] = useState(false);
  const [editWizardProductId, setEditWizardProductId] = useState(null);
  const settingsMenuRef = useRef(null);
  const stepsContainerRef = useRef(null);

  // Modal states
  const [viewModalProduct, setViewModalProduct] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);

  // API states
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Fetch products on mount
  useEffect(() => {
    fetchProducts();

    const loadCategories = async () => {
      try {
        const data = await productAPI.getCategories();
        const mergedByName = new Map();

        initialCategoryOptions.forEach((category) => {
          mergedByName.set(category.name.toLowerCase(), category);
        });

        data.forEach((category) => {
          mergedByName.set(category.name.toLowerCase(), {
            _id: category._id,
            name: category.name,
            description: category.description || 'Custom category',
            type: category.type || 'Default',
            image: category.image || DEFAULT_CATEGORY_IMAGE,
            icon: Package
          });
        });

      setCategoryOptions(Array.from(mergedByName.values()));
      } catch (err) {
        console.error('Failed to fetch categories:', err);
      }
    };

    loadCategories();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await productAPI.getAll();
      setProducts(
        (data || []).map((product) => ({
          ...product,
          productImages: Array.isArray(product.productImages) && product.productImages.length
            ? product.productImages
            : [DEFAULT_PRODUCT_IMAGE]
        }))
      );
    } catch (err) {
      console.error('Failed to fetch products:', err);
      setError(err.response?.data?.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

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

  const [categoryOptions, setCategoryOptions] = useState(initialCategoryOptions);
  const categorySelectOptions = Array.from(
    new Set([...legacyCategories, ...categoryOptions.map((option) => option.name)])
  );
  const isDefaultCategoryImage = (image) => String(image || '').trim() === DEFAULT_CATEGORY_IMAGE;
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
  const [supplierOptions, setSupplierOptions] = useState([]);

  useEffect(() => {
    const loadSuppliers = async () => {
      try {
        const list = await supplierAPI.getAll();
        const activeNames = list
          .filter((s) => s.status === 'Active')
          .map((s) => s.company)
          .filter(Boolean);
        setSupplierOptions(activeNames);
      } catch (err) {
        console.error('Failed to load suppliers', err);
      }
    };
    loadSuppliers();
  }, []);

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

      return true;
    }

    if (currentStep === 6) {
      const selectedSuppliers = Array.isArray(formData.suppliers) ? formData.suppliers : [];
      if (selectedSuppliers.length < 1) {
        notify.warning('Please select at least one supplier.');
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
    const stock = Number(product?.stock ?? 0);
    const reorderLevel = Math.max(Number(product?.reorderLevel ?? product?.reorderPoint ?? 26), 26);
    const status = product?.status;

    if (stock <= 0) return 'Out of Stock';
    if (stock <= reorderLevel) return 'Low Stock';
    if (status === 'Overstocked') return 'Overstocked';
    return 'In Stock';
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
  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedProducts = filteredList.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, stockFilter]);

  const getStatusClass = (status) => {
    switch (status) {
      case 'In Stock':
        return 'in-stock';
      case 'Low Stock':
        return 'low-stock';
      case 'Out of Stock':
        return 'out-of-stock';
      case 'Overstocked':
        return 'overstocked';
      default:
        return '';
    }
  };

  const toggleActionMenu = (productId) => {
    if (openMenu === productId) {
      setOpenMenu(null);
      return;
    }

    setOpenMenu(productId);
  };

  // Close action menu when clicking outside any open menu
  useEffect(() => {
    const handleClickOutsideMenu = (e) => {
      if (!openMenu) return;
      const el = productMenuRefs.current[openMenu];
      if (el && !el.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    if (openMenu) window.addEventListener('click', handleClickOutsideMenu);
    return () => window.removeEventListener('click', handleClickOutsideMenu);
  }, [openMenu]);

  // ===== ACTION HANDLERS =====

  // View Product Handler
  const handleViewProduct = (product) => {
    setViewModalProduct(product);
    setOpenMenu(null);
  };

  const handleCloseViewModal = () => {
    setViewModalProduct(null);
  };

  // Edit Product Handler
  const handleEditProduct = (product) => {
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
      setProducts(products.map(p => 
        p._id === updatedProduct._id ? updatedProduct : p
      ));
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

  // (Archive feature removed - use Delete to permanently remove products)

  // Delete Handler (permanent delete from DB)
  const handleDeleteProduct = async (product) => {
    setOpenMenu(null);
    const confirmed = await confirmAction({
      title: 'Delete product?',
      text: 'This will permanently delete the product from the database. This action cannot be undone.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      icon: 'warning'
    });

    if (!confirmed) return;

    try {
      setSubmitting(true);
      await productAPI.delete(product._id);
      setProducts(products.filter(p => p._id !== product._id));
      notify.success('Product deleted successfully');
      setError(null);
    } catch (err) {
      console.error('Failed to delete product:', err);
      const msg = err.response?.data?.message || 'Failed to delete product';
      setError(msg);
      notify.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ===== MODAL COMPONENTS =====

  // View Product Modal
  const ViewProductModal = ({ product }) => {
    const margin = (product.price - product.cost);
    const marginPercent = ((margin / product.cost) * 100).toFixed(2);

    return (
      <div className="um-modal-overlay">
        <div className="um-modal" onClick={(e) => e.stopPropagation()}>
          <div className="um-modal-header">
            <div>
              <h2 className="um-modal-title">Product Details</h2>
              <p className="um-modal-subtitle">{product.sku}</p>
            </div>
            <button
              className="um-modal-close"
              onClick={handleCloseViewModal}
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
          </div>

          <div className="um-modal-body view-modal-body">
            {/* Product Header */}
            <div className="view-product-header">
              <div className="view-product-icon">
                <Package size={32} />
              </div>
              <div className="view-product-title">
                <h3>{product.name}</h3>
                <p>{product.brand || 'N/A'} • {product.detail || getProductDetail(product)}</p>
              </div>
              <div className={`status-badge ${getStatusClass(resolveStatus(product))}`}>
                {resolveStatus(product)}
              </div>
            </div>

            {/* Description */}
            {product.description && (
              <div className="view-section">
                <h4 className="view-section-title">Description</h4>
                <p className="view-description">{product.description}</p>
              </div>
            )}

            {/* Basic Information */}
            <div className="view-section">
              <h4 className="view-section-title">Basic Information</h4>
              <div className="view-grid-2">
                <div className="view-item">
                  <span className="view-label">Category</span>
                  <span className="view-value">{product.category} - {product.subcategory}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">SKU</span>
                  <span className="view-value sku-mono">{product.sku}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Brand</span>
                  <span className="view-value">{product.brand}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Size</span>
                  <span className="view-value">{product.size}</span>
                </div>
              </div>
            </div>

            {/* Specifications */}
            <div className="view-section">
              <h4 className="view-section-title">Specifications</h4>
              <div className="view-grid-2">
                <div className="view-item">
                  <span className="view-label">Material</span>
                  <span className="view-value">{product.material}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Color</span>
                  <span className="view-value">{product.color}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Weight</span>
                  <span className="view-value">{product.weight}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Barcode</span>
                  <span className="view-value sku-mono">{product.barcode}</span>
                </div>
              </div>
            </div>

            {/* Pricing */}
            <div className="view-section">
              <h4 className="view-section-title">Pricing</h4>
              <div className="pricing-cards">
                <div className="pricing-card">
                  <span className="pricing-label">Cost Price</span>
                  <span className="pricing-value">₱{product.cost.toLocaleString()}</span>
                </div>
                <div className="pricing-card">
                  <span className="pricing-label">Selling Price</span>
                  <span className="pricing-value highlight">₱{product.price.toLocaleString()}</span>
                </div>
                <div className="pricing-card">
                  <span className="pricing-label">Margin</span>
                  <span className="pricing-value">₱{margin.toLocaleString()}</span>
                </div>
                <div className="pricing-card">
                  <span className="pricing-label">Margin %</span>
                  <span className="pricing-value">{marginPercent}%</span>
                </div>
              </div>
            </div>

            {/* Stock */}
            <div className="view-section">
              <h4 className="view-section-title">Stock Information</h4>
              <div className="view-grid-2">
                <div className="view-item">
                  <span className="view-label">Current Stock</span>
                  <span className="view-value">{product.stock} {product.unit}</span>
                </div>
                <div className="view-item">
                  <span className="view-label">Unit</span>
                  <span className="view-value">{product.unit}</span>
                </div>
              </div>
            </div>

            {/* Variants */}
            {product.variants && product.variants.length > 0 && (
              <div className="view-section">
                <h4 className="view-section-title">Variants ({product.variants.length})</h4>
                <div className="variants-display-list">
                  {product.variants.map((variant) => (
                    <div key={variant.id} className="variant-display-item">
                      <div className="variant-display-header">
                        <span className="variant-display-name">{variant.name}</span>
                        <span className="variant-display-sku">{variant.sku}</span>
                      </div>
                      <div className="variant-display-price">
                        ₱{parseFloat(variant.price).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="um-modal-footer">
            <button className="um-btn-secondary" onClick={handleCloseViewModal}>
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Edit Product Modal
  const EditProductModal = ({ product }) => {
    return (
      <div className="um-modal-overlay">
        <div className="um-modal" onClick={(e) => e.stopPropagation()}>
          <div className="um-modal-header">
            <div>
              <h2 className="um-modal-title">Edit Product</h2>
              <p className="um-modal-subtitle">{product.sku}</p>
            </div>
            <button
              className="um-modal-close"
              onClick={handleCancelEdit}
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
          </div>

          <div className="um-modal-body">
            <div className="edit-form">
              {/* Basic Information Section */}
              <div className="form-section">
                <h4 className="form-section-title">Basic Information</h4>
                <div className="form-group">
                  <label className="form-label">Product Name *</label>
                  <input
                    type="text"
                    className="form-input wizard-input"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-textarea wizard-textarea"
                    value={editingProduct.description || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <select
                      className="form-input wizard-input"
                      value={editingProduct.category}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    >
                      <option value="Tiles">Tiles</option>
                      <option value="Fixtures">Fixtures</option>
                      <option value="Lighting">Lighting</option>
                      <option value="Furniture">Furniture</option>
                      <option value="Adhesives">Adhesives</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Brand</label>
                    <input
                      type="text"
                      className="form-input wizard-input"
                      value={editingProduct.brand}
                      onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Specifications Section */}
              <div className="form-section">
                <h4 className="form-section-title">Specifications</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Size</label>
                    <input
                      type="text"
                      className="form-input wizard-input"
                      value={editingProduct.size}
                      onChange={(e) => setEditingProduct({ ...editingProduct, size: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Weight</label>
                    <input
                      type="text"
                      className="form-input wizard-input"
                      value={editingProduct.weight}
                      onChange={(e) => setEditingProduct({ ...editingProduct, weight: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Material</label>
                    <input
                      type="text"
                      className="form-input wizard-input"
                      value={editingProduct.material}
                      onChange={(e) => setEditingProduct({ ...editingProduct, material: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Color</label>
                    <input
                      type="text"
                      className="form-input wizard-input"
                      value={editingProduct.color}
                      onChange={(e) => setEditingProduct({ ...editingProduct, color: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Pricing Section */}
              <div className="form-section">
                <h4 className="form-section-title">Pricing</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Cost Price *</label>
                    <div className="form-input-prefix">
                      <span className="prefix">₱</span>
                      <input
                        type="number"
                        className="form-input wizard-input"
                        value={editingProduct.cost}
                        onChange={(e) => { const v = parseFloat(e.target.value) || 0; setEditingProduct({ ...editingProduct, cost: Math.min(Math.max(v, 0), 999999) }); }}
                        min="0"
                        max="999999"
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Selling Price *</label>
                    <div className="form-input-prefix">
                      <span className="prefix">₱</span>
                      <input
                        type="number"
                        className="form-input wizard-input"
                        value={editingProduct.price}
                        onChange={(e) => { const v = parseFloat(e.target.value) || 0; setEditingProduct({ ...editingProduct, price: Math.min(Math.max(v, 0), 999999) }); }}
                        min="0"
                        max="999999"
                      />
                    </div>
                  </div>
                </div>

                {editingProduct.cost && editingProduct.price && (
                  <div className="price-summary">
                    <div className="summary-row">
                      <span>Margin:</span>
                      <strong>₱{(editingProduct.price - editingProduct.cost).toFixed(2)}</strong>
                    </div>
                    <div className="summary-row">
                      <span>Margin %:</span>
                      <strong>{(((editingProduct.price - editingProduct.cost) / editingProduct.cost) * 100).toFixed(2)}%</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* Stock Section */}
              <div className="form-section">
                <h4 className="form-section-title">Stock</h4>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Stock Quantity</label>
                    <input
                      type="number"
                      className="form-input wizard-input"
                      value={editingProduct.stock}
                      onChange={(e) => { const v = parseInt(e.target.value) || 0; setEditingProduct({ ...editingProduct, stock: Math.min(Math.max(v, 0), 99999) }); }}
                      min="0"
                      max="99999"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select
                      className="form-input wizard-input"
                      value={editingProduct.status}
                      onChange={(e) => setEditingProduct({ ...editingProduct, status: e.target.value })}
                    >
                      <option value="In Stock">In Stock</option>
                      <option value="Low Stock">Low Stock</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="um-modal-footer">
            <button className="um-btn-secondary" onClick={handleCancelEdit}>
              Cancel
            </button>
            <button className="um-btn-primary" onClick={handleSaveEdit}>
              Save Changes
            </button>
          </div>
        </div>
      </div>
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
                ...variant,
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
          suppliers: Array.isArray(formData.suppliers) ? formData.suppliers : [],
          productImages: normalizedProductImages,
          wholesalePrice: Math.max(0, parseFloat(formData.wholesalePrice) || 0),
          reorderLevel: Math.max(0, parseInt(formData.reorderLevel) || 0),
          reorderQuantity: Math.max(0, parseInt(formData.reorderQuantity) || 0),
          lowStockAlert: Boolean(formData.lowStockAlert),
          discountable: Boolean(formData.discountable)
        };

        console.log('🚀 Creating product:', newProduct);
        if (isEditingWizard && editWizardProductId) {
          const updatedProduct = await productAPI.update(editWizardProductId, newProduct);
          setProducts(products.map((p) => (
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
          console.log('✅ Product created:', createdProduct);
          setProducts([
            ...products,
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
          const errorMsg = err.response?.data?.message || err.message || 'Failed to add product';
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

  

  const handleSaveDraft = () => {
    try {
      const draftPayload = {
        ...formData,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem('productDraft', JSON.stringify(draftPayload));
      setShowAddProductModal(false);
      resetForm();
    } catch (err) {
      console.error('Failed to save draft:', err);
      setError('Failed to save draft');
    }
  };

  

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(event.target)) {
        setShowSettingsMenu(false);
      }
    };

    if (showSettingsMenu) {
      window.addEventListener('mousedown', handleClickOutside);
    }

    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [showSettingsMenu]);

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
      productType: resolveCategoryType(selectedName)
    });
  };

  const resetCategoryCreateForm = () => {
    setEditingCategoryId(null);
    setNewCategoryName('');
    setNewCategoryDescription('');
    setNewCategoryImage('');
    setNewCategoryImageName('');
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

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setNewCategoryImage(result);
      setNewCategoryImageName(file.name);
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
    setNewCategoryImage(selectedCategory.image || '');
    setNewCategoryImageName('');
    setShowCategoryCreateModal(true);
  };

  const handleCreateCategory = async () => {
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
      setFormData({ ...formData, category: trimmedName, productType: 'Default' });
      resetCategoryCreateForm();
      setShowCategoryCreateModal(false);
      notify.success(`Category "${trimmedName}" ${isEditingCategory ? 'updated' : 'added'}.`);
    } catch (err) {
      notify.error(err.response?.data?.message || `Failed to ${isEditingCategory ? 'update' : 'add'} category.`);
    }
  };

  const handleExportProducts = () => {
    if (!filteredList.length) {
      notify.info('No products to export.');
      return;
    }

    const escapeCsvValue = (value) => {
      const stringValue = String(value ?? '');
      return `"${stringValue.replace(/"/g, '""')}"`;
    };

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
      .map((row) => row.map(escapeCsvValue).join(','))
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

  const renderStep1Classification = () => (
    <div className="product-wizard-content">
      <h3 className="wizard-content-title">Select Product Category</h3>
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
                  <select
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
                  </select>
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
          <div className="specs-empty">
            <Info size={36} />
            <h4>No specific fields for this category</h4>
            <p>This category uses default fields. You can add custom attributes below.</p>
          </div>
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
            <div className="empty-state dashed">
              <Layers size={32} />
              <p>No variants yet. Click "Add Variant" to start.</p>
            </div>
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
            <div className="empty-state dashed">
              <Grid size={32} />
              <p>No components yet. Add items that come with this product.</p>
            </div>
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
            <label className="form-label">Initial Stock Quantity</label>
            <div className="unit-input-row">
              <input
                type="number"
                className="form-input wizard-input"
                placeholder="0"
                value={formData.initialStock}
                onChange={(e) => { const v = e.target.value === '' ? '' : Math.min(Math.max(parseInt(e.target.value) || 0, 0), 99999); setFormData({ ...formData, initialStock: v }); }}
                min="0"
                max="99999"
              />
              <span className="unit-label">units</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Reorder Level</label>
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
            <label className="form-label">Reorder Quantity</label>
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
      {(() => {
        const selectedSuppliers = Array.isArray(formData.suppliers) ? formData.suppliers : [];
        const getSupplierName = (supplier) => supplier?.name || supplier;
        const getSupplierNames = () =>
          selectedSuppliers.map((supplier) => getSupplierName(supplier)).filter(Boolean);
        const selectedNames = getSupplierNames();
        const filteredSupplierOptions = supplierOptions.filter((supplier) =>
          supplier.toLowerCase().includes(supplierQuery.toLowerCase())
        );

        const goToAddSupplier = () => {
          setShowSupplierDropdown(false);
          setSupplierQuery('');
          setShowAddProductModal(false);
          navigate('/owner/inventory/supply-procurement');
        };

        const removeSupplier = (name) => {
          const updatedSuppliers = selectedSuppliers.filter((supplier) => getSupplierName(supplier) !== name);
          setFormData({ ...formData, suppliers: updatedSuppliers });
        };

        const addSupplier = (name) => {
          if (!name) return;
          if (selectedNames.includes(name)) return;
          setFormData({
            ...formData,
            suppliers: [
              ...selectedSuppliers,
              { name }
            ]
          });
          setSupplierQuery('');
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
              <button
                type="button"
                className="supplier-add-action"
                onClick={goToAddSupplier}
              >
                <Plus size={16} />
                <span>Add Supplier</span>
              </button>
              <div className="supplier-options">
                {filteredSupplierOptions.length ? (
                  filteredSupplierOptions.map((supplier) => {
                    const isSelected = selectedNames.includes(supplier);
                    return (
                      <button
                        key={supplier}
                        type="button"
                        className={`supplier-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          if (isSelected) {
                            removeSupplier(supplier);
                          } else {
                            addSupplier(supplier);
                          }
                        }}
                      >
                        <span>{supplier}</span>
                        <span className="supplier-option-status">
                          {isSelected ? 'Selected' : 'Select'}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="supplier-option-empty">
                    No suppliers found.
                  </div>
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

              </div>
            ))}
          </div>
        ) : (
          <div className="supplier-empty">
            <Package size={28} />
            <p>No suppliers assigned yet.</p>
          </div>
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
              </div>
            ))}
          </div>
        ) : (
          <div className="review-empty">No suppliers assigned.</div>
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
          <button
            type="button"
            className="product-action-menu-btn"
            onClick={(e) => {
              e.stopPropagation();
              toggleActionMenu(product._id);
            }}
          >
            <MoreHorizontal size={20} />
          </button>
          {openMenu === product._id && (
            <div
              className="pc-action-menu"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pc-action-menu-header">
                <span className="pc-action-menu-label">Quick Actions</span>
              </div>
              <button type="button" className="pc-action-menu-item" onClick={() => handleViewProduct(product)}>
                <span className="pc-action-menu-icon view"><Eye size={16} /></span>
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
              <button type="button" className="pc-action-menu-item danger" onClick={() => handleDeleteProduct(product)}>
                <span className="pc-action-menu-icon danger"><Trash2 size={16} /></span>
                <span className="pc-action-menu-text">
                  <strong>Delete Product</strong>
                  <small>Permanently remove this item</small>
                </span>
              </button>
            </div>
          )}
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
          <button className="catalog-action-btn export-btn" onClick={handleExportProducts} type="button">
            <Upload size={18} />
            Export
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
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '400px',
          fontSize: '16px',
          color: '#666'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '24px', marginBottom: '12px' }}>⏳</div>
            <p>Loading products...</p>
          </div>
        </div>
      ) : (
        <>
          <div className="products-table-wrapper desktop-view">
            <div className="catalog-table-header">
              <div className="catalog-table-title-wrap">
                <Package size={20} />
                <h2 className="catalog-table-title">Product Catalog</h2>
                <span className="count-badge">{filteredList.length}</span>
              </div>

              <div className="search-filter-right">
                <div className="search-box1">
                  <Search size={20} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search by name, barcode, category..."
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
            <table className="products-table">
              <thead>
                <tr>
                  <th className="product-col">Product</th>
                  <th className="sku-col">SKU</th>
                  <th className="category-col">Category</th>
                  <th className="price-col">Price</th>
                  <th className="stock-col">Stock</th>
                  <th className="status-col">Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map(product => (
                  <tr key={product._id} className="product-row">
                    <td className="product-col">
                      <div className="product-info">
                        <div className="product-details">
                          <div className="product-name">{product.name}</div>
                          <div className="product-brand">{product.brand || 'N/A'} • {product.detail || getProductDetail(product)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="sku-col">
                      <span className="sku-text">{product.sku}</span>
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
                        <button
                          type="button"
                          className="um-more-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleActionMenu(product._id);
                          }}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                        {openMenu === product._id && (
                          <div
                            className="pc-action-menu"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="pc-action-menu-header">
                              <span className="pc-action-menu-label">Quick Actions</span>
                            </div>
                            <button type="button" className="pc-action-menu-item" onClick={() => handleViewProduct(product)}>
                              <span className="pc-action-menu-icon view"><Eye size={16} /></span>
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
                            <button type="button" className="pc-action-menu-item danger" onClick={() => handleDeleteProduct(product)}>
                              <span className="pc-action-menu-icon danger"><Trash2 size={16} /></span>
                              <span className="pc-action-menu-text">
                                <strong>Delete Product</strong>
                                <small>Permanently remove this item</small>
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                    <span>{stockFilter === 'all' ? 'Stock' : stockFilter}</span>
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
              {paginatedProducts.map(product => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>

            {/* Pagination */}
            {filteredList.length > 0 && (
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing <strong>{startIndex + 1}-{Math.min(startIndex + pageSize, filteredList.length)}</strong> of <strong>{filteredList.length}</strong>
                </span>
                <div className="st-pagination-controls">
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                  >
                    <ChevronDown size={16} className="st-chevron-left" />
                    Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
                    Math.max(0, safePage - 3),
                    Math.min(totalPages, safePage + 2)
                  ).map((page) => (
                    <button
                      key={page}
                      type="button"
                      className={`st-page-num ${page === safePage ? 'active' : ''}`}
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                  >
                    Next
                    <ChevronDown size={16} className="st-chevron-right" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODALS - RENDERED INLINE TO AVOID REACT ERRORS */}
      {viewModalProduct && (
        <div className="pc-modal-overlay">
          <div className="pc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Product Details</h2>
                <p className="um-modal-subtitle">{viewModalProduct.sku}</p>
              </div>
              <button className="um-modal-close" onClick={handleCloseViewModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>
            <div className="um-modal-body view-modal-body">
              <div className="view-product-header">
                <div className="view-product-icon"><Package size={32} /></div>
                <div className="view-product-title">
                  <h3>{viewModalProduct.name}</h3>
                  <p>{viewModalProduct.category || 'N/A'} • {viewModalProduct.supplierName || viewModalProduct.suppliers?.[0]?.name || viewModalProduct.suppliers?.[0] || 'No supplier'}</p>
                </div>
                <div className={`status-badge ${getStatusClass(resolveStatus(viewModalProduct))}`}>{resolveStatus(viewModalProduct)}</div>
              </div>
              <div className="view-summary-strip">
                <div className="view-summary-card">
                  <span className="view-summary-label">Selling Price</span>
                  <strong className="view-summary-value">₱{Number(viewModalProduct.price || 0).toLocaleString()}</strong>
                </div>
                <div className="view-summary-card">
                  <span className="view-summary-label">Current Stock</span>
                  <strong className="view-summary-value">{viewModalProduct.stock ?? 0} {viewModalProduct.unit || 'pcs'}</strong>
                </div>
                <div className="view-summary-card">
                  <span className="view-summary-label">Margin</span>
                  <strong className="view-summary-value">₱{(Number(viewModalProduct.price || 0) - Number(viewModalProduct.cost || 0)).toLocaleString()}</strong>
                </div>
              </div>
              {viewModalProduct.description && (
                <div className="view-section">
                  <h4 className="view-section-title">Description</h4>
                  <p className="view-description">{viewModalProduct.description}</p>
                </div>
              )}
              <div className="view-section">
                <h4 className="view-section-title">Overview</h4>
                <div className="view-info-grid">
                  <div className="view-info-card"><span className="view-label">Category</span><span className="view-value">{viewModalProduct.category || 'N/A'}</span></div>
                  <div className="view-info-card"><span className="view-label">SKU</span><span className="view-value sku-mono">{viewModalProduct.sku || 'N/A'}</span></div>
                  <div className="view-info-card"><span className="view-label">Barcode</span><span className="view-value sku-mono">{viewModalProduct.barcode || 'N/A'}</span></div>
                  <div className="view-info-card"><span className="view-label">Supplier</span><span className="view-value">{viewModalProduct.supplierName || viewModalProduct.suppliers?.[0]?.name || viewModalProduct.suppliers?.[0] || 'No supplier'}</span></div>
                </div>
              </div>
              <div className="view-section">
                <h4 className="view-section-title">Pricing & Stock</h4>
                <div className="pricing-cards pricing-cards-expanded">
                  <div className="pricing-card"><span className="pricing-label">Cost Price</span><span className="pricing-value">₱{Number(viewModalProduct.cost || 0).toLocaleString()}</span></div>
                  <div className="pricing-card"><span className="pricing-label">Selling Price</span><span className="pricing-value highlight">₱{Number(viewModalProduct.price || 0).toLocaleString()}</span></div>
                  <div className="pricing-card"><span className="pricing-label">Margin</span><span className="pricing-value">₱{(Number(viewModalProduct.price || 0) - Number(viewModalProduct.cost || 0)).toLocaleString()}</span></div>
                  <div className="pricing-card"><span className="pricing-label">Margin %</span><span className="pricing-value">{Number(viewModalProduct.cost || 0) > 0 ? (((Number(viewModalProduct.price || 0) - Number(viewModalProduct.cost || 0)) / Number(viewModalProduct.cost || 0)) * 100).toFixed(2) : '0.00'}%</span></div>
                  <div className="pricing-card"><span className="pricing-label">Stock Quantity</span><span className="pricing-value">{viewModalProduct.stock ?? 0}</span></div>
                  <div className="pricing-card"><span className="pricing-label">Stock Status</span><span className={`pricing-value ${getStatusClass(resolveStatus(viewModalProduct))}`}>{resolveStatus(viewModalProduct)}</span></div>
                </div>
              </div>
            </div>
            <div className="um-modal-footer">
              <button className="um-btn-secondary" onClick={handleCloseViewModal}>Close</button>
            </div>
          </div>
        </div>
      )}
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
            {showCategoryCreateModal && (
              <div className="category-create-overlay" onClick={() => {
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
                        onChange={(e) => setNewCategoryDescription(e.target.value)}
                        maxLength={500}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Category Image</label>
                      <label className="category-image-upload" htmlFor="category-image-upload">
                        <input
                          id="category-image-upload"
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
                    </div>
                  </div>

                  <div className="um-modal-footer">
                    <button
                      className="um-btn-secondary"
                      onClick={() => {
                        setShowCategoryCreateModal(false);
                        resetCategoryCreateForm();
                      }}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button className="um-btn-primary" onClick={handleCreateCategory} type="button">
                      {editingCategoryId ? 'Save Changes' : 'Add Category'}
                    </button>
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
