import { stockStatusOf } from '../../../utils/stockStatus.mjs';
import ViewIcon from '../../../components/ViewIcon';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { useQuery } from '@tanstack/react-query';
import { businessQueryOptions, readableQueryData } from '../../../services/queryCache';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  ChevronDown,
  AlertTriangle,
  PackageX,
  Package,
  X,
  Check,
  Copy,
  Tag,
  BarChart3,
  Layers,
  Hash,
  Upload,
  Repeat,
  Siren,
  ExternalLink,
  ShoppingCart
} from 'lucide-react';
import '../../../styles/pages/InventoryStatus.css';
import { productAPI, salesAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import { useLocation, useNavigate } from 'react-router-dom';
import SystemState, { LoadingSkeleton } from '../../../components/SystemState';
import { getErrorMessage } from '../../../utils/errorMessages';
import { exportReportWithNotice } from '../../../utils/reportExport';


const STOCK_VIEWS = ['All Stock', 'Low Stock', 'Out of Stock', 'Item Replacement History'];

// Which records the table shows; replaces the former tab bar. Same look as the category filter.
function StockViewFilter({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  return (
    <div className="filter-dropdown-container" ref={ref}>
      <button type="button" className={`filter-dropdown-btn ${value !== 'All Stock' || open ? 'active' : ''}`}
        onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="listbox" aria-label={`Stock view: ${value}`}>
        <span>{value}</span>
        <ChevronDown size={16} className="chevron-icon" />
      </button>
      {open && (
        <div className="filter-dropdown-menu" role="listbox">
          {STOCK_VIEWS.map((option) => (
            <button key={option} type="button" role="option" aria-selected={value === option}
              className={`filter-dropdown-item ${value === option ? 'active' : ''}`}
              onClick={() => { onChange(option); setOpen(false); }}>
              {value === option ? <span className="checkmark">✓</span> : null}
              <span>{option}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const InventoryStatus = ({ setHeaderActions }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const productsQuery = useQuery(businessQueryOptions('products', {}, productAPI.getAll));
  const salesQuery = useQuery(businessQueryOptions('inventory-replacement-history', {}, () => salesAPI.getInventoryReplacementHistory()));
  const readableProducts = readableQueryData(productsQuery);
  const readableSales = readableQueryData(salesQuery);
  const loading = productsQuery.isPending || salesQuery.isPending;
  const loadError = productsQuery.error || salesQuery.error
    ? getErrorMessage(productsQuery.error || salesQuery.error, 'Inventory or replacement history could not be refreshed. Previously loaded data may be out of date. Try again.') : '';
  const { refetch: refreshProducts } = productsQuery;
  const { refetch: refreshHistory } = salesQuery;
  const fetchInventoryStatus = () => Promise.all([refreshProducts({ cancelRefetch: false }), refreshHistory({ cancelRefetch: false })]);
  const lastLoadError = useRef('');
  useEffect(() => {
    if (loadError && lastLoadError.current !== loadError) {
      notify.error(<div className="inventory-status-error-toast"><span>{loadError}</span><button type="button" onClick={() => {
        void refreshProducts({ cancelRefetch: false });
        void refreshHistory({ cancelRefetch: false });
      }}>Retry</button></div>, { toastId: 'inventory-status-load-error', autoClose: false, closeOnClick: false });
    }
    if (!loadError) notify.dismiss('inventory-status-load-error');
    lastLoadError.current = loadError;
  }, [loadError, refreshProducts, refreshHistory]);
  useEffect(() => () => notify.dismiss('inventory-status-load-error'), []);
  const [activeTab, setActiveTab] = useUrlTab('All Stock', ['All Stock', 'Low Stock', 'Out of Stock', 'Item Replacement History']);
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  // The category menu closes on a click outside it or Escape, like the stock view menu beside it.
  useEffect(() => {
    if (!showCategoryDropdown) return undefined;
    const close = (event) => { if (!event.target.closest?.('[data-category-filter]')) setShowCategoryDropdown(false); };
    const escape = (event) => { if (event.key === 'Escape') setShowCategoryDropdown(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [showCategoryDropdown]);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightKey, setHighlightKey] = useState('');
  const [acknowledgedAlertKeys, setAcknowledgedAlertKeys] = useState(() => new Set());
  const [selectedAlertKeys, setSelectedAlertKeys] = useState(() => new Set());
  const [visibleRecordCount, setVisibleRecordCount] = useState(10);

  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [successMessage] = useState('');

  const { products, replacementHistory } = useMemo(() => {
      const productsData = readableProducts || [];
      const salesData = readableSales || [];
      // map backend product shape to UI-friendly fields
      const mapped = (productsData || []).map((p) => ({
        _id: p._id,
        sku: p.sku || '',
        productId: p.sku || p.productId || p._id,
        productName: p.name || p.productName || '',
        category: p.category || 'Other',
        quantity: typeof p.stock === 'number' ? p.stock : (p.quantity || 0),
        reorderPoint: Math.max(0, Number(p.reorderLevel ?? p.reorderPoint ?? 0) || 0),
        maxLevel: p.maxLevel || 1000,
        unitPrice: p.price || p.unitPrice || 0,
        purchaseCost: p.cost || 0,
        reorderQuantity: Math.max(0, Number(p.reorderQuantity) || 0),
        suppliers: Array.isArray(p.suppliers) ? p.suppliers : [],
        supplierName: p.supplierName || '',
        unit: p.unit || 'pcs',
        // keep raw status/condition if present; UI computes statuses from quantity
        status: p.status,
        condition: p.condition || 'New',
      }));

      const productLookup = new Map();
      mapped.forEach((product) => {
        [
          product.sku,
          product.productId,
          product.productName,
          product._id
        ].forEach((key) => {
          const normalizedKey = String(key || '').trim().toLowerCase();
          if (normalizedKey) productLookup.set(normalizedKey, product);
        });
      });

      // Build replacement history from sales
      const replacements = (salesData || []).flatMap((sale) => {
        const replacedItems = sale.replacementItems || [];
        return replacedItems.map((item) => {
          const matchedProduct = [
            item.sku,
            item.productId,
            item._id,
            item.name
          ].map((key) => productLookup.get(String(key || '').trim().toLowerCase())).find(Boolean);

          return {
            id: `${sale._id}-${item.sku || item.productId || item.name}`,
            saleId: sale._id,
            date: sale.createdAt || sale.date || new Date(),
            originalProductId: item.sku || matchedProduct?.productId || '',
            originalProductName: item.name || matchedProduct?.productName || '',
            replacementQuantity: item.quantity || 0,
            replacementValue: item.total || 0,
            replacementStatus: sale.issuedReplacementItems?.some(ir => ir.sku === item.sku) ? 'Issued' : 'Pending',
            customerName: sale.customerName?.trim() || 'N/A',
            category: item.category || matchedProduct?.category || 'Other',
            returnReason: sale.returnReason || '-',
          };
        });
      });
      return { products: mapped, replacementHistory: replacements };
  }, [readableProducts, readableSales]);

  useEffect(() => {
    const dashboardView = location.state?.dashboardView;
    if (!['All Stock', 'Low Stock', 'Out of Stock'].includes(dashboardView)) return;

    const remainingState = { ...(location.state || {}) };
    delete remainingState.dashboardView;
    const nextSearch = new URLSearchParams(location.search);
    nextSearch.set('tab', dashboardView);
    navigate(`${location.pathname}?${nextSearch}`, {
      replace: true,
      state: Object.keys(remainingState).length ? remainingState : null
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestedSku = params.get('sku');
    const requestedHighlight = params.get('highlight');

    if (requestedSku) {
      setSearchQuery(requestedSku);
    }
    if (requestedHighlight) {
      setHighlightKey(requestedHighlight);
    }
  }, [location.search]);

  const formatHistoryDate = (value) => {
    const parsed = value ? new Date(value) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleString([], {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const getAlertKey = (product) => String(product?._id || product?.productId || product?.sku || product?.productName || '').trim();

  const isHighlightTarget = (product) => (
    selectedAlertKeys.has(getAlertKey(product))
    || (
      highlightKey
      && !acknowledgedAlertKeys.has(getAlertKey(product))
      && [product._id, product.productId, product.productName].some((value) => String(value || '') === String(highlightKey))
    )
  );

  const acknowledgeAlert = (product) => {
    const alertKey = getAlertKey(product);
    if (!alertKey) return;

    setAcknowledgedAlertKeys((current) => {
      const next = new Set(current);
      next.add(alertKey);
      return next;
    });

    setHighlightKey((current) => (
      [product._id, product.productId, product.productName].some((value) => String(value || '') === String(current))
        ? ''
        : current
    ));
  };

  const toggleAlertHighlight = (product) => {
    const alertKey = getAlertKey(product);
    if (!alertKey) return false;

    const highlighted = !selectedAlertKeys.has(alertKey);
    setSelectedAlertKeys((current) => {
      const next = new Set(current);
      if (next.has(alertKey)) {
        next.delete(alertKey);
      } else {
        next.add(alertKey);
      }
      return next;
    });
    return highlighted;
  };

  const clearAlertHighlight = (product) => {
    const alertKey = getAlertKey(product);
    if (!alertKey) return;

    setSelectedAlertKeys((current) => {
      if (!current.has(alertKey)) return current;
      const next = new Set(current);
      next.delete(alertKey);
      return next;
    });
    acknowledgeAlert(product);
  };

  const selectedAlertCount = selectedAlertKeys.size;

  const getStockStatus = (quantity, reorderPoint = 0) => {
    return stockStatusOf(quantity, reorderPoint);
  };

  const getCondition = (product) => {
    if (product.condition) return product.condition === 'Returned' ? 'Replaced' : product.condition;
    if (product.status === 'damaged') return 'Damaged';
    if (product.status === 'returned') return 'Replaced';
    return 'New';
  };

  const categories = [
    'All Categories',
    ...Array.from(new Set(products.map((product) => String(product.category || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b))
  ];

  const stats = {
    allStock: products.length,
    lowStock: products.filter((p) => getStockStatus(p.quantity, p.reorderPoint) === 'Low Stock').length,
    outOfStock: products.filter((p) => getStockStatus(p.quantity, p.reorderPoint) === 'Out of Stock').length,
    itemReplacements: readableSales ? replacementHistory.length : 'Unavailable',
  };

  const criticalAlerts = useMemo(() => (
    products
      .map((product) => ({
        ...product,
        derivedStatus: getStockStatus(product.quantity, product.reorderPoint)
      }))
      .filter((product) => product.derivedStatus !== 'In Stock')
      .sort((a, b) => a.quantity - b.quantity)
  ), [products]);
  const [watchLimit, setWatchLimit] = useState(5);
  const spotlightAlerts = criticalAlerts.slice(0, watchLimit);

  const getFilteredProducts = () => {
    let filtered = products;

    if (activeTab === 'Low Stock') {
      filtered = filtered.filter((p) => getStockStatus(p.quantity, p.reorderPoint) === 'Low Stock');
    } else if (activeTab === 'Out of Stock') {
      filtered = filtered.filter((p) => getStockStatus(p.quantity, p.reorderPoint) === 'Out of Stock');
    }

    if (selectedCategory !== 'All Categories') {
      filtered = filtered.filter((p) => p.category === selectedCategory);
    }

    if (searchQuery) {
      filtered = filtered.filter((p) =>
        p.productName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.productId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    return filtered;
  };

  const filteredProducts = getFilteredProducts();
  const isReplacementTab = activeTab === 'Item Replacement History';
  const filteredReplacementEntries = replacementHistory.filter((entry) => {
    if (activeTab !== 'Item Replacement History') return false;

    const matchesCategory = selectedCategory === 'All Categories' || entry.category === selectedCategory;
    const query = searchQuery.toLowerCase();
    const matchesSearch = !query
      || entry.originalProductName.toLowerCase().includes(query)
      || String(entry.originalProductId || '').toLowerCase().includes(query)
      || String(entry.category || '').toLowerCase().includes(query)
      || String(entry.customerName || '').toLowerCase().includes(query)
      || String(entry.replacementStatus || '').toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  const handleExportInventoryStatus = () => {
    if (isReplacementTab) {
      if (!filteredReplacementEntries.length) {
        notify.info(`No ${activeTab.toLowerCase()} records to export.`);
        return;
      }
      const rows = filteredReplacementEntries.map((entry) => [
        formatHistoryDate(entry.date),
        entry.originalProductId || '',
        entry.originalProductName || '',
        entry.category || '',
        entry.replacementQuantity ?? 0,
        entry.replacementValue ?? 0,
        entry.replacementStatus || '',
        entry.customerName || '',
        entry.returnReason || ''
      ]);
      exportReportWithNotice({
        filename: 'item-replacement-history',
        title: 'Item Replacement History',
        details: [['Scope', 'The records shown on screen when exported, with the current search and filters']],
        columns: [
          { header: 'Date' }, { header: 'Original Product Code' }, { header: 'Original Product' }, { header: 'Category' },
          { header: 'Replacement Qty', type: 'number', total: true }, { header: 'Replacement Value (PHP)', type: 'money', total: true },
          { header: 'Status' }, { header: 'Customer' }, { header: 'Replacement Reason' }
        ],
        rows
      }, `Exported ${rows.length} record${rows.length === 1 ? '' : 's'}.`);
      return;
    }

    if (!filteredProducts.length) {
      notify.info('No inventory status records to export.');
      return;
    }
    const rows = filteredProducts.map((product) => [
      product.productId || '',
      product.productName || '',
      product.category || '',
      product.quantity ?? 0,
      product.unit || 'pcs',
      product.reorderPoint,
      getStockStatus(product.quantity, product.reorderPoint, product.maxLevel),
      getCondition(product),
      Number(product.unitPrice || 0)
    ]);
    exportReportWithNotice({
      filename: 'inventory-status',
      title: 'Inventory Status',
      details: [['Scope', 'The records shown on screen when exported, with the current search and filters']],
      columns: [
        { header: 'Product Code' }, { header: 'Product Name' }, { header: 'Category' },
        { header: 'Quantity', type: 'number', total: true }, { header: 'Unit' }, { header: 'Reorder Level', type: 'number' },
        { header: 'Status' }, { header: 'Condition' }, { header: 'Unit Price (PHP)', type: 'money' }
      ],
      rows
    }, `Exported ${rows.length} record${rows.length === 1 ? '' : 's'}.`);
  };

  const activeRecords = isReplacementTab ? filteredReplacementEntries : filteredProducts;
  const visibleRecords = activeRecords.slice(0, visibleRecordCount);
  const filtersActive = Boolean(searchQuery.trim()) || selectedCategory !== 'All Categories' || activeTab !== 'All Stock';
  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All Categories');
    setActiveTab('All Stock');
  };

  useEffect(() => {
    setVisibleRecordCount(10);
  }, [activeTab, selectedCategory, searchQuery]);

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <button
        className="inventory-action-btn export-btn inventory-header-export owner-export-icon-btn"
        type="button"
        onClick={handleExportInventoryStatus}
        aria-label="Export inventory status"
        title="Export inventory status"
      >
        <Upload size={18} />
      </button>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, activeTab, searchQuery, selectedCategory, products, replacementHistory]);

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Low Stock':
        return 'status-low-stock';
      case 'Out of Stock':
        return 'status-out-of-stock';
      default:
        return 'status-in-stock';
    }
  };

  const getConditionBadgeClass = (condition) => {
    switch (condition) {
      case 'Damaged':
        return 'condition-damaged';
      case 'Replaced':
        return 'condition-replaced';
      default:
        return 'condition-new';
    }
  };

  const buildAlertLink = (product, tab) => `/inventory/inventory-status?tab=${encodeURIComponent(tab)}&sku=${encodeURIComponent(product.productId || product._id || '')}`;

  const handleAlertNavigate = (product) => {
    const nextTab = getStockStatus(product.quantity, product.reorderPoint) === 'Out of Stock' ? 'Out of Stock' : 'Low Stock';
    const isNowHighlighted = toggleAlertHighlight(product);
    if (!isNowHighlighted) {
      acknowledgeAlert(product);
    }
    navigate(buildAlertLink(product, nextTab));
  };

  const handleCreatePurchaseOrder = (product, quantity) => {
    clearAlertHighlight(product);
    navigate('/inventory/supply-procurement', {
      state: {
        createPurchaseOrder: {
          requestKey: `${product._id || product.productId}-${Date.now()}`,
          productId: product._id,
          quantity
        }
      }
    });
  };

  // View Product Handler
  const handleViewProduct = (product) => {
    setSelectedProduct(product);
    setShowViewModal(true);
  };

  // Copy Product Details Handler
  const handleCopyDetails = (product) => {
    const text = `${product.productId} | ${product.productName} | Category: ${product.category} | Qty: ${product.quantity} | Status: ${getStockStatus(product.quantity, product.reorderPoint, product.maxLevel)}`;
    navigator.clipboard.writeText(text);
  };

  // View Product Modal Component
  const ViewProductModal = () => {
    if (!selectedProduct) return null;
    
    const status = getStockStatus(selectedProduct.quantity, selectedProduct.reorderPoint, selectedProduct.maxLevel);
    const stockPercentage = Math.min((selectedProduct.quantity / selectedProduct.maxLevel) * 100, 100);
    const variance = selectedProduct.quantity - selectedProduct.reorderPoint;
    const totalValue = (Number(selectedProduct.quantity || 0) * Number(selectedProduct.unitPrice || 0));

    const getStatusColor = (s) => {
      switch (s) {
        case 'Low Stock': return { bg: '#fef3c7', text: '#92400e', bar: 'linear-gradient(90deg, #f59e0b, #fbbf24)' };
        case 'Out of Stock': return { bg: '#fee2e2', text: '#991b1b', bar: 'linear-gradient(90deg, #ef4444, #f87171)' };
        default: return { bg: '#dcfce7', text: '#166534', bar: 'linear-gradient(90deg, #10b981, #34d399)' };
      }
    };

    const statusColor = getStatusColor(status);

    return (
      <div className="inventory-status-modal-overlay" onClick={() => setShowViewModal(false)}>
        <div className="inventory-status-modal-container is-vd-modal" onClick={(e) => e.stopPropagation()}>
          {/* Accent bar */}
          <div className="is-vd-accent" style={{ background: statusColor.bar }} />

          {/* Header */}
          <div className="is-vd-header">
            <div className="is-vd-header-left">
              <div className="is-vd-icon-circle" style={{ background: statusColor.bg, color: statusColor.text }}>
                <Package size={22} />
              </div>
              <div>
                <h2 className="is-vd-title">{selectedProduct.productName}</h2>
                <p className="is-vd-sku"><Hash size={12} /> {selectedProduct.productId}</p>
              </div>
            </div>
            <button className="modal-close-btn5" onClick={() => setShowViewModal(false)} title="Close">
              <X size={20} />
            </button>
          </div>

          {/* Body */}
          <div className="is-vd-body">

            {/* Stock status */}
            <div className="is-vd-badges">
              <span className="is-vd-badge" style={{ background: statusColor.bg, color: statusColor.text }}>
                {status === 'Low Stock' && <AlertTriangle size={14} />}
                {status === 'Out of Stock' && <PackageX size={14} />}
                {status === 'In Stock' && <Check size={14} />}
                {status}
              </span>
            </div>

            {/* Stock Level Gauge */}
            <div className="is-vd-gauge-card">
              <div className="is-vd-gauge-header">
                <BarChart3 size={15} />
                <span>Stock Level</span>
                <span className="is-vd-gauge-pct">{Math.round(stockPercentage)}%</span>
              </div>
              <div className="is-vd-gauge-bar-bg">
                <div
                  className="is-vd-gauge-bar-fill"
                  style={{ width: `${stockPercentage}%`, background: statusColor.bar }}
                />
                {/* Reorder marker */}
                <div
                  className="is-vd-gauge-marker"
                  style={{ left: `${Math.min((selectedProduct.reorderPoint / selectedProduct.maxLevel) * 100, 100)}%` }}
                  title={`Reorder: ${selectedProduct.reorderPoint}`}
                />
              </div>
              <div className="is-vd-gauge-labels">
                <span>0</span>
                <span className="is-vd-gauge-reorder">Reorder: {selectedProduct.reorderPoint}</span>
              </div>
            </div>

            {/* Metrics Row */}
            <div className="is-vd-metrics">
              <div className="is-vd-metric">
                <span className="is-vd-metric-label">Current Stock</span>
                <span className="is-vd-metric-value is-vd-primary">{selectedProduct.quantity.toLocaleString()} <small>{selectedProduct.unit || 'pcs'}</small></span>
              </div>
              <div className="is-vd-metric-divider" />
              <div className="is-vd-metric">
                <span className="is-vd-metric-label">Variance</span>
                <span className={`is-vd-metric-value ${variance >= 0 ? 'is-vd-positive' : 'is-vd-negative'}`}>
                  {variance >= 0 ? '+' : ''}{variance.toLocaleString()}
                </span>
              </div>
              <div className="is-vd-metric-divider" />
              <div className="is-vd-metric">
                <span className="is-vd-metric-label">Total Value</span>
                <span className="is-vd-metric-value">₱{totalValue.toLocaleString()}</span>
              </div>
            </div>

            {/* Info Cards */}
            <div className="is-vd-cards">
              {/* Product Info Card */}
              <div className="is-vd-card">
                <div className="is-vd-card-header">
                  <Tag size={15} />
                  <span>Product Information</span>
                </div>
                <div className="is-vd-card-rows">
                  <div className="is-vd-card-row">
                    <span className="is-vd-row-label">Category</span>
                    <span className="is-vd-row-value">{selectedProduct.category}</span>
                  </div>
                  <div className="is-vd-card-row">
                    <span className="is-vd-row-label">Unit Price</span>
                    <span className="is-vd-row-value is-vd-price">₱{(Number(selectedProduct.unitPrice) || 0).toLocaleString()}</span>
                  </div>
                  <div className="is-vd-card-row">
                    <span className="is-vd-row-label">Unit</span>
                    <span className="is-vd-row-value">{selectedProduct.unit || 'pcs'}</span>
                  </div>
                </div>
              </div>

              {/* Stock Levels Card */}
              <div className="is-vd-card">
                <div className="is-vd-card-header">
                  <Layers size={15} />
                  <span>Stock Levels</span>
                </div>
                <div className="is-vd-card-rows">
                  <div className="is-vd-card-row">
                    <span className="is-vd-row-label">Reorder Point</span>
                    <span className="is-vd-row-value">{selectedProduct.reorderPoint} {selectedProduct.unit || 'pcs'}</span>
                  </div>
                  <div className="is-vd-card-row">
                    <span className="is-vd-row-label">Reorder Value</span>
                    <span className="is-vd-row-value">₱{(Number(selectedProduct.reorderPoint || 0) * Number(selectedProduct.unitPrice || 0)).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="is-vd-footer">
            <button
              type="button"
              className="is-vd-btn is-vd-btn-copy"
              onClick={() => handleCopyDetails(selectedProduct)}
            >
              <Copy size={16} />
              Copy Details
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="inventory-status-container">
        <LoadingSkeleton rows={7} label="Loading inventory status" />
      </div>
    );
  }

  if (loadError && (!readableProducts || (activeTab === 'Item Replacement History' && !readableSales))) {
    return (
      <div className="inventory-status-container">
        <p>Inventory data unavailable.</p>
        <button type="button" onClick={fetchInventoryStatus}>Retry</button>
        {readableProducts && <button type="button" onClick={() => setActiveTab('All Stock')}>View stock</button>}
      </div>
    );
  }

  return (
    <div className="inventory-status-container">
      {!isReplacementTab && criticalAlerts.length > 0 && (
        <section className="inventory-alert-spotlight inventory-watch-table-panel" aria-labelledby="inventory-alert-spotlight-title">
          <div className="inventory-alert-spotlight-header">
            <div>
              <h2 id="inventory-alert-spotlight-title"><Siren size={20} /> Live Inventory Watch</h2>
              <p>Low-stock and out-of-stock products that need attention.</p>
            </div>
            <div className="inventory-alert-header-actions">
              {selectedAlertCount > 0 && (
                <button type="button" className="inventory-alert-clear-selection" onClick={() => setSelectedAlertKeys(new Set())}>
                  Clear {selectedAlertCount} selected
                </button>
              )}
              <div className="inventory-alert-pulse">
                <Siren size={18} />
                <span>{criticalAlerts.length} active</span>
              </div>
            </div>
          </div>

          <div className="inventory-watch-scroll">
            <table className="inventory-watch-table">
              <colgroup>{['28%', '17%', '11%', '13%', '11%', '20%'].map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
              <thead><tr>{['Product / SKU', 'Status', 'On Hand', 'Reorder Level', 'To Reorder', 'Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{spotlightAlerts.map(product => {
                const status = getStockStatus(product.quantity, product.reorderPoint);
                const variance = Math.max(0, Number(product.reorderPoint || 0) - Number(product.quantity || 0));
                return <tr key={product._id || product.productId} className={isHighlightTarget(product) ? 'inventory-alert-row-highlight' : ''}>
                  <td><strong>{product.productName}</strong><small className="inventory-watch-sku">{product.productId || 'N/A'}</small></td>
                  <td><span className={`status-badge ${getStatusBadgeClass(status)}`}>{status}</span></td>
                  <td>{Number(product.quantity).toLocaleString()} {product.unit || 'pcs'}</td>
                  <td>{Number(product.reorderPoint).toLocaleString()} {product.unit || 'pcs'}</td>
                  <td>{variance.toLocaleString()} {product.unit || 'pcs'}</td>
                  <td><div className="inventory-alert-actions">
                    <button type="button" className="inventory-alert-action secondary" onClick={() => handleAlertNavigate(product)} aria-label={`Open alert for ${product.productName}`}>Open alert <ExternalLink size={14} /></button>
                    <button type="button" className="inventory-alert-action inventory-watch-purchase" onClick={() => handleCreatePurchaseOrder(product, variance)} aria-label={`Create purchase order for ${product.productName}`}><ShoppingCart size={14} /> Create PO</button>
                  </div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <div className="inventory-watch-footer">
            <span aria-live="polite">Showing {spotlightAlerts.length} of {criticalAlerts.length} products needing attention</span>
            {watchLimit < criticalAlerts.length && <button type="button" className="inventory-alert-clear-selection" onClick={() => setWatchLimit(count => count + 5)}>Show more products</button>}
          </div>
        </section>
      )}

      {/* Success Message */}
      {successMessage && (
        <div className="success-message-banner">
          <Check size={18} />
          {successMessage}
        </div>
      )}

      {/* Stats Cards */}
      <div className="inventory-stats">
        <div
          className="summary-metric-card stat-card stat-all-stock"
          onClick={() => setActiveTab('All Stock')}
        >
          <div className="stat-content1">
            <div className="stat-text1">
              <div className="stat-label">All Stock</div>
              <div className="stat-value">{stats.allStock}</div>
              <div className="stat-description">Total products</div>
            </div>
            <div className="stat-icon2 stat-icon-info">
              <Package size={24} strokeWidth={2.5} />
            </div>
          </div>
        </div>

        <div
          className="summary-metric-card stat-card stat-low-stock"
          onClick={() => setActiveTab('Low Stock')}
        >
          <div className="stat-content1">
            <div className="stat-text1">
              <div className="stat-label">Low Stock Items</div>
              <div className="stat-value">{stats.lowStock}</div>
              <div className="stat-description">Below reorder level</div>
            </div>
            <div className="stat-icon2 stat-icon-warning">
              <AlertTriangle size={24} strokeWidth={2.5} />
            </div>
          </div>
        </div>

        <div
          className="summary-metric-card stat-card stat-out-of-stock"
          onClick={() => setActiveTab('Out of Stock')}
        >
          <div className="stat-content1">
            <div className="stat-text1">
              <div className="stat-label">Out of Stock</div>
              <div className="stat-value">{stats.outOfStock}</div>
              <div className="stat-description">Immediate action required</div>
            </div>
            <div className="stat-icon2 stat-icon-danger">
              <PackageX size={24} strokeWidth={2.5} />
            </div>
          </div>
        </div>

        <div
          className="summary-metric-card stat-card stat-replacement"
          onClick={() => setActiveTab('Item Replacement History')}
        >
          <div className="stat-content1">
            <div className="stat-text1">
              <div className="stat-label">Item Replacement History</div>
              <div className="stat-value">{stats.itemReplacements}</div>
              <div className="stat-description">Tracked replacements</div>
            </div>
            <div className="stat-icon2 stat-icon-replacement">
              <Repeat size={24} strokeWidth={2.5} />
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Table View - WITH CONTROLS INSIDE */}
      <div className="inventory-results-panel">
      <div className="inventory-table-wrapper desktop-view">
        <div className="inventory-table-header">
          <div className="inventory-table-title-wrap">
            <Package size={20} />
            <h2 className="inventory-table-title">Inventory Status</h2>
            <span className="section-count-badge">{activeRecords.length}</span>
          </div>

          <div className="search-filter-section">
            <div className="search-box1">
              <Search className="search-icon" size={18} />
              <input
                type="text"
                placeholder={isReplacementTab ? 'Search by SKU, product, customer, or status...' : 'Search by product name or SKU...'}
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
              <div className="filter-dropdown-container" data-category-filter>
                <button
                  className={`filter-dropdown-btn ${(selectedCategory !== 'All Categories' || showCategoryDropdown) ? 'active' : ''}`}
                  onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                  aria-expanded={showCategoryDropdown}
                >
                  <span>{selectedCategory === 'All Categories' ? 'All Categories' : selectedCategory}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>

                {showCategoryDropdown && (
                  <div className="filter-dropdown-menu">
                    {categories.map((category) => (
                      <button
                        key={category}
                        className={`filter-dropdown-item ${selectedCategory === category ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedCategory(category);
                          setShowCategoryDropdown(false);
                        }}
                      >
                        {(category === 'All Categories' && selectedCategory === 'All Categories') || (category !== 'All Categories' && category === selectedCategory) ? (
                          <span className="checkmark">✓</span>
                        ) : null}
                        <span>{category}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <StockViewFilter value={activeTab} onChange={(value) => { setActiveTab(value); setShowCategoryDropdown(false); }} />
            </div>
          </div>
        </div>

        {/* TABLE */}
        <div className="inventory-table-scroll">
        {activeRecords.length === 0 ? (
          <SystemState
            state="empty"
            icon={isReplacementTab ? Repeat : Package}
            title={filtersActive ? 'No inventory records match this view' : 'No products yet'}
            message={filtersActive ? 'Clear the search and filters to return to all inventory records.' : 'Add products in Product Catalog before evaluating inventory status.'}
            actionLabel={filtersActive ? 'Clear filters' : 'Go to Product Catalog'}
            onAction={filtersActive ? clearFilters : () => navigate('/inventory/product-catalog')}
            actionIcon={filtersActive ? X : Package}
            secondaryActionLabel={filtersActive ? 'Product Catalog' : undefined}
            onSecondaryAction={filtersActive ? () => navigate('/inventory/product-catalog') : undefined}
            supportingTitle="Need to add a new product?"
            supportingMessage="Create it in Product Catalog, then it will appear in inventory status."
            supportingActionLabel="Add product"
            onSupportingAction={() => navigate('/inventory/product-catalog')}
          />
        ) : (
          <table className={`inventory-table ${isReplacementTab ? 'replacement-table' : 'inventory-stock-table'}`}>
            <thead>
              {isReplacementTab ? (
                <tr>
                  <th>Date</th>
                  <th>Original Product</th>
                  <th>Category</th>
                  <th>Replacement Qty</th>
                  <th>Replacement Value</th>
                  <th>Status</th>
                </tr>
              ) : (
                <tr>
                  <th className="is-product-col">Product</th>
                  <th>Category</th>
                  <th>Quantity</th>
                  <th>Reorder Level</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              )}
            </thead>
            <tbody>
              {isReplacementTab ? (
                visibleRecords.map((entry) => (
                  <tr key={entry.id}>
                    <td className="replacement-date-cell">{formatHistoryDate(entry.date)}</td>
                    <td className="replacement-product-cell">
                      <div className="is-product-cell">
                        <span className="product-name">{entry.originalProductName}</span>
                        <span className="product-sku-pill">{entry.originalProductId || 'N/A'}</span>
                      </div>
                    </td>
                    <td className="replacement-category-cell"><span className="category-text">{entry.category || 'N/A'}</span></td>
                    <td className="replacement-qty-cell"><span className="quantity-text">{entry.replacementQuantity}</span></td>
                    <td className="replacement-value-cell">
                      <span className="price-text">₱{(Number(entry.replacementValue) || 0).toLocaleString()}</span>
                    </td>
                    <td className="replacement-status-cell">
                      <span className={`replacement-status-badge status-${entry.replacementStatus.toLowerCase()}`}>
                        {entry.replacementStatus}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                visibleRecords.map((product, index) => {
                  const status = getStockStatus(product.quantity, product.reorderPoint, product.maxLevel);
                  const rowHighlighted = isHighlightTarget(product);

                  return (
                    <tr key={product._id || index} className={rowHighlighted ? 'inventory-alert-row-highlight' : ''}>
                      <td className="is-product-col">
                        <div className="is-product-cell">
                          <span className="product-name">{product.productName}</span>
                          <span className="product-sku-pill">{product.productId || 'N/A'}</span>
                        </div>
                      </td>
                      <td>
                        <span className="category-text">{product.category || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="quantity-text">{product.quantity} {product.unit || 'pcs'}</span>
                      </td>
                      <td>
                        <span className="reorder-text">{product.reorderPoint} {product.unit || 'pcs'}</span>
                      </td>
                      <td>
                        <span className={`status-badge ${getStatusBadgeClass(status)}`}>
                          {status}
                        </span>
                      </td>
                      <td className="action-cell">
                        <button data-view-icon-only="true"
                          className="stock-action-icon"
                          onClick={() => handleViewProduct(product)}
                          title="View details"
                        >
                          <ViewIcon />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
        </div>
      </div>

      <div className="mobile-view">
        <div className="mobile-cards-container">
          <div className="inventory-controls-bar-mobile">
            <div className="search-filter-section-mobile">
              <div className="search-box1">
                <Search className="search-icon" size={18} />
                <input
                  type="text"
                  placeholder={isReplacementTab ? 'Search replacements...' : 'Search inventory...'}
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

              <div className="filter-dropdown-container" data-category-filter>
                <button
                  className={`filter-dropdown-btn ${(selectedCategory !== 'All Categories' || showCategoryDropdown) ? 'active' : ''}`}
                  onClick={() => setShowCategoryDropdown(!showCategoryDropdown)}
                  aria-expanded={showCategoryDropdown}
                >
                  <span>{selectedCategory === 'All Categories' ? 'All Categories' : selectedCategory}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>

                {showCategoryDropdown && (
                  <div className="filter-dropdown-menu">
                    {categories.map((category) => (
                      <button
                        key={category}
                        className={`filter-dropdown-item ${selectedCategory === category ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedCategory(category);
                          setShowCategoryDropdown(false);
                        }}
                      >
                        {(category === 'All Categories' && selectedCategory === 'All Categories') || (category !== 'All Categories' && category === selectedCategory) ? (
                          <span className="checkmark">✓</span>
                        ) : null}
                        <span>{category}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <StockViewFilter value={activeTab} onChange={(value) => { setActiveTab(value); setShowCategoryDropdown(false); }} />
            </div>
          </div>

          {activeRecords.length === 0 ? (
            <SystemState
              state="empty"
              compact
              icon={isReplacementTab ? Repeat : Package}
              title={filtersActive ? 'No inventory records match this view' : 'No products yet'}
              message={filtersActive ? 'Clear the search and filters to see all records.' : 'Add products in Product Catalog to get started.'}
              actionLabel={filtersActive ? 'Clear filters' : 'Go to Product Catalog'}
              onAction={filtersActive ? clearFilters : () => navigate('/inventory/product-catalog')}
              actionIcon={filtersActive ? X : Package}
            />
          ) : isReplacementTab ? (
            visibleRecords.map((entry) => (
              <div key={entry.id} className="mobile-inventory-card mobile-replacement-card">
                <div className="mobile-card-header">
                  <span className={`replacement-status-badge status-${entry.replacementStatus.toLowerCase()}`}>
                    {entry.replacementStatus}
                  </span>
                </div>
                <div className="is-product-cell">
                  <h3 className="mobile-product-name">{entry.originalProductName}</h3>
                  <span className="product-sku-pill">{entry.originalProductId || 'N/A'}</span>
                </div>
                <p className="mobile-product-category">{entry.category || 'N/A'}</p>
                <div className="mobile-inventory-details">
                  <div className="mobile-detail-row">
                    <span className="mobile-detail-label">Date</span>
                    <span className="mobile-detail-value">{formatHistoryDate(entry.date)}</span>
                  </div>
                  <div className="mobile-detail-row">
                    <span className="mobile-detail-label">Replacement Qty</span>
                    <span className="mobile-detail-value">{entry.replacementQuantity}</span>
                  </div>
                  <div className="mobile-detail-row">
                    <span className="mobile-detail-label">Replacement Value</span>
                    <span className="mobile-detail-value">₱{(Number(entry.replacementValue) || 0).toLocaleString()}</span>
                  </div>
                  <div className="mobile-detail-row">
                    <span className="mobile-detail-label">Customer</span>
                    <span className="mobile-detail-value">{entry.customerName || 'N/A'}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            visibleRecords.map((product, index) => {
              const status = getStockStatus(product.quantity, product.reorderPoint, product.maxLevel);
              const cardHighlighted = isHighlightTarget(product);
              return (
                <div key={product._id || index} className={`mobile-inventory-card ${cardHighlighted ? 'inventory-alert-row-highlight' : ''}`}>
                  <div className="mobile-card-header">
                    <span className="mobile-card-sku">{product.productId}</span>
                    <span className={`status-badge ${getStatusBadgeClass(status)}`}>{status}</span>
                  </div>
                  <h3 className="mobile-product-name">{product.productName}</h3>
                  <p className="mobile-product-category">{product.category || 'N/A'}</p>
                  <div className="mobile-inventory-details">
                    <div className="mobile-detail-row">
                      <span className="mobile-detail-label">Quantity</span>
                      <span className="mobile-detail-value">{product.quantity} {product.unit || 'pcs'}</span>
                    </div>
                    <div className="mobile-detail-row">
                      <span className="mobile-detail-label">Reorder Level</span>
                      <span className="mobile-detail-value">{product.reorderPoint} {product.unit || 'pcs'}</span>
                    </div>
                    <div className="mobile-detail-row">
                      <span className="mobile-detail-label">Condition</span>
                      <span className={`condition-badge ${getConditionBadgeClass(getCondition(product))}`}>{getCondition(product)}</span>
                    </div>
                  </div>
                  <div className="mobile-card-footer">
                    <button
                      className="is-view-details-btn"
                      onClick={() => handleViewProduct(product)}
                      type="button"
                    >
                      <ViewIcon />
                      View Details
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {activeRecords.length > 0 && (
        <div className="st-pagination">
          <span className="st-pagination-info">
            Showing {visibleRecords.length} of {activeRecords.length} {isReplacementTab ? 'replacement records' : 'products'}
          </span>
          {visibleRecords.length < activeRecords.length && (
            <div className="st-pagination-controls">
              <button
                type="button"
                className="st-page-btn"
                onClick={() => setVisibleRecordCount((count) => count + 10)}
              >
                See More
              </button>
              <button
                type="button"
                className="st-page-btn"
                onClick={() => setVisibleRecordCount(activeRecords.length)}
              >
                Show All
              </button>
            </div>
          )}
        </div>
      )}


      </div>

      {/* View Product Modal */}
      {showViewModal && <ViewProductModal />}
    </div>
  );
};

export default InventoryStatus;
