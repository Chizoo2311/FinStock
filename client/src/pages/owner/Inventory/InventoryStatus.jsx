import React, { useState, useEffect, useCallback } from 'react';
import { 
  Search, 
  ChevronDown,
  AlertTriangle,
  PackageX,
  Package,
  AlertCircle,
  Eye,
  X,
  Check,
  Copy,
  TrendingDown,
  TrendingUp,
  Clock,
  ArrowRight,
  DollarSign,
  Tag,
  BarChart3,
  Layers,
  Hash,
  Info,
  Upload,
  Repeat,
} from 'lucide-react';
import '../CSS/InventoryStatus.css';
import { productAPI, stockAPI, salesAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';


const InventoryStatus = () => {
  const [products, setProducts] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);
  const [replacementHistory, setReplacementHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('All Stock');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const pageSize = 10;
  const [currentPage, setCurrentPage] = useState(1);

  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [successMessage] = useState('');

  const fetchInventoryStatus = useCallback(async () => {
    try {
      setLoading(true);
      const [productsData, movements, salesData] = await Promise.all([
        productAPI.getAll(),
        stockAPI.getAll(),
        salesAPI.getAll()
      ]);

      // map backend product shape to UI-friendly fields
      const mapped = (productsData || []).map((p) => ({
        _id: p._id,
        sku: p.sku || '',
        productId: p.sku || p.productId || p._id,
        productName: p.name || p.productName || '',
        category: p.category || 'Other',
        quantity: typeof p.stock === 'number' ? p.stock : (p.quantity || 0),
        reorderPoint: Math.max(Number(p.reorderLevel ?? p.reorderPoint ?? 26), 26),
        maxLevel: p.maxLevel || 1000,
        unitPrice: p.price || p.unitPrice || 0,
        unit: p.unit || 'pcs',
        // keep raw status/condition if present; UI computes statuses from quantity
        status: p.status,
        condition: p.condition || 'New',
      }));

      setProducts(mapped);
      setStockMovements((movements || []).map((movement) => ({
        id: movement._id,
        date: movement.date,
        productName: movement.product?.name || 'Unknown',
        productId: movement.product?.sku || movement.product?._id || '',
        category: movement.product?.category || 'Other',
        quantity: Number(movement.quantity || 0),
        reason: movement.reason || '-',
        type: movement.type || '-',
        performedBy: movement.performedBy || 'User'
      })));

      // Build replacement history from sales
      const replacements = (salesData || []).flatMap((sale) => {
        const replacedItems = sale.replacementItems || [];
        return replacedItems.map((item) => ({
          id: `${sale._id}-${item.sku}`,
          saleId: sale._id,
          date: sale.createdAt || sale.date || new Date(),
          originalProductId: item.sku || '',
          originalProductName: item.name || '',
          replacementQuantity: item.quantity || 0,
          replacementValue: item.total || 0,
          replacementStatus: sale.issuedReplacementItems?.some(ir => ir.sku === item.sku) ? 'Issued' : 'Pending',
          customerName: sale.customerName || 'Unknown',
          category: 'Other',
          returnReason: sale.returnReason || '-',
        }));
      });
      setReplacementHistory(replacements);
    } catch (error) {
      console.error('Error fetching inventory status:', error);
      setProducts([]);
      setStockMovements([]);
      setReplacementHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInventoryStatus();
  }, [fetchInventoryStatus]);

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

  const getStockStatus = (quantity, reorderPoint = 26, maxLevel = 1000) => {
    if (quantity === 0) return 'Out of Stock';
    if (quantity <= reorderPoint) return 'Low Stock';
    if (quantity > maxLevel) return 'Overstocked';
    return 'In Stock';
  };

  const getCondition = (product) => {
    if (product.condition) return product.condition;
    if (product.status === 'damaged') return 'Damaged';
    if (product.status === 'returned') return 'Returned';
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
    itemReplacements: replacementHistory.length,
  };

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
    const escapeCsvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    let csvContent = '';
    let filename = `inventory-status-${new Date().toISOString().slice(0, 10)}.csv`;
    let exportCount = 0;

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
      csvContent = [
        ['Date', 'Original SKU', 'Original Product', 'Category', 'Replacement Qty', 'Replacement Value', 'Status', 'Customer', 'Return Reason'],
        ...rows
      ]
        .map((row) => row.map(escapeCsvValue).join(','))
        .join('\n');
      filename = `item-replacement-history-${new Date().toISOString().slice(0, 10)}.csv`;
      exportCount = filteredReplacementEntries.length;
    } else {
      if (!filteredProducts.length) {
        notify.info('No inventory status records to export.');
        return;
      }
      const rows = filteredProducts.map((product) => {
        const status = getStockStatus(product.quantity, product.reorderPoint, product.maxLevel);
        const condition = getCondition(product);

        return [
          product.productId || '',
          product.productName || '',
          product.category || '',
          product.quantity ?? 0,
          product.unit || 'pcs',
          Math.max(Number(product.reorderPoint || 26), 26),
          status,
          condition,
          Number(product.unitPrice || 0).toFixed(2)
        ];
      });

      csvContent = [
        ['SKU', 'Product Name', 'Category', 'Quantity', 'Unit', 'Reorder Level', 'Status', 'Condition', 'Unit Price'],
        ...rows
      ]
        .map((row) => row.map(escapeCsvValue).join(','))
        .join('\n');
      exportCount = filteredProducts.length;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    notify.success(`Exported ${exportCount} record${exportCount === 1 ? '' : 's'}.`);
  };

  const activeRecords = isReplacementTab ? filteredReplacementEntries : filteredProducts;
  const totalPages = Math.ceil(activeRecords.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedProducts = filteredProducts.slice(startIndex, endIndex);
  const paginatedReplacementEntries = filteredReplacementEntries.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, selectedCategory, searchQuery]);

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Low Stock':
        return 'status-low-stock';
      case 'Out of Stock':
        return 'status-out-of-stock';
      case 'Overstocked':
        return 'status-overstocked';
      default:
        return 'status-in-stock';
    }
  };

  const getConditionBadgeClass = (condition) => {
    switch (condition) {
      case 'Damaged':
        return 'condition-damaged';
      case 'Returned':
        return 'condition-returned';
      default:
        return 'condition-new';
    }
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
    const condition = getCondition(selectedProduct);
    const stockPercentage = Math.min((selectedProduct.quantity / selectedProduct.maxLevel) * 100, 100);
    const variance = selectedProduct.quantity - selectedProduct.reorderPoint;
    const totalValue = (Number(selectedProduct.quantity || 0) * Number(selectedProduct.unitPrice || 0));

    const getStatusColor = (s) => {
      switch (s) {
        case 'Low Stock': return { bg: '#fef3c7', text: '#92400e', bar: 'linear-gradient(90deg, #f59e0b, #fbbf24)' };
        case 'Out of Stock': return { bg: '#fee2e2', text: '#991b1b', bar: 'linear-gradient(90deg, #ef4444, #f87171)' };
        case 'Overstocked': return { bg: '#dbeafe', text: '#1e40af', bar: 'linear-gradient(90deg, #3b82f6, #60a5fa)' };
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

            {/* Status + Condition Badges */}
            <div className="is-vd-badges">
              <span className="is-vd-badge" style={{ background: statusColor.bg, color: statusColor.text }}>
                {status === 'Low Stock' && <AlertTriangle size={14} />}
                {status === 'Out of Stock' && <PackageX size={14} />}
                {status === 'Overstocked' && <TrendingUp size={14} />}
                {status === 'In Stock' && <Check size={14} />}
                {status}
              </span>
              <span className={`is-vd-condition-badge ${getConditionBadgeClass(condition)}`}>
                {condition}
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
                <span>Max: {selectedProduct.maxLevel}</span>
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
                    <span className="is-vd-row-label">Maximum Level</span>
                    <span className="is-vd-row-value">{selectedProduct.maxLevel} {selectedProduct.unit || 'pcs'}</span>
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
        <div style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: '18px', color: '#64748b', fontWeight: 500 }}>Loading inventory status...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="inventory-status-container">
      {/* Success Message */}
      {successMessage && (
        <div className="success-message-banner">
          <Check size={18} />
          {successMessage}
        </div>
      )}

      {/* Header */}
      <div className="inventory-header">
        <div className="inventory-header-content">
          <h1 className="inventory-title">Inventory Status</h1>
          <p className="inventory-subtitle">
            Monitor stock levels, manage alerts, and track product conditions
          </p>
        </div>
        <div className="inventory-header-actions">
          <button className="inventory-action-btn export-btn" type="button" onClick={handleExportInventoryStatus}>
            <Upload size={18} />
            Export
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="inventory-stats">
        <div
          className="stat-card stat-all-stock"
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
          className="stat-card stat-low-stock"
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
          className="stat-card stat-out-of-stock"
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
          className="stat-card stat-replacement"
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
      <div className="inventory-table-wrapper desktop-view">
        <div className="inventory-table-header">
          <div className="inventory-table-title-wrap">
            <Package size={20} />
            <h2 className="inventory-table-title">Inventory Status</h2>
            <span className="section-count-badge">{activeRecords.length}</span>
          </div>
        </div>

        {/* TABS INSIDE TABLE */}
        <div className="inventory-controls-bar">
          {/* Left: Tabs */}
          <div className="inventory-tabs">
            <button
              className={`inventory-tab ${activeTab === 'All Stock' ? 'active' : ''}`}
              onClick={() => setActiveTab('All Stock')}
            >
              <Package size={16} />
              All Stock
            </button>
            <button
              className={`inventory-tab ${activeTab === 'Low Stock' ? 'active' : ''}`}
              onClick={() => setActiveTab('Low Stock')}
            >
              <AlertTriangle size={16} />
              Low Stock
            </button>
            <button
              className={`inventory-tab ${activeTab === 'Out of Stock' ? 'active' : ''}`}
              onClick={() => setActiveTab('Out of Stock')}
            >
              <PackageX size={16} />
              Out of Stock
            </button>
            <button
              className={`inventory-tab ${activeTab === 'Item Replacement History' ? 'active' : ''}`}
              onClick={() => setActiveTab('Item Replacement History')}
            >
              <Repeat size={16} />
              Item Replacement History
            </button>
          </div>

          {/* Right: Search and Filters */}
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
              <div className="filter-dropdown-container">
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
            </div>

            
          </div>
        </div>

        {/* TABLE */}
        {activeRecords.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: '#94a3b8', fontSize: '14px', fontWeight: 500 }}>
            {isReplacementTab ? 'No replacement records found matching your criteria' : 'No products found matching your criteria'}
          </div>
        ) : (
          <table className={`inventory-table ${isReplacementTab ? 'replacement-table' : ''}`}>
            <thead>
              {isReplacementTab ? (
                <tr>
                  <th>Date</th>
                  <th>Original SKU</th>
                  <th>Original Product</th>
                  <th>Category</th>
                  <th>Replacement Qty</th>
                  <th>Replacement Value</th>
                  <th>Status</th>
                </tr>
              ) : (
                <tr>
                  <th>Product Name</th>
                  <th>SKU</th>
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
                paginatedReplacementEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="replacement-date-cell">{formatHistoryDate(entry.date)}</td>
                    <td className="replacement-sku-cell"><span className="sku-text">{entry.originalProductId}</span></td>
                    <td className="replacement-product-cell"><span className="product-name">{entry.originalProductName}</span></td>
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
                paginatedProducts.map((product, index) => {
                  const status = getStockStatus(product.quantity, product.reorderPoint, product.maxLevel);

                  return (
                    <tr key={product._id || index}>
                      <td>
                        <span className="product-name">{product.productName}</span>
                      </td>
                      <td>
                        <span className="sku-text">{product.productId}</span>
                      </td>
                      <td>
                        <span className="category-text">{product.category || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="quantity-text">{product.quantity} {product.unit || 'pcs'}</span>
                      </td>
                      <td>
                        <span className="reorder-text">{Math.max(Number(product.reorderPoint || 26), 26)} {product.unit || 'pcs'}</span>
                      </td>
                      <td>
                        <span className={`status-badge ${getStatusBadgeClass(status)}`}>
                          {status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="stock-action-icon"
                          onClick={() => handleViewProduct(product)}
                          title="View details"
                        >
                          <Eye size={16} />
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

      <div className="mobile-view">
        <div className="mobile-cards-container">
          <div className="inventory-controls-bar-mobile">
            <div className="inventory-tabs-mobile">
              <button
                className={`inventory-tab ${activeTab === 'All Stock' ? 'active' : ''}`}
                onClick={() => setActiveTab('All Stock')}
              >
                <Package size={16} />
                All Stock
              </button>
              <button
                className={`inventory-tab ${activeTab === 'Low Stock' ? 'active' : ''}`}
                onClick={() => setActiveTab('Low Stock')}
              >
                <AlertTriangle size={16} />
                Low Stock
              </button>
              <button
                className={`inventory-tab ${activeTab === 'Out of Stock' ? 'active' : ''}`}
                onClick={() => setActiveTab('Out of Stock')}
              >
                <PackageX size={16} />
                Out of Stock
              </button>
              <button
                className={`inventory-tab ${activeTab === 'Item Replacement History' ? 'active' : ''}`}
                onClick={() => setActiveTab('Item Replacement History')}
              >
                <Repeat size={16} />
                Replacement
              </button>
            </div>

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

              <div className="filter-dropdown-container">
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
            </div>
          </div>

          {activeRecords.length === 0 ? (
            <div style={{ padding: '32px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '14px', fontWeight: 500 }}>
              {isReplacementTab ? 'No replacement records found matching your criteria' : 'No products found matching your criteria'}
            </div>
          ) : isReplacementTab ? (
            paginatedReplacementEntries.map((entry) => (
              <div key={entry.id} className="mobile-inventory-card mobile-replacement-card">
                <div className="mobile-card-header">
                  <span className="mobile-card-sku">{entry.originalProductId}</span>
                  <span className={`replacement-status-badge status-${entry.replacementStatus.toLowerCase()}`}>
                    {entry.replacementStatus}
                  </span>
                </div>
                <h3 className="mobile-product-name">{entry.originalProductName}</h3>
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
                    <span className="mobile-detail-value">{entry.customerName || 'Unknown'}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            paginatedProducts.map((product, index) => {
              const status = getStockStatus(product.quantity, product.reorderPoint, product.maxLevel);
              return (
                <div key={product._id || index} className="mobile-inventory-card">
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
                      <span className="mobile-detail-value">{Math.max(Number(product.reorderPoint || 26), 26)} {product.unit || 'pcs'}</span>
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
                      <Eye size={14} />
                      View Details
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Pagination */}
      {activeRecords.length > 0 && (
        <div className="st-pagination">
          <span className="st-pagination-info">
            Showing <strong>{startIndex + 1}-{Math.min(endIndex, activeRecords.length)}</strong> of <strong>{activeRecords.length}</strong>
          </span>
          <div className="st-pagination-controls">
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              <ChevronDown size={16} className="st-chevron-left" />
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
              Math.max(0, currentPage - 3),
              Math.min(totalPages, currentPage + 2)
            ).map((page) => (
              <button
                key={page}
                type="button"
                className={`st-page-num ${page === currentPage ? 'active' : ''}`}
                onClick={() => setCurrentPage(page)}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next
              <ChevronDown size={16} className="st-chevron-right" />
            </button>
          </div>
        </div>
      )}

      {/* View Product Modal */}
      {showViewModal && <ViewProductModal />}
    </div>
  );
};

export default InventoryStatus;
