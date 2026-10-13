import ViewIcon from '../../../components/ViewIcon';
import { useUrlTab } from '../../../hooks/useUrlTab';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Upload,
  Plus,
  Minus,
  ArrowUpDown,
  Search,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Package,
  X,
  ChevronDown,
  Calendar,
  AlertCircle,
  Check,
  Clock,
  ArrowRight,
  User,
  Hash,
  FileText,
  Truck,
  ClipboardList,
  BoxSelect,
} from 'lucide-react';
import '../CSS/StockManagement.css';
import '../CSS/Supplier.css';
import { productAPI, stockAPI, supplierAPI } from '../../../services/api';
import { notify, confirmAction } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, normalizeSearchQuery, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { InlineEmptyState, InlineLoader, LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { createRequestKey, getErrorMessage, hasActiveFilters } from '../../../utils/errorMessages';
import { exportReportWithNotice } from '../../../utils/reportExport';

// Make sure to import your CSS file with the correct path
// import '../CSS/StockManagement.css';

const STOCK_OUT_REASON_OPTIONS = ['Sale', 'Damage', 'Transfer', 'Expired', 'Other'];
const STOCK_OUT_OTHER_REASON_MAX_LENGTH = 120;
const STOCK_HISTORY_PAGE_SIZE = 10;

const formatPerformerName = (movement) => {
  const value = movement?.performedByName
    || movement?.performedByFullName
    || movement?.userName
    || movement?.actorName
    || movement?.createdByName
    || movement?.performedBy;

  if (!value) return '';
  if (typeof value === 'object') {
    return value.fullName || value.name || value.username || value.email || '';
  }

  const text = String(value).trim();
  return text;
};

const StockManagement = ({ setHeaderActions }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useUrlTab('all', ['all', 'stock-in', 'stock-out', 'adjustments']);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showStockInModal, setShowStockInModal] = useState(false);
  const [showStockOutModal, setShowStockOutModal] = useState(false);
  const [selectedMovement, setSelectedMovement] = useState(null);

  // Custom dropdown open states for modals
  const [showAdjProductDD, setShowAdjProductDD] = useState(false);
  const [showAdjTypeDD, setShowAdjTypeDD] = useState(false);
  const [showSIProductDD, setShowSIProductDD] = useState(false);
  const [showSISupplierDD, setShowSISupplierDD] = useState(false);
  const [showSOProductDD, setShowSOProductDD] = useState(false);
  const [showSOReasonDD, setShowSOReasonDD] = useState(false);
  const [adjustmentProductQuery, setAdjustmentProductQuery] = useState('');
  const [stockInProductQuery, setStockInProductQuery] = useState('');
  const [stockOutProductQuery, setStockOutProductQuery] = useState('');
  const dropdownRef = useRef(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterDateRange, setFilterDateRange] = useState('all');
  const [visibleMovementCount, setVisibleMovementCount] = useState(10);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [savingAction, setSavingAction] = useState('');
  const submissionInFlightRef = useRef(false);
  const handledDashboardActionRef = useRef('');
  const requestKeysRef = useRef({ adjustment: null, stockIn: null, stockOut: null });

  // Form states
  const [adjustmentForm, setAdjustmentForm] = useState({
    product: '',
    adjustmentType: '',
    quantity: '',
    reason: '',
  });

  const [stockInForm, setStockInForm] = useState({
    product: '',
    quantity: '',
    supplier: '',
    notes: '',
  });

  const [stockOutForm, setStockOutForm] = useState({
    product: '',
    quantity: '',
    reason: '',
    customReason: '',
    reference: '',
    notes: '',
  });

  const productRead = useCachedQuery('products', {}, productAPI.getAll, { fallback: [] });
  const movementRead = useCachedQuery('stock-movements-view', {}, async () => {
    return (await stockAPI.getAll() || []).map((m) => ({
          id: m._id,
          type: m.type,
          typeClass: m.type === 'Stock In' ? 'stock-in' : m.type === 'Stock Out' ? 'stock-out' : 'adjustment',
          product: m.product?.name || 'Unknown',
          sku: m.product?.sku || '',
          quantity: m.quantity,
          reason: m.reason || '-',
          reference: m.reference || '',
          performedBy: m.performedBy || '',
          performerName: formatPerformerName(m),
          date: new Date(m.date).toLocaleString(),
          rawDate: m.date,
          icon: m.type === 'Stock In' ? TrendingUp : m.type === 'Stock Out' ? TrendingDown : RefreshCw,
          supplier: m.supplier || '',
          notes: m.notes || '',
          currentStock: m.currentStock || 0
      }));
  }, { fallback: [] });
  const supplierRead = useCachedQuery('suppliers', {}, supplierAPI.getAll, { fallback: [] });
  const productsList = productRead.data;
  const setProductsList = productRead.setData;
  const stockMovements = movementRead.data;
  const setStockMovements = movementRead.setData;
  const isLoading = [productRead, movementRead, supplierRead].some((read) => read.loading);
  const loadError = [productRead, movementRead, supplierRead].map((read) => read.error).filter(Boolean).join(' ');
  const loadStockData = () => Promise.all([productRead.reload(), movementRead.reload(), supplierRead.reload()]);

  const stats = useMemo(() => {
    const today = new Date();
    const isSameDay = (a, b) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    const todayMovements = stockMovements.filter((movement) => {
      const raw = movement.rawDate || movement.date;
      const parsed = raw ? new Date(raw) : null;
      return parsed && !Number.isNaN(parsed.getTime()) && isSameDay(parsed, today);
    });

    const stockInQty = todayMovements
      .filter((m) => m.type === 'Stock In')
      .reduce((sum, m) => sum + (Number(m.quantity) || 0), 0);
    const stockInCount = todayMovements.filter((m) => m.type === 'Stock In').length;

    const stockOutQty = todayMovements
      .filter((m) => m.type === 'Stock Out')
      .reduce((sum, m) => sum + (Number(m.quantity) || 0), 0);
    const stockOutCount = todayMovements.filter((m) => m.type === 'Stock Out').length;

    const adjustmentsCount = todayMovements.filter((m) => m.type === 'Adjustment').length;
    const netChange = stockInQty - stockOutQty;

    return [
      {
        title: stockInQty.toLocaleString(),
        subtitle: 'Stock In Today',
        icon: TrendingUp,
        bgColor: '#dcfce7',
        iconColor: '#10b981',
        description: `${stockInCount.toLocaleString()} ${stockInCount === 1 ? 'receipt' : 'receipts'} recorded`,
      },
      {
        title: stockOutQty.toLocaleString(),
        subtitle: 'Stock Out Today',
        icon: TrendingDown,
        bgColor: '#fee2e2',
        iconColor: '#ef4444',
        description: `${stockOutCount.toLocaleString()} ${stockOutCount === 1 ? 'release' : 'releases'} recorded`,
      },
      {
        title: adjustmentsCount.toLocaleString(),
        subtitle: 'Adjustments Today',
        icon: RefreshCw,
        bgColor: '#fef3c7',
        iconColor: '#facc15',
        description: adjustmentsCount > 0
          ? `${adjustmentsCount.toLocaleString()} ${adjustmentsCount === 1 ? 'correction' : 'corrections'} recorded`
          : 'No corrections yet',
      },
      {
        title: `${netChange >= 0 ? '+' : ''}${netChange.toLocaleString()}`,
        subtitle: 'Net Change',
        icon: Package,
        bgColor: '#dbeafe',
        iconColor: '#1e3a5f',
        description: 'Across all products',
      },
    ];
  }, [stockMovements]);




  useEffect(() => {
    const quickAction = location.state?.quickAction;
    const dashboardView = location.state?.dashboardView;
    const actionKey = `${location.key}:${quickAction || dashboardView || ''}`;
    if (
      isLoading
      || (quickAction !== 'stock-adjustment' && quickAction !== 'product-movements' && dashboardView !== 'movements-today')
      || handledDashboardActionRef.current === actionKey
    ) return;

    handledDashboardActionRef.current = actionKey;
    if (quickAction === 'stock-adjustment') {
      if (location.state?.productId) setAdjustmentForm((form) => ({ ...form, product: location.state.productId }));
      setShowAdjustmentModal(true);
    } else if (quickAction === 'product-movements') {
      setFilterDateRange('all');
      setFilterType('all');
      setSearchInput(location.state?.productSearch || '');
      setSearchQuery(location.state?.productSearch || '');
    } else {
      setFilterDateRange('today');
      setFilterType('all');
    }

    const remainingState = { ...(location.state || {}) };
    delete remainingState.quickAction;
    delete remainingState.dashboardView;
    const nextSearch = new URLSearchParams(location.search);
    nextSearch.set('tab', quickAction === 'stock-adjustment' ? 'adjustments' : 'all');
    navigate(`${location.pathname}?${nextSearch}`, {
      replace: true,
      state: Object.keys(remainingState).length ? remainingState : null
    });
  }, [isLoading, location.key, location.pathname, location.search, location.state, navigate]);

  // debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(normalizeSearchQuery(searchInput));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filteredMovements = stockMovements.filter((movement) => {
    const matchesSearch =
      movement.product.toLowerCase().includes(searchQuery.toLowerCase()) ||
      movement.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      movement.performedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (movement.performerName || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesTab =
      activeTab === 'all' ||
      (activeTab === 'stock-in' && movement.typeClass === 'stock-in') ||
      (activeTab === 'stock-out' && movement.typeClass === 'stock-out') ||
      (activeTab === 'adjustments' && movement.typeClass === 'adjustment');

    const matchesFilterType =
      filterType === 'all' ||
      (filterType === 'stock-in' && movement.typeClass === 'stock-in') ||
      (filterType === 'stock-out' && movement.typeClass === 'stock-out') ||
      (filterType === 'adjustment' && movement.typeClass === 'adjustment');

    const raw = movement.rawDate || movement.date;
    const movementDate = raw ? new Date(raw) : null;
    const isValidDate = movementDate && !Number.isNaN(movementDate.getTime());

    const now = new Date();
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

    let matchesDate = true;
    if (filterDateRange !== 'all') {
      if (!isValidDate) {
        matchesDate = false;
      } else if (filterDateRange === 'today') {
        const todayStart = startOfDay(now);
        const todayEnd = endOfDay(now);
        matchesDate = movementDate >= todayStart && movementDate <= todayEnd;
      } else if (filterDateRange === 'last7') {
        const start = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
        const end = endOfDay(now);
        matchesDate = movementDate >= start && movementDate <= end;
      } else if (filterDateRange === 'thisMonth') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0));
        matchesDate = movementDate >= start && movementDate <= end;
      }
    }

    return matchesSearch && matchesTab && matchesFilterType && matchesDate;
  });
  const visibleMovements = filteredMovements.slice(0, visibleMovementCount);
  const movementFiltersActive = stockMovements.length > 0 && hasActiveFilters(searchQuery, activeTab, filterType, filterDateRange);
  const clearMovementFilters = () => {
    setSearchInput('');
    setSearchQuery('');
    setActiveTab('all');
    setFilterType('all');
    setFilterDateRange('all');
  };

  useEffect(() => {
    setVisibleMovementCount(10);
  }, [activeTab, filterDateRange, filterType, searchQuery]);

  // Stock In lists only suppliers that can supply the selected product: those whose categories include the
  // product's category, and any supplier already linked to the product in Product Catalog.
  const stockInSupplierOptions = useMemo(() => {
    const product = productsList.find((item) => item._id === stockInForm.product);
    if (!product) return [];
    const same = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
    const links = Array.isArray(product.suppliers) ? product.suppliers : [];
    const linkedIds = new Set(links.map((link) => String(link?.supplierId || '')).filter(Boolean));
    const linkedNames = [...links.map((link) => (typeof link === 'string' ? link : link?.name)), product.supplierName].filter(Boolean);
    return supplierRead.data
      .filter((supplier) => supplier?.status === 'Active' && supplier.company && (
        (supplier.categories || []).some((category) => same(category, product.category))
        || linkedIds.has(String(supplier._id))
        || linkedNames.some((name) => same(name, supplier.company))
      ))
      .map((supplier) => supplier.company);
  }, [productsList, stockInForm.product, supplierRead.data]);

  // A supplier chosen for one product is cleared when another product is selected and it no longer applies.
  useEffect(() => {
    if (stockInForm.supplier && !stockInSupplierOptions.includes(stockInForm.supplier)) {
      setStockInForm((current) => ({ ...current, supplier: '' }));
    }
  }, [stockInForm.supplier, stockInSupplierOptions]);

  // Handle view movement
  const handleViewMovement = (movement) => {
    setSelectedMovement(movement);
    setShowViewModal(true);
  };

  // Handle adjustment form submission
  const handleAdjustmentSubmit = async (e) => {
    e.preventDefault();
    if (submissionInFlightRef.current) return;
    if (!adjustmentForm.product || !adjustmentForm.adjustmentType || !adjustmentForm.quantity || !adjustmentForm.reason) {
      notify.warning('Please fill in all required fields');
      return;
    }
    // find product by id
    const prod = productsList.find((p) => p._id === adjustmentForm.product);
    if (!prod) {
      notify.error('Selected product not found');
      return;
    }

    const qty = parseInt(adjustmentForm.quantity);
    const newStock = adjustmentForm.adjustmentType === 'increase' ? (prod.stock || 0) + qty : Math.max(0, (prod.stock || 0) - qty);

    setShowAdjustmentModal(false);
    const confirmed = await confirmAction({
      title: 'Confirm Adjustment',
      text: `Adjust ${qty} units for ${prod.name}? Current ${(prod.stock || 0).toLocaleString()} → ${newStock.toLocaleString()}.`,
      confirmText: 'Apply',
      cancelText: 'Cancel',
      icon: 'question'
    });
    if (!confirmed) {
      setShowAdjustmentModal(true);
      return;
    }

    try {
      submissionInFlightRef.current = true;
      setSavingAction('adjustment');
      requestKeysRef.current.adjustment ||= createRequestKey('adjustment');
      const created = await stockAPI.create({
        clientRequestId: requestKeysRef.current.adjustment,
        product: prod._id,
        type: 'Adjustment',
        direction: adjustmentForm.adjustmentType,
        quantity: qty,
        reason: adjustmentForm.reason,
        notes: adjustmentForm.reason
      });
      const updated = { ...prod, stock: created.currentStock };

      const newMovement = {
        id: created._id,
        type: created.type,
        typeClass: 'adjustment',
        product: created.product?.name || updated.name,
        sku: created.product?.sku || updated.sku || prod.sku,
        quantity: created.quantity,
        reason: created.reason || '-',
        performedBy: created.performedBy || '',
        performerName: formatPerformerName(created),
        date: new Date(created.date).toLocaleString(),
        rawDate: created.date,
        icon: RefreshCw,
        notes: created.notes || '',
        currentStock: created.currentStock ?? updated.stock,
      };
      setProductsList((prev) => prev.map(p => p._id === updated._id ? updated : p));
      setStockMovements((prev) => [newMovement, ...prev]);
      setSuccessMessage('Stock adjustment recorded successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      setShowAdjustmentModal(false);
      setAdjustmentForm({ product: '', adjustmentType: '', quantity: '', reason: '' });
      requestKeysRef.current.adjustment = null;
    } catch (err) {
      console.error('Error applying adjustment', err);
      notify.error(getErrorMessage(err, 'The adjustment could not be recorded. Inventory was not changed; refresh the product and try again.'));
      if ([404, 409].includes(err.response?.status)) loadStockData();
    } finally {
      submissionInFlightRef.current = false;
      setSavingAction('');
    }
  };

  // Handle stock in submission
  const handleStockInSubmit = async (e) => {
    e.preventDefault();
    if (submissionInFlightRef.current) return;
    if (!stockInForm.product || !stockInForm.quantity) {
      notify.warning('Please fill in all required fields');
      return;
    }
    const prod = productsList.find((p) => p._id === stockInForm.product);
    if (!prod) {
      notify.error('Selected product not found');
      return;
    }

    const qty = parseInt(stockInForm.quantity);
    const newStock = (prod.stock || 0) + qty;

    setShowStockInModal(false);
    const confirmed = await confirmAction({
      title: 'Confirm Stock In',
      text: `Receive ${qty} units of ${prod.name}? Current ${(prod.stock || 0).toLocaleString()} → ${newStock.toLocaleString()}.`,
      confirmText: 'Receive',
      cancelText: 'Cancel',
      icon: 'question'
    });
    if (!confirmed) {
      setShowStockInModal(true);
      return;
    }

    try {
      submissionInFlightRef.current = true;
      setSavingAction('stockIn');
      requestKeysRef.current.stockIn ||= createRequestKey('stock-in');
      const created = await stockAPI.create({
        clientRequestId: requestKeysRef.current.stockIn,
        product: prod._id,
        type: 'Stock In',
        quantity: qty,
        supplier: stockInForm.supplier,
        notes: stockInForm.notes
      });
      const updated = { ...prod, stock: created.currentStock };

      const newMovement = {
        id: created._id,
        type: created.type,
        typeClass: 'stock-in',
        product: created.product?.name || updated.name,
        sku: created.product?.sku || updated.sku || prod.sku,
        quantity: created.quantity,
        reason: '-',
        performedBy: created.performedBy || '',
        performerName: formatPerformerName(created),
        date: new Date(created.date).toLocaleString(),
        rawDate: created.date,
        icon: TrendingUp,
        supplier: created.supplier || stockInForm.supplier,
        notes: created.notes || '',
        currentStock: created.currentStock ?? updated.stock,
      };

      setProductsList((prev) => prev.map(p => p._id === updated._id ? updated : p));
      setStockMovements((prev) => [newMovement, ...prev]);
      setSuccessMessage('Stock received successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      setShowStockInModal(false);
      setStockInForm({ product: '', quantity: '', supplier: '', notes: '' });
      requestKeysRef.current.stockIn = null;
    } catch (err) {
      console.error('Error receiving stock', err);
      notify.error(getErrorMessage(err, 'Stock could not be received. Inventory was not changed; review the entry and try again.'));
      if ([404, 409].includes(err.response?.status)) loadStockData();
    } finally {
      submissionInFlightRef.current = false;
      setSavingAction('');
    }
  };

  // Handle stock out submission
  const handleStockOutSubmit = async (e) => {
    e.preventDefault();
    if (submissionInFlightRef.current) return;
    const stockOutReason = stockOutForm.reason === 'Other'
      ? stockOutForm.customReason.trim()
      : stockOutForm.reason;

    if (!stockOutForm.product || !stockOutForm.quantity || !stockOutForm.reason) {
      notify.warning('Please fill in all required fields');
      return;
    }

    if (stockOutForm.reason === 'Other' && !stockOutReason) {
      notify.warning('Please enter the other reason for this stock out.');
      return;
    }

    const prod = productsList.find((p) => p._id === stockOutForm.product);
    if (!prod) {
      notify.error('Selected product not found');
      return;
    }

    const qty = parseInt(stockOutForm.quantity);
    const newStock = Math.max(0, (prod.stock || 0) - qty);

    setShowStockOutModal(false);
    const confirmed = await confirmAction({
      title: 'Confirm Stock Out',
      text: `Release ${qty} units of ${prod.name}? Current ${(prod.stock || 0).toLocaleString()} → ${newStock.toLocaleString()}.`,
      confirmText: 'Release',
      cancelText: 'Cancel',
      icon: 'warning'
    });
    if (!confirmed) {
      setShowStockOutModal(true);
      return;
    }

    try {
      submissionInFlightRef.current = true;
      setSavingAction('stockOut');
      requestKeysRef.current.stockOut ||= createRequestKey('stock-out');
      const created = await stockAPI.create({
        clientRequestId: requestKeysRef.current.stockOut,
        product: prod._id,
        type: 'Stock Out',
        quantity: qty,
        reason: stockOutReason,
        reference: stockOutForm.reference || '',
        notes: stockOutForm.notes || ''
      });
      const updated = { ...prod, stock: created.currentStock };

      const newMovement = {
        id: created._id,
        type: created.type,
        typeClass: 'stock-out',
        product: created.product?.name || updated.name,
        sku: created.product?.sku || updated.sku || prod.sku,
        quantity: created.quantity,
        reason: created.reason || stockOutReason || '-',
        performedBy: created.performedBy || '',
        performerName: formatPerformerName(created),
        date: new Date(created.date).toLocaleString(),
        rawDate: created.date,
        icon: TrendingDown,
        reference: created.reference || stockOutForm.reference || '',
        notes: created.notes || '',
        currentStock: created.currentStock ?? updated.stock,
      };

      setProductsList((prev) => prev.map(p => p._id === updated._id ? updated : p));
      setStockMovements((prev) => [newMovement, ...prev]);
      setSuccessMessage('Stock released successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      setShowStockOutModal(false);
      setStockOutForm({ product: '', quantity: '', reason: '', customReason: '', reference: '', notes: '' });
      requestKeysRef.current.stockOut = null;
    } catch (err) {
      console.error('Error releasing stock', err);
      notify.error(getErrorMessage(err, 'Stock could not be released. Inventory was not changed; refresh the product and try again.'));
      if ([404, 409].includes(err.response?.status)) loadStockData();
    } finally {
      submissionInFlightRef.current = false;
      setSavingAction('');
    }
  };

  const getProductStock = (productId) => {
    const p = productsList.find((prod) => prod._id === productId);
    return p ? (p.stock || 0) : 0;
  };

  const handleInputChange = (field, value, form, setForm, maxQty) => {
    if (field === 'quantity') {
      if (value === '') { setForm((prev) => ({ ...prev, [field]: '' })); return; }
      const cap = maxQty || 99999;
      const num = Math.min(Math.max(parseInt(value) || 0, 1), cap);
      setForm((prev) => ({ ...prev, [field]: num }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Close all modal dropdowns
  const closeAllDropdowns = () => {
    setShowAdjProductDD(false);
    setShowAdjTypeDD(false);
    setShowSIProductDD(false);
    setShowSISupplierDD(false);
    setShowSOProductDD(false);
    setShowSOReasonDD(false);
    setAdjustmentProductQuery('');
    setStockInProductQuery('');
    setStockOutProductQuery('');
  };

  const handleCloseAdjustmentModal = () => {
    closeAllDropdowns();
    setShowAdjustmentModal(false);
  };

  const handleCloseStockInModal = () => {
    closeAllDropdowns();
    setShowStockInModal(false);
  };

  const handleCloseStockOutModal = () => {
    closeAllDropdowns();
    setShowStockOutModal(false);
  };

  // Click-outside handler for custom dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !e.target.closest('.filter-dropdown-container')) {
        closeAllDropdowns();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper to get product name by ID
  const getProductName = (id) => {
    const p = productsList.find((prod) => prod._id === id);
    return p ? p.name : '';
  };

  const getMatchingProducts = (query) => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return productsList;

    return productsList.filter((product) => [product.name, product.sku, product.productCode]
      .some((value) => String(value || '').toLowerCase().includes(normalizedQuery)));
  };

  // Export stock movements to CSV
  const handleExportCSV = () => {
    if (!stockMovements || stockMovements.length === 0) {
      notify.info('No movements to export');
      return;
    }

    const rows = stockMovements.map(m => [
      m.date || '',
      m.type,
      m.product || '',
      m.sku || '',
      m.quantity,
      m.currentStock ?? '',
      m.reason || '',
      m.performedBy || '',
      m.notes || ''
    ]);

    exportReportWithNotice({
      filename: 'stock-movements',
      title: 'Stock Movements',
      details: [['Scope', 'The records shown on screen when exported, with the current search and filters']],
      columns: [
        { header: 'Date' }, { header: 'Type' }, { header: 'Product' }, { header: 'Product Code' },
        { header: 'Quantity', type: 'number' }, { header: 'Stock After', type: 'number' },
        { header: 'Reason' }, { header: 'Performed By' }, { header: 'Notes' }
      ],
      rows
    }, `Exported ${rows.length} stock movement${rows.length === 1 ? '' : 's'}.`);
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <button
        className="stock-action-btn export-btn stock-header-export owner-export-icon-btn"
        onClick={handleExportCSV}
        type="button"
        aria-label="Export stock movements"
        title="Export stock movements"
      >
        <Upload size={18} />
      </button>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, stockMovements]);

  const renderViewMovementModal = () => {
    if (!selectedMovement) return null;

    const movementIcon = selectedMovement.type === 'Stock In' ? TrendingUp
      : selectedMovement.type === 'Stock Out' ? TrendingDown : RefreshCw;
    const MovIcon = movementIcon;

    const previousStock = selectedMovement.typeClass === 'stock-in'
      ? (selectedMovement.currentStock || 0) - (Number(selectedMovement.quantity) || 0)
      : selectedMovement.typeClass === 'stock-out'
        ? (selectedMovement.currentStock || 0) + (Number(selectedMovement.quantity) || 0)
        : selectedMovement.currentStock || 0;

    const quantitySign = selectedMovement.typeClass === 'stock-in' ? '+' : '-';
    const movementNotes = String(
      selectedMovement.notes
      || selectedMovement.note
      || selectedMovement.description
      || ''
    ).trim();
    const movementReference = String(selectedMovement.reference || '').trim();

    return (
      <div className="um-modal-overlay" onClick={() => setShowViewModal(false)}>
        <div className="sa-modal sm-view-modal" onClick={(e) => e.stopPropagation()}>
          <div className="sa-modal-header">
            <div className="sa-modal-header-left">
              <div className={`sa-modal-icon sm-view-icon ${selectedMovement.typeClass}`}>
                <MovIcon size={22} />
              </div>
              <div>
                <h2 className="sa-modal-title">{selectedMovement.type}</h2>
                <p className="sa-modal-subtitle">Movement Details</p>
              </div>
            </div>
            <button
              className="modal-close-btn5"
              onClick={() => setShowViewModal(false)}
              title="Close"
            >
              <X size={20} />
            </button>
          </div>

          <div className="sa-modal-body sm-view-body">

            {/* Stock Flow Visualization */}
            <div className={`vd-flow-card ${selectedMovement.typeClass}`}>
              <div className="vd-flow-item">
                <span className="vd-flow-label">Previous Stock</span>
                <span className="vd-flow-value">{previousStock.toLocaleString()}</span>
              </div>
              <div className="vd-flow-arrow">
                <span className={`vd-flow-qty ${selectedMovement.typeClass}`}>
                  {quantitySign}{Number(selectedMovement.quantity).toLocaleString()}
                </span>
                <ArrowRight size={20} />
              </div>
              <div className="vd-flow-item">
                <span className="vd-flow-label">Current Stock</span>
                <span className="vd-flow-value vd-flow-current">{(selectedMovement.currentStock || 0).toLocaleString()}</span>
              </div>
            </div>

            {/* Info Cards */}
            <div className="vd-cards-grid">

              {/* Product Card */}
              <div className="vd-info-card">
                <div className="vd-card-header">
                  <Package size={16} />
                  <span>Product Information</span>
                </div>
                <div className="vd-card-rows">
                  <div className="vd-card-row">
                    <span className="vd-row-label">Product</span>
                    <span className="vd-row-value">{selectedMovement.product}</span>
                  </div>
                  <div className="vd-card-row">
                    <span className="vd-row-label">SKU</span>
                    <span className="vd-row-value vd-mono">{selectedMovement.sku || '—'}</span>
                  </div>
                  <div className="vd-card-row">
                    <span className="vd-row-label">Quantity</span>
                    <span className={`vd-row-value vd-qty-badge ${selectedMovement.typeClass}`}>
                      {quantitySign}{Number(selectedMovement.quantity).toLocaleString()} units
                    </span>
                  </div>
                  {selectedMovement.reason && selectedMovement.reason !== '-' && (
                    <div className="vd-card-row">
                      <span className="vd-row-label">Reason</span>
                      <span className="vd-row-value">{selectedMovement.reason}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Transaction Card */}
              <div className="vd-info-card">
                <div className="vd-card-header">
                  <ClipboardList size={16} />
                  <span>Transaction Details</span>
                </div>
                <div className="vd-card-rows">
                  <div className="vd-card-row">
                    <span className="vd-row-label"><User size={13} /> Performed By</span>
                    <span className="vd-row-value">{selectedMovement.performerName || selectedMovement.performedBy || '—'}</span>
                  </div>
                  <div className="vd-card-row">
                    <span className="vd-row-label"><Calendar size={13} /> Date & Time</span>
                    <span className="vd-row-value">{selectedMovement.date}</span>
                  </div>
                  <div className="vd-card-row">
                    <span className="vd-row-label"><Hash size={13} /> Movement ID</span>
                    <span className="vd-row-value vd-mono vd-id-text">{selectedMovement.id?.slice(-8) || '—'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Contextual Section */}
            {selectedMovement.typeClass === 'stock-in' && (
              <div className="vd-info-card vd-context-card">
                <div className="vd-card-header vd-card-header-green">
                  <Truck size={16} />
                  <span>Supplier Information</span>
                </div>
                <div className="vd-card-rows">
                  <div className="vd-card-row">
                    <span className="vd-row-label">Reference</span>
                    <span className="vd-row-value vd-mono">{movementReference || '—'}</span>
                  </div>
                  <div className="vd-card-row">
                    <span className="vd-row-label">Supplier</span>
                    <span className="vd-row-value">{selectedMovement.supplier || 'N/A'}</span>
                  </div>
                  <div className="vd-card-row vd-card-row-full sm-detail-notes-row">
                    <span className="vd-row-label sm-detail-notes-label"><FileText size={13} /> Notes</span>
                    <div className={`sm-detail-notes-value ${movementNotes ? '' : 'is-empty'}`}>
                      {movementNotes || 'No notes recorded'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selectedMovement.typeClass === 'stock-out' && (
              <div className="vd-info-card vd-context-card">
                <div className="vd-card-header vd-card-header-red">
                  <FileText size={16} />
                  <span>Outgoing Details</span>
                </div>
                <div className="vd-card-rows">
                  <div className="vd-card-row">
                    <span className="vd-row-label">Reference / Invoice</span>
                    <span className="vd-row-value vd-mono">{movementReference || '—'}</span>
                  </div>
                  <div className="vd-card-row vd-card-row-full sm-detail-notes-row">
                    <span className="vd-row-label sm-detail-notes-label"><FileText size={13} /> Notes</span>
                    <div className={`sm-detail-notes-value ${movementNotes ? '' : 'is-empty'}`}>
                      {movementNotes || 'No notes recorded'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selectedMovement.typeClass === 'adjustment' && (
              <div className="vd-info-card vd-context-card">
                <div className="vd-card-header vd-card-header-amber">
                  <AlertCircle size={16} />
                  <span>Adjustment Details</span>
                </div>
                <div className="vd-card-rows">
                  <div className="vd-card-row">
                    <span className="vd-row-label">Reference</span>
                    <span className="vd-row-value vd-mono">{movementReference || '—'}</span>
                  </div>
                  <div className="vd-card-row vd-card-row-full sm-detail-notes-row">
                    <span className="vd-row-label sm-detail-notes-label"><FileText size={13} /> Notes</span>
                    <div className={`sm-detail-notes-value ${movementNotes || selectedMovement.reason ? '' : 'is-empty'}`}>
                      {movementNotes || selectedMovement.reason || 'No notes recorded'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    );
  };

  return (
    <div className="stock-management-container">
      {/* Success Message */}
      {successMessage && (
        <div className="success-message-banner">
          <Check size={18} />
          {successMessage}
        </div>
      )}

      {isLoading ? (
        <LoadingSkeleton rows={7} label="Loading products and stock movement history" />
      ) : loadError && !movementRead.hasData ? (
        <SystemState
          state="error"
          title="Stock management data could not be loaded"
          message={loadError}
          actionLabel="Retry"
          onAction={loadStockData}
        />
      ) : (
        <>
      {loadError && (
        <SystemState state="error" compact title="Some stock data may be out of date" message={loadError} actionLabel="Retry" onAction={loadStockData} />
      )}

      {/* Stats Cards */}
      <div className="stock-stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <div key={index} className="summary-metric-card stock-stat-card">
              <div className="stock-stat-info">
                <p className="stock-stat-label">{stat.subtitle}</p>
                <h3 className="stock-stat-value">{stat.title}</h3>
                <p className="stock-stat-description">{stat.description}</p>
              </div>
              <div
                className="stock-stat-icon"
                style={{ background: stat.bgColor }}
              >
                <Icon size={20} color={stat.iconColor} strokeWidth={2.5} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Stock Movement History */}
      <div className="stock-history-card">
        <div className="stock-history-header">
          <div className="history-title-wrapper">
            <Calendar size={20} />
            <h2 className="history-title">Stock Movement History</h2>
            <span className="section-count-badge">{filteredMovements.length}</span>
          </div>

          <div className="stock-header-actions stock-history-actions">
            <button
              className="stock-action-btn stock-in-btn"
              onClick={() => setShowStockInModal(true)}
              type="button"
            >
              <TrendingUp size={18} />
              Stock in
            </button>
            <button
              className="stock-action-btn stock-out-btn"
              onClick={() => setShowStockOutModal(true)}
              type="button"
            >
              <TrendingDown size={18} />
              Stock out
            </button>
            <button
              className="stock-action-btn adjustment-btn"
              onClick={() => setShowAdjustmentModal(true)}
              type="button"
            >
              <ArrowUpDown size={18} />
              Adjustment
            </button>
          </div>
        </div>

        <div className="stock-tabs-row">
          <div className="stock-tabs">
            <button
              className={`stock-tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              All movements
            </button>
            <button
              className={`stock-tab ${activeTab === 'stock-in' ? 'active' : ''}`}
              onClick={() => setActiveTab('stock-in')}
            >
              Stock in
            </button>
            <button
              className={`stock-tab ${activeTab === 'stock-out' ? 'active' : ''}`}
              onClick={() => setActiveTab('stock-out')}
            >
              Stock out
            </button>
            <button
              className={`stock-tab ${
                activeTab === 'adjustments' ? 'active' : ''
              }`}
              onClick={() => setActiveTab('adjustments')}
            >
              Adjustments
            </button>
          </div>

          <div className="history-actions">
            <div className="search-wrapper">
              <Search className="search-icon" size={18} />
              <input
                type="text"
                placeholder="Search movements..."
                className="search-input"
                value={searchInput}
                onChange={(e) => setSearchInput(sanitizeSearchInput(e.target.value))}
                maxLength={SEARCH_MAX_LENGTH}
              />
              {searchInput && (
                <button
                  className="clear-btn"
                  onClick={() => { setSearchInput(''); setSearchQuery(''); }}
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <div className="inline-filters">
              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${filterDateRange !== 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setShowDateDropdown(!showDateDropdown);
                    setShowTypeDropdown(false);
                  }}
                >
                  <span>{filterDateRange === 'today' ? 'Today' : filterDateRange === 'last7' ? 'Last 7 Days' : (
                    filterDateRange === 'all' ? 'All Dates' : 'This Month')
                  }</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showDateDropdown && (
                  <div className="filter-dropdown-menu">
                    {['Today', 'Last 7 Days', 'This Month', 'All Dates'].map((opt, i) => (
                      <button
                        key={i}
                        className={`filter-dropdown-item ${((opt === 'Today' && filterDateRange === 'today') ||
                          (opt === 'Last 7 Days' && filterDateRange === 'last7') ||
                          (opt === 'All Dates' && filterDateRange === 'all') ||
                          (opt === 'This Month' && filterDateRange === 'thisMonth')) ? 'active' : ''}`}
                        onClick={() => {
                          const val = opt === 'Today' ? 'today' : opt === 'Last 7 Days' ? 'last7' : opt === 'This Month' ? 'thisMonth' : 'all';
                          setFilterDateRange(val);
                          setShowDateDropdown(false);
                        }}
                      >
                        {((opt === 'Today' && filterDateRange === 'today') ||
                          (opt === 'Last 7 Days' && filterDateRange === 'last7') ||
                          (opt === 'All Dates' && filterDateRange === 'all') ||
                          (opt === 'This Month' && filterDateRange === 'thisMonth')) ? (
                          <span className="checkmark">✓</span>
                        ) : null}
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${(filterType !== 'all' || showTypeDropdown) ? 'active' : ''}`}
                  onClick={() => {
                    setShowTypeDropdown(!showTypeDropdown);
                    setShowDateDropdown(false);
                  }}
                >
                  <span>{filterType === 'all' ? 'All Types' : (
                    filterType === 'stock-in' ? 'Stock In' : filterType === 'stock-out' ? 'Stock Out' : 'Adjustment')
                  }</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showTypeDropdown && (
                  <div className="filter-dropdown-menu">
                    {['All Types', 'Stock In', 'Stock Out', 'Adjustment'].map((opt, i) => (
                      <button
                        key={i}
                        className={`filter-dropdown-item ${((opt === 'All Types' && filterType === 'all') ||
                          (opt === 'Stock In' && filterType === 'stock-in') ||
                          (opt === 'Stock Out' && filterType === 'stock-out') ||
                          (opt === 'Adjustment' && filterType === 'adjustment')) ? 'active' : ''}`}
                        onClick={() => {
                          const val = opt === 'All Types' ? 'all' : opt === 'Stock In' ? 'stock-in' : opt === 'Stock Out' ? 'stock-out' : 'adjustment';
                          setFilterType(val);
                          setActiveTab('all');
                          setShowTypeDropdown(false);
                        }}
                      >
                        {((opt === 'All Types' && filterType === 'all') ||
                          (opt === 'Stock In' && filterType === 'stock-in') ||
                          (opt === 'Stock Out' && filterType === 'stock-out') ||
                          (opt === 'Adjustment' && filterType === 'adjustment')) ? (
                          <span className="checkmark">✓</span>
                        ) : null}
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Table - Desktop */}
        <div className="stock-table-wrapper desktop-view">
          <table className="stock-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Product</th>
                <th>Quantity</th>
                <th>Reason</th>
                <th>Performed By</th>
                <th>Date & Time</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredMovements.length > 0 ? (
                visibleMovements.map((movement) => {
                  const Icon = movement.icon;
                  return (
                    <tr key={movement.id}>
                      <td>
                        <span className={`type-badge ${movement.typeClass}`}>
                          <Icon size={14} />
                          {movement.type}
                        </span>
                      </td>
                      <td>
                        <div className="product-name">{movement.product}</div>
                      </td>
                      <td>
                        <span
                          className={`quantity-value ${
                            movement.typeClass === 'stock-in'
                              ? 'positive'
                              : movement.typeClass === 'stock-out'
                              ? 'negative'
                              : 'adjustment'
                          }`}
                        >
                          {movement.typeClass === 'stock-in' ? '+' : '-'}
                          {movement.quantity}
                        </span>
                      </td>
                      <td>
                        <span className="reason-text">{movement.reason}</span>
                      </td>
                      <td>
                        <span className="performer-text">
                          {movement.performerName || movement.performedBy}
                        </span>
                      </td>
                      <td>
                        <span className="date-text">{movement.date}</span>
                      </td>
                      <td className="action-cell">
                        <button data-view-icon-only="true"
                          className="stock-action-icon"
                          title="View details"
                          onClick={() => handleViewMovement(movement)}
                        >
                          <ViewIcon />
                        </button>
                        {/* copy action removed (keeps View details only) */}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <TableStateRow
                  colSpan={7}
                  state="empty"
                  icon={ArrowUpDown}
                  title={movementFiltersActive ? 'No stock movements match this view' : 'No stock movements yet'}
                  message={movementFiltersActive ? 'Clear the search and filters, or choose another date range.' : 'Stock receipts, releases, and adjustments will appear here after they are recorded.'}
                  actionLabel={movementFiltersActive ? 'Clear filters' : productsList.length ? 'Record stock in' : undefined}
                  onAction={movementFiltersActive ? clearMovementFilters : productsList.length ? () => setShowStockInModal(true) : undefined}
                  actionIcon={movementFiltersActive ? X : Plus}
                />
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        {filteredMovements.length > 0 ? (
          <div className="stock-mobile-list mobile-view">
            {visibleMovements.map((movement) => {
              const Icon = movement.icon;
              return (
                <div key={movement.id} className="stock-mobile-card">
                  <div className="stock-mobile-header">
                    <span className={`type-badge ${movement.typeClass}`}>
                      <Icon size={14} />
                      {movement.type}
                    </span>
                    <span className="date-text">{movement.date}</span>
                  </div>
                  <div className="stock-mobile-body">
                    <div className="stock-mobile-row">
                      <span className="stock-mobile-label">Product</span>
                      <span className="stock-mobile-value">{movement.product}</span>
                    </div>
                    <div className="stock-mobile-row">
                      <span className="stock-mobile-label">Quantity</span>
                      <span
                        className={`quantity-value ${
                          movement.typeClass === 'stock-in'
                            ? 'positive'
                            : movement.typeClass === 'stock-out'
                            ? 'negative'
                            : 'adjustment'
                        }`}
                      >
                        {movement.typeClass === 'stock-in' ? '+' : '-'}
                        {movement.quantity}
                      </span>
                    </div>
                    {movement.reason && (
                      <div className="stock-mobile-row">
                        <span className="stock-mobile-label">Reason</span>
                        <span className="stock-mobile-value">{movement.reason}</span>
                      </div>
                    )}
                    {(movement.performerName || movement.performedBy) && (
                      <div className="stock-mobile-row">
                        <span className="stock-mobile-label">Performed By</span>
                        <span className="stock-mobile-value">{movement.performerName || movement.performedBy}</span>
                      </div>
                    )}
                  </div>
                  <div className="stock-mobile-actions">
                    <button
                      type="button"
                      className="stock-mobile-btn"
                      onClick={() => handleViewMovement(movement)}
                    >
                      <ViewIcon />
                      View
                    </button>
                    {/* mobile copy action removed (keeps View only) */}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mobile-view">
            <SystemState
              state="empty"
              compact
              icon={ArrowUpDown}
              title={movementFiltersActive ? 'No stock movements match this view' : 'No stock movements yet'}
              message={movementFiltersActive ? 'Clear the filters to see all movement history.' : 'New stock activity will appear here.'}
              actionLabel={movementFiltersActive ? 'Clear filters' : productsList.length ? 'Record stock in' : undefined}
              onAction={movementFiltersActive ? clearMovementFilters : productsList.length ? () => setShowStockInModal(true) : undefined}
              actionIcon={movementFiltersActive ? X : Plus}
            />
          </div>
        )}

        {filteredMovements.length > 0 && (
          <div className="st-pagination stock-movement-show-more" aria-live="polite">
            <span className="st-pagination-info">
              Showing <strong>{visibleMovements.length}</strong> of <strong>{filteredMovements.length}</strong> movements
            </span>
            {visibleMovements.length < filteredMovements.length && (
              <div className="st-pagination-controls">
                <button
                  type="button"
                  className="st-page-btn"
                  onClick={() => setVisibleMovementCount((count) => count + 10)}
                >
                  See More
                </button>
                <button
                  type="button"
                  className="st-page-btn"
                  onClick={() => setVisibleMovementCount(filteredMovements.length)}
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

      {/* View Movement Modal */}
      {showViewModal && renderViewMovementModal()}

      {/* Adjustment Modal */}
      {showAdjustmentModal && (
        <div className="um-modal-overlay" onClick={handleCloseAdjustmentModal}>
          <div className="sa-modal sm-action-modal sm-adjustment-modal" onClick={e => e.stopPropagation()}>
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon sm-adjustment-icon">
                  <RefreshCw size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title">Stock adjustment</h2>
                  <p className="sa-modal-subtitle">Correct stock quantity after a recount or write-off</p>
                </div>
              </div>
              <button className="modal-close-btn5" onClick={handleCloseAdjustmentModal} title="Close" disabled={savingAction === 'adjustment'}>
                <X size={20} />
              </button>
            </div>
            <form className="sa-modal-body" onSubmit={handleAdjustmentSubmit}>
              <div className="sa-section">
                <div className="sa-section-label">
                  <Package size={14} />
                  <span>Inventory Details</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Product <span className="sa-required">*</span></label>
                  <div className="filter-dropdown-container" ref={dropdownRef}>
                    <button type="button" className={`filter-dropdown-btn ${(adjustmentForm.product || showAdjProductDD) ? 'active' : ''}`} onClick={() => { setShowAdjProductDD(!showAdjProductDD); setAdjustmentProductQuery(''); setShowAdjTypeDD(false); }}>
                      <span>{adjustmentForm.product ? getProductName(adjustmentForm.product) : 'Select a product'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showAdjProductDD && (
                      <div className="filter-dropdown-menu">
                        <div className="stock-product-search">
                          <Search size={16} aria-hidden="true" />
                          <input
                            type="search"
                            value={adjustmentProductQuery}
                            onChange={(e) => setAdjustmentProductQuery(e.target.value)}
                            placeholder="Search products or SKU"
                            aria-label="Search products"
                            autoFocus
                          />
                        </div>
                        {getMatchingProducts(adjustmentProductQuery).length ? getMatchingProducts(adjustmentProductQuery).map(product => (
                          <button key={product._id} type="button" className={`filter-dropdown-item ${adjustmentForm.product === product._id ? 'active' : ''}`} onClick={() => { handleInputChange('product', product._id, adjustmentForm, setAdjustmentForm); setShowAdjProductDD(false); setAdjustmentProductQuery(''); }}>
                            {adjustmentForm.product === product._id && <span className="checkmark">✓</span>}
                            <span>{product.name}</span>
                          </button>
                        )) : <InlineEmptyState icon={Package} title="No products match this search" />}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="sa-section">
                <div className="sa-section-label">
                  <ArrowUpDown size={14} />
                  <span>Adjustment and Notes</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Adjustment Type <span className="sa-required">*</span></label>
                  <div className="filter-dropdown-container">
                    <button type="button" className={`filter-dropdown-btn ${(adjustmentForm.adjustmentType || showAdjTypeDD) ? 'active' : ''}`} onClick={() => { setShowAdjTypeDD(!showAdjTypeDD); setShowAdjProductDD(false); }}>
                      <span>{adjustmentForm.adjustmentType === 'increase' ? 'Increase Stock' : adjustmentForm.adjustmentType === 'decrease' ? 'Decrease Stock' : 'Select adjustment type'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showAdjTypeDD && (
                      <div className="filter-dropdown-menu">
                        {[{ value: 'increase', label: 'Increase Stock' }, { value: 'decrease', label: 'Decrease Stock' }].map(opt => (
                          <button key={opt.value} type="button" className={`filter-dropdown-item ${adjustmentForm.adjustmentType === opt.value ? 'active' : ''}`} onClick={() => { handleInputChange('adjustmentType', opt.value, adjustmentForm, setAdjustmentForm); setShowAdjTypeDD(false); }}>
                            {adjustmentForm.adjustmentType === opt.value && <span className="checkmark">✓</span>}
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Quantity <span className="sa-required">*</span></label>
                  <input
                    type="number"
                    className="sa-form-input stock-form-input"
                    placeholder={adjustmentForm.product ? (adjustmentForm.adjustmentType === 'increase' ? 'Max: 99,999' : `Max: ${getProductStock(adjustmentForm.product)}`) : 'Select a product first'}
                    value={adjustmentForm.quantity}
                    onChange={e => handleInputChange('quantity', e.target.value, adjustmentForm, setAdjustmentForm, adjustmentForm.adjustmentType === 'increase' ? 99999 : (adjustmentForm.product ? getProductStock(adjustmentForm.product) : 99999))}
                    required
                    min="1"
                    max={adjustmentForm.adjustmentType === 'increase' ? 99999 : (adjustmentForm.product ? getProductStock(adjustmentForm.product) : 99999)}
                    disabled={!adjustmentForm.product || (adjustmentForm.adjustmentType === 'decrease' && adjustmentForm.product && getProductStock(adjustmentForm.product) <= 0)}
                  />
                  {adjustmentForm.product && <span className="stock-qty-hint">Available stock: {getProductStock(adjustmentForm.product)}</span>}
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Reason <span className="sa-required">*</span></label>
                  <textarea className="sa-form-textarea stock-form-textarea" placeholder="Briefly describe the adjustment reason" value={adjustmentForm.reason} onChange={e => handleInputChange('reason', e.target.value, adjustmentForm, setAdjustmentForm)} required rows="4"></textarea>
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" onClick={handleCloseAdjustmentModal} disabled={savingAction === 'adjustment'}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn-submit sm-adjustment-submit" disabled={savingAction === 'adjustment'} aria-busy={savingAction === 'adjustment'}>
                  {savingAction === 'adjustment' ? <InlineLoader label="Saving adjustment…" /> : <><RefreshCw size={16} /> Save adjustment</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock In Modal */}
      {showStockInModal && (
        <div className="um-modal-overlay" onClick={handleCloseStockInModal}>
          <div className="sa-modal sm-action-modal sm-stock-in-modal" onClick={e => e.stopPropagation()}>
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon sm-stock-in-icon">
                  <TrendingUp size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title">Stock in</h2>
                  <p className="sa-modal-subtitle">Record new stock received from supplier</p>
                </div>
              </div>
              <button className="modal-close-btn5" onClick={handleCloseStockInModal} title="Close" disabled={savingAction === 'stockIn'}>
                <X size={20} />
              </button>
            </div>
            <form className="sa-modal-body" onSubmit={handleStockInSubmit}>
              <div className="sa-section">
                <div className="sa-section-label">
                  <Package size={14} />
                  <span>Inventory Details</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Product <span className="sa-required">*</span></label>
                  <div className="filter-dropdown-container">
                    <button type="button" className={`filter-dropdown-btn ${(stockInForm.product || showSIProductDD) ? 'active' : ''}`} onClick={() => { setShowSIProductDD(!showSIProductDD); setStockInProductQuery(''); setShowSISupplierDD(false); }}>
                      <span>{stockInForm.product ? getProductName(stockInForm.product) : 'Select a product'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showSIProductDD && (
                      <div className="filter-dropdown-menu">
                        <div className="stock-product-search">
                          <Search size={16} aria-hidden="true" />
                          <input
                            type="search"
                            value={stockInProductQuery}
                            onChange={(e) => setStockInProductQuery(e.target.value)}
                            placeholder="Search products or SKU"
                            aria-label="Search products"
                            autoFocus
                          />
                        </div>
                        {getMatchingProducts(stockInProductQuery).length ? getMatchingProducts(stockInProductQuery).map(product => (
                          <button key={product._id} type="button" className={`filter-dropdown-item ${stockInForm.product === product._id ? 'active' : ''}`} onClick={() => { handleInputChange('product', product._id, stockInForm, setStockInForm); setShowSIProductDD(false); setStockInProductQuery(''); }}>
                            {stockInForm.product === product._id && <span className="checkmark">✓</span>}
                            <span>{product.name}</span>
                          </button>
                        )) : <InlineEmptyState icon={Package} title="No products match this search" />}
                      </div>
                    )}
                  </div>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Quantity <span className="sa-required">*</span></label>
                  <input type="number" className="sa-form-input stock-form-input" placeholder={stockInForm.product ? 'Max: 99,999' : 'Select a product first'} value={stockInForm.quantity} onChange={e => handleInputChange('quantity', e.target.value, stockInForm, setStockInForm, 99999)} required min="1" max={99999} disabled={!stockInForm.product} />
                  {stockInForm.product && <span className="stock-qty-hint">Available stock: {getProductStock(stockInForm.product)}</span>}
                </div>
              </div>
              <div className="sa-section">
                <div className="sa-section-label">
                  <Truck size={14} />
                  <span>Supplier and Notes</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Supplier</label>
                  <div className="filter-dropdown-container">
                    <button type="button" className={`filter-dropdown-btn ${(stockInForm.supplier || showSISupplierDD) ? 'active' : ''} ${!stockInSupplierOptions.length ? 'disabled' : ''}`} onClick={() => { if (stockInSupplierOptions.length) { setShowSISupplierDD(!showSISupplierDD); setShowSIProductDD(false); } }} disabled={!stockInSupplierOptions.length}>
                      <span>{stockInForm.supplier || (stockInSupplierOptions.length ? 'Select supplier' : stockInForm.product ? 'No supplier for this product category' : 'Select a product first')}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showSISupplierDD && (
                      <div className="filter-dropdown-menu">
                        {stockInSupplierOptions.map(supplier => (
                          <button key={supplier} type="button" className={`filter-dropdown-item ${stockInForm.supplier === supplier ? 'active' : ''}`} onClick={() => { handleInputChange('supplier', supplier, stockInForm, setStockInForm); setShowSISupplierDD(false); }}>
                            {stockInForm.supplier === supplier && <span className="checkmark">✓</span>}
                            <span>{supplier}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Notes</label>
                  <textarea className="sa-form-textarea stock-form-textarea stock-notes-field owner-notes-field" placeholder="Add supplier, receipt, or delivery notes" value={stockInForm.notes} onChange={e => handleInputChange('notes', e.target.value, stockInForm, setStockInForm)} rows="3"></textarea>
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" onClick={handleCloseStockInModal} disabled={savingAction === 'stockIn'}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn-submit sm-stock-in-submit" disabled={savingAction === 'stockIn'} aria-busy={savingAction === 'stockIn'}>
                  {savingAction === 'stockIn' ? <InlineLoader label="Recording stock…" /> : <><Plus size={16} /> Receive stock</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Out Modal */}
      {showStockOutModal && (
        <div className="um-modal-overlay" onClick={handleCloseStockOutModal}>
          <div className="sa-modal sm-action-modal sm-stock-out-modal" onClick={e => e.stopPropagation()}>
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon sm-stock-out-icon">
                  <TrendingDown size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title">Stock out</h2>
                  <p className="sa-modal-subtitle">Record stock released or sold</p>
                </div>
              </div>
              <button className="modal-close-btn5" onClick={handleCloseStockOutModal} title="Close" disabled={savingAction === 'stockOut'}>
                <X size={20} />
              </button>
            </div>
            <form className="sa-modal-body" onSubmit={handleStockOutSubmit}>
              <div className="sa-section">
                <div className="sa-section-label">
                  <Package size={14} />
                  <span>Inventory Details</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Product <span className="sa-required">*</span></label>
                  <div className="filter-dropdown-container">
                    <button type="button" className={`filter-dropdown-btn ${(stockOutForm.product || showSOProductDD) ? 'active' : ''}`} onClick={() => { setShowSOProductDD(!showSOProductDD); setStockOutProductQuery(''); setShowSOReasonDD(false); }}>
                      <span>{stockOutForm.product ? getProductName(stockOutForm.product) : 'Select a product'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showSOProductDD && (
                      <div className="filter-dropdown-menu">
                        <div className="stock-product-search">
                          <Search size={16} aria-hidden="true" />
                          <input
                            type="search"
                            value={stockOutProductQuery}
                            onChange={(e) => setStockOutProductQuery(e.target.value)}
                            placeholder="Search products or SKU"
                            aria-label="Search products"
                            autoFocus
                          />
                        </div>
                        {getMatchingProducts(stockOutProductQuery).length ? getMatchingProducts(stockOutProductQuery).map(product => (
                          <button key={product._id} type="button" className={`filter-dropdown-item ${stockOutForm.product === product._id ? 'active' : ''}`} onClick={() => { handleInputChange('product', product._id, stockOutForm, setStockOutForm); setShowSOProductDD(false); setStockOutProductQuery(''); }}>
                            {stockOutForm.product === product._id && <span className="checkmark">✓</span>}
                            <span>{product.name}</span>
                          </button>
                        )) : <InlineEmptyState icon={Package} title="No products match this search" />}
                      </div>
                    )}
                  </div>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Quantity <span className="sa-required">*</span></label>
                  <input
                    type="number"
                    className="sa-form-input stock-form-input"
                    placeholder={stockOutForm.product ? `Max: ${getProductStock(stockOutForm.product)}` : 'Select a product first'}
                    value={stockOutForm.quantity}
                    onChange={e => handleInputChange('quantity', e.target.value, stockOutForm, setStockOutForm, stockOutForm.product ? getProductStock(stockOutForm.product) : 99999)}
                    required
                    min="1"
                    max={stockOutForm.product ? getProductStock(stockOutForm.product) : 99999}
                    disabled={!stockOutForm.product || (stockOutForm.product && getProductStock(stockOutForm.product) <= 0)}
                  />
                  {stockOutForm.product && <span className="stock-qty-hint">Available stock: {getProductStock(stockOutForm.product)}</span>}
                </div>
              </div>
              <div className="sa-section">
                <div className="sa-section-label">
                  <ClipboardList size={14} />
                  <span>Release Details</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">Reason <span className="sa-required">*</span></label>
                  <div className="filter-dropdown-container">
                    <button type="button" className={`filter-dropdown-btn ${(stockOutForm.reason || showSOReasonDD) ? 'active' : ''}`} onClick={() => { setShowSOReasonDD(!showSOReasonDD); setShowSOProductDD(false); }}>
                      <span>{stockOutForm.reason === 'Other' && stockOutForm.customReason.trim() ? stockOutForm.customReason.trim() : stockOutForm.reason || 'Select reason'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showSOReasonDD && (
                      <div className="filter-dropdown-menu">
                        {STOCK_OUT_REASON_OPTIONS.map(reason => (
                          <button key={reason} type="button" className={`filter-dropdown-item ${stockOutForm.reason === reason ? 'active' : ''}`} onClick={() => { setStockOutForm((prev) => ({ ...prev, reason, customReason: reason === 'Other' ? prev.customReason : '' })); setShowSOReasonDD(false); }}>
                            {stockOutForm.reason === reason && <span className="checkmark">✓</span>}
                            <span>{reason}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {stockOutForm.reason === 'Other' && (
                  <div className="sa-form-group stock-other-reason-group">
                    <label className="sa-form-label">Other Reason <span className="sa-required">*</span></label>
                    <input
                      type="text"
                      className="sa-form-input stock-form-input"
                      placeholder="Enter reason"
                      value={stockOutForm.customReason}
                      onChange={(e) => setStockOutForm((prev) => ({
                        ...prev,
                        customReason: e.target.value.slice(0, STOCK_OUT_OTHER_REASON_MAX_LENGTH)
                      }))}
                      maxLength={STOCK_OUT_OTHER_REASON_MAX_LENGTH}
                      required
                    />
                    <span className="stock-other-reason-hint">
                      {stockOutForm.customReason.length}/{STOCK_OUT_OTHER_REASON_MAX_LENGTH} characters
                    </span>
                  </div>
                )}
                <div className="sa-form-group">
                  <label className="sa-form-label">Notes</label>
                  <textarea className="sa-form-textarea stock-form-textarea stock-notes-field owner-notes-field" placeholder="Add release notes or reference details" value={stockOutForm.notes} onChange={e => handleInputChange('notes', e.target.value, stockOutForm, setStockOutForm)} rows="3"></textarea>
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" onClick={handleCloseStockOutModal} disabled={savingAction === 'stockOut'}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn-submit sm-stock-out-submit" disabled={savingAction === 'stockOut'} aria-busy={savingAction === 'stockOut'}>
                  {savingAction === 'stockOut' ? <InlineLoader label="Releasing stock…" /> : <><Minus size={16} /> Release stock</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockManagement;
