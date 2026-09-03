import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Search, 
  Plus, 
  Minus,
  Eye, 
  Clock, 
  CheckCircle, 
  RotateCcw, 
  DollarSign, 
  X, 
  AlertTriangle,
  Lightbulb,
  Package,
  Calendar,
  Upload,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import '../CSS/CSS.css';
import '../CSS/ReturnRefund.css';
import '../CSS/Supplier.css';
import { productAPI, salesAPI } from '../../../services/api';
import { notify, confirmAction } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';

const MAX_REPLACEMENT_REASON_CHARS = 200;

const getQuantityValue = (value, fallback = 1) => (
  value === 0 || value ? value : fallback
);

const getLineValue = (item) => Number(item?.price || 0) * getQuantityValue(item?.quantity);
const getItemsValue = (items) => (
  Array.isArray(items)
    ? items.reduce((sum, item) => sum + getLineValue(item), 0)
    : 0
);
const formatPeso = (value) => (
  `₱${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
);

const formatReplacementCustomer = (value) => {
  const customerName = String(value || '').trim();
  return customerName || 'N/A';
};

const formatReplacementActor = (sale) => {
  const actorName = String(
    sale?.returnRequestedBy
    || sale?.returnApprovedBy
    || sale?.returnProcessedBy
    || ''
  ).trim();
  return actorName || 'N/A';
};

const clampQuantity = (value, max) => Math.max(0, Math.min(value, max));
const clampIssuedQuantity = (value, max) => Math.max(1, Math.min(value, max));

const ItemReplacement = ({ setHeaderActions }) => {
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [selectedReplacement, setSelectedReplacement] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showNewReplacementModal, setShowNewReplacementModal] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [replacementReason, setReplacementReason] = useState('');
  const [customReplacementReason, setCustomReplacementReason] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [proofMethod, setProofMethod] = useState('System Transaction Record');
  const [returnedItemDisposition, setReturnedItemDisposition] = useState('For Inspection');
  const [selectedItems, setSelectedItems] = useState([]);
  const [transactionItems, setTransactionItems] = useState([]);
  const [itemQuantities, setItemQuantities] = useState({});
  const [activeTab, setActiveTab] = useState(
    location.state?.activeTab || 'all-replacements'
  );
  const [dateFilter, setDateFilter] = useState('last-30');
  const [visibleReplacementCount, setVisibleReplacementCount] = useState(10);
  const [returns, setReturns] = useState([]);
  const [products, setProducts] = useState([]);
  const [issuedReplacementItems, setIssuedReplacementItems] = useState([]);
  const [replacementProductSearch, setReplacementProductSearch] = useState('');
  const [showReplacementProducts, setShowReplacementProducts] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showDateDD, setShowDateDD] = useState(false);
  const [showStatusDD, setShowStatusDD] = useState(false);
  const [showReasonDD, setShowReasonDD] = useState(false);
  const [showTransactionDD, setShowTransactionDD] = useState(false);
  const [transactionSearch, setTransactionSearch] = useState('');
  const headerDropdownRef = useRef(null);
  const statusDropdownRef = useRef(null);
  const reasonDropdownRef = useRef(null);
  const transactionDropdownRef = useRef(null);
  const replacementProductsRef = useRef(null);

  const statusOptions = [
    { value: 'All Status', label: 'All Status' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Rejected', label: 'Rejected' },
    { value: 'Cancelled', label: 'Cancelled' }
  ];

  const normalizeReplacementStatus = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'pending') return 'Pending';
    if (normalized === 'approved') return 'Approved';
    if (normalized === 'rejected') return 'Rejected';
    if (normalized === 'cancelled') return 'Cancelled';
    if (normalized === 'partial return' || normalized === 'partial-return') return 'Partial Replacement';
    if (normalized === 'returned') return 'Completed';
    return status || 'Pending';
  };

  const getDateLabel = () => dateFilterOptions.find(o => o.value === dateFilter)?.label || 'Last 30 Days';
  const getStatusLabel = () => statusOptions.find(o => o.value === statusFilter)?.label || 'All Status';

  useEffect(() => {
    const handleClickOutside = (e) => {
      const clickedHeaderDropdown = headerDropdownRef.current && headerDropdownRef.current.contains(e.target);
      const clickedStatusDropdown = statusDropdownRef.current && statusDropdownRef.current.contains(e.target);
      if (!clickedHeaderDropdown && !clickedStatusDropdown) {
        setShowDateDD(false);
        setShowStatusDD(false);
      }
      if (reasonDropdownRef.current && !reasonDropdownRef.current.contains(e.target)) {
        setShowReasonDD(false);
      }
      if (transactionDropdownRef.current && !transactionDropdownRef.current.contains(e.target)) {
        setShowTransactionDD(false);
      }
      if (replacementProductsRef.current && !replacementProductsRef.current.contains(e.target)) {
        setShowReplacementProducts(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Date filter options
  const dateFilterOptions = [
    { value: 'last-7', label: 'Last 7 Days' },
    { value: 'last-30', label: 'Last 30 Days' },
    { value: 'last-90', label: 'Last 90 Days' },
    { value: 'this-year', label: 'This Year' },
    { value: 'all', label: 'All Time' }
  ];

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setIsLoading(true);
        const [data, productList] = await Promise.all([
          salesAPI.getAll(),
          productAPI.getAll()
        ]);
        if (!mounted) return;
        setReturns(data || []);
        setProducts(productList || []);
      } catch (error) {
        console.error('Failed to load replacement data', error);
        if (mounted) {
          setReturns([]);
          setProducts([]);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  // If navigation provides a desired active tab (e.g., from Transactions),
  // honor it when the component mounts or when state changes.
  useEffect(() => {
    if (location.state?.activeTab) {
      setActiveTab(location.state.activeTab);
    }
  }, [location.state?.activeTab]);

  const getDateRange = (filter) => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    if (filter === 'last-7') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'last-30') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'last-90') {
      const start = new Date(now);
      start.setDate(start.getDate() - 89);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'this-year') {
      const start = new Date(now.getFullYear(), 0, 1);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    return { start: null, end: null };
  };

  const { start: rangeStart, end: rangeEnd } = getDateRange(dateFilter);

  const mappedReplacements = (returns || []).filter((sale) =>
    ['Completed', 'Partial Replacement', 'Pending', 'Approved'].includes(normalizeReplacementStatus(sale.status))
  ).map((sale) => {
    const dateObj = sale.returnedAt ? new Date(sale.returnedAt) : (sale.createdAt ? new Date(sale.createdAt) : null);
    const rawId = sale._id?.toString?.() || String(sale._id || '');
    const year = dateObj ? dateObj.getFullYear() : new Date().getFullYear();
    const shortId = rawId.slice(-4).toUpperCase();
    const replacementCode = `REP-${year}-${shortId || '0000'}`;
    const originalCode = `TXN-${year}-${shortId || '0000'}`;

    // Use replacementItems if available (items selected in modal), otherwise use all items
    const itemsToDisplay = Array.isArray(sale.replacementItems) && sale.replacementItems.length > 0
      ? sale.replacementItems
      : (Array.isArray(sale.items) ? sale.items : []);

    return {
      id: rawId,
      code: replacementCode,
      originalTransaction: originalCode,
      dateObj,
      date: dateObj ? dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '-',
      customer: formatReplacementCustomer(sale.customerName),
      processedBy: formatReplacementActor(sale),
      items: itemsToDisplay,
      issuedItems: Array.isArray(sale.issuedReplacementItems) ? sale.issuedReplacementItems : [],
      itemCount: itemsToDisplay.length,
      status: normalizeReplacementStatus(sale.status),
      reason: sale.returnReason || 'Replacement processed',
      notes: sale.replacementCustomerRemarks || sale.returnReason || '',
      policy: sale.replacementPolicy || {},
      assessmentStatus: sale.assessmentStatus || 'Pending',
      assessmentCondition: sale.assessmentCondition || '',
      assessmentFindings: sale.assessmentFindings || '',
      returnedItemDisposition: sale.returnedItemDisposition || 'For Inspection'
    };
  });

  const stats = {
    pending: mappedReplacements.filter(r => r.status === 'Pending').length,
    approved: mappedReplacements.filter(r => r.status === 'Approved').length,
    completed: mappedReplacements.filter(r => r.status === 'Completed' || r.status === 'Partial Replacement').length
  };

  const filteredReplacements = mappedReplacements.filter(replacementItem => {
    const shouldUseToolbarFilters = activeTab === 'all-replacements';
    const matchesSearch =
      !shouldUseToolbarFilters ||
      replacementItem.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      replacementItem.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      replacementItem.originalTransaction.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      !shouldUseToolbarFilters ||
      statusFilter === 'All Status' ||
      (statusFilter === 'Completed'
        ? ['Completed', 'Partial Replacement'].includes(replacementItem.status)
        : replacementItem.status === statusFilter);

    const matchesTab =
      activeTab === 'all-replacements' ||
      (activeTab === 'pending' && replacementItem.status === 'Pending') ||
      (activeTab === 'approved' && replacementItem.status === 'Approved') ||
      (activeTab === 'completed' && (replacementItem.status === 'Completed' || replacementItem.status === 'Partial Replacement'));

    const matchesDate =
      !replacementItem.dateObj ||
      (!rangeStart && !rangeEnd) ||
      (rangeStart && rangeEnd && replacementItem.dateObj >= rangeStart && replacementItem.dateObj <= rangeEnd);

    return matchesSearch && matchesStatus && matchesTab && matchesDate;
  });
  const visibleReplacements = filteredReplacements.slice(0, visibleReplacementCount);

  useEffect(() => {
    setVisibleReplacementCount(10);
  }, [activeTab, searchQuery, statusFilter, dateFilter]);

  const handleExportReport = () => {
    if (!filteredReplacements.length) {
      notify.info('No item replacement records to export.');
      return;
    }

    const escapeCsvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = filteredReplacements.map((replacementItem) => [
      replacementItem.code || '',
      replacementItem.originalTransaction || '',
      replacementItem.date || '',
      replacementItem.customer || '',
      replacementItem.processedBy || '',
      replacementItem.itemCount || 0,
      replacementItem.status || '',
      replacementItem.reason || '',
      replacementItem.notes || ''
    ]);

    const csvContent = [
      ['Replacement Code', 'Original Transaction', 'Date', 'Customer', 'Processed By', 'Items', 'Status', 'Reason', 'Notes'],
      ...rows
    ]
      .map((row) => row.map(escapeCsvValue).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `item-replacements-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    notify.success(`Exported ${filteredReplacements.length} item replacement record${filteredReplacements.length === 1 ? '' : 's'}.`);
  };

  const openReplacementDetails = (replacementItem) => {
    setSelectedReplacement(replacementItem);
    setIssuedReplacementItems(
      (replacementItem.issuedItems || []).map((item) => ({
        productId: item.product?._id || item.product || item.productId || item._id,
        name: item.productName || item.name || '',
        sku: item.sku || '',
        price: Number(item.price || 0),
        stock: Number(item.stock || 0),
        quantity: getQuantityValue(item.quantity)
      }))
    );
    setReturnedItemDisposition(replacementItem.returnedItemDisposition || 'For Inspection');
    setReplacementProductSearch('');
    setShowDetailsModal(true);
  };

  const closeDetailsModal = () => {
    setShowDetailsModal(false);
    setSelectedReplacement(null);
    setIssuedReplacementItems([]);
    setReplacementProductSearch('');
    setShowReplacementProducts(false);
    setReturnedItemDisposition('For Inspection');
  };

  const openNewReplacementModal = () => {
    setShowNewReplacementModal(true);
    setTransactionId('');
    setReplacementReason('');
    setCustomReplacementReason('');
    setAdditionalNotes('');
    setProofMethod('System Transaction Record');
    setTransactionSearch('');
    setShowTransactionDD(false);
    setShowReasonDD(false);
    setSelectedItems([]);
    setTransactionItems([]);
    setItemQuantities({});
  };

  const refreshReplacements = async (updatedId = null) => {
    const refreshed = await salesAPI.getAll();
    setReturns(refreshed || []);
    if (updatedId) {
      const updated = (refreshed || []).find((sale) => sale._id === updatedId);
      if (updated) {
        const dateObj = updated.returnedAt ? new Date(updated.returnedAt) : (updated.createdAt ? new Date(updated.createdAt) : null);
        setSelectedReplacement({
          id: updated._id,
          code: selectedReplacement?.code || `REP-${dateObj ? dateObj.getFullYear() : new Date().getFullYear()}-${String(updated._id || '').slice(-4).toUpperCase() || '0000'}`,
          originalTransaction: selectedReplacement?.originalTransaction || '',
          dateObj,
          date: dateObj ? dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '-',
          customer: formatReplacementCustomer(updated.customerName),
          processedBy: formatReplacementActor(updated),
          items: Array.isArray(updated.replacementItems) ? updated.replacementItems : [],
          issuedItems: Array.isArray(updated.issuedReplacementItems) ? updated.issuedReplacementItems : [],
          itemCount: Array.isArray(updated.replacementItems) ? updated.replacementItems.length : 0,
          status: normalizeReplacementStatus(updated.status),
          reason: updated.returnReason || 'Replacement processed',
          notes: updated.replacementCustomerRemarks || updated.returnReason || '',
          policy: updated.replacementPolicy || {},
          assessmentStatus: updated.assessmentStatus || 'Pending',
          assessmentCondition: updated.assessmentCondition || '',
          assessmentFindings: updated.assessmentFindings || '',
          returnedItemDisposition: updated.returnedItemDisposition || 'For Inspection'
        });
      }
    }
  };

  const reasonOptions = [
    { value: 'Defective Item', label: 'Defective Item' },
    { value: 'Damaged Item', label: 'Damaged Item' },
    { value: 'Broken Item', label: 'Broken Item' },
    { value: 'Incorrect Item Issued', label: 'Incorrect Item Issued' },
    { value: 'Incorrect Variant / Specification', label: 'Incorrect Variant / Specification' },
    { value: 'Incorrect Quantity', label: 'Incorrect Quantity' },
    { value: 'Visible Damage Upon Delivery', label: 'Visible Damage Upon Delivery' },
    { value: 'Concealed / Later-Discovered Damage', label: 'Concealed / Later-Discovered Damage' },
    { value: 'Other', label: 'Other Authorized Reason' }
  ];

  const getReasonLabel = () => reasonOptions.find(o => o.value === replacementReason)?.label || 'Select reason...';

  // Get replaceable transactions (Completed sales that are NOT already replaced/pending replacement)
  const replaceableTransactions = (returns || []).filter(
    (s) => s.status === 'Completed'
  );

  const filteredTransactions = replaceableTransactions.filter((s) => {
    if (!transactionSearch) return true;
    const q = transactionSearch.toLowerCase();
    const rawId = s._id?.toString?.() || '';
    const shortId = rawId.slice(-4).toUpperCase();
    const txnCode = `TXN-${new Date(s.createdAt).getFullYear()}-${shortId}`;
    return (
      rawId.toLowerCase().includes(q) ||
      txnCode.toLowerCase().includes(q) ||
      (s.customerName || '').toLowerCase().includes(q)
    );
  });

  const getSelectedTransactionLabel = () => {
    if (!transactionId) return 'Select transaction...';
    const sale = (returns || []).find((s) => s._id === transactionId);
    if (!sale) return transactionId;
    const rawId = sale._id?.toString?.() || '';
    const shortId = rawId.slice(-4).toUpperCase();
    const txnCode = `TXN-${new Date(sale.createdAt).getFullYear()}-${shortId}`;
    return `${txnCode} — ${formatReplacementCustomer(sale.customerName)} (₱${Number(sale.total || 0).toLocaleString()})`;
  };

  // When transaction is selected, populate items
  const handleTransactionSelect = (selectedTxnId) => {
    setTransactionId(selectedTxnId);
    const sale = (returns || []).find((s) => s._id === selectedTxnId);
    if (sale && Array.isArray(sale.items)) {
      setTransactionItems(sale.items);
      setSelectedItems(sale.items.map((_, idx) => idx)); // Select all items by default
      // Initialize quantities with original item quantities
      const quantities = {};
      sale.items.forEach((item, idx) => {
        quantities[idx] = getQuantityValue(item.quantity);
      });
      setItemQuantities(quantities);
    } else {
      setTransactionItems([]);
      setSelectedItems([]);
      setItemQuantities({});
    }
    setShowTransactionDD(false);
    setTransactionSearch('');
  };

  // Toggle item selection
  const handleItemToggle = (itemIndex) => {
    setSelectedItems(prev =>
      prev.includes(itemIndex)
        ? prev.filter(idx => idx !== itemIndex)
        : [...prev, itemIndex]
    );
  };

  // Check/uncheck all items
  const handleSelectAllItems = () => {
    if (selectedItems.length === transactionItems.length) {
      setSelectedItems([]);
    } else {
      setSelectedItems(transactionItems.map((_, idx) => idx));
    }
  };

  // Update quantity for an item
  const handleQuantityChange = (itemIndex, newQuantity) => {
    if (newQuantity === '') {
      setItemQuantities(prev => ({
        ...prev,
        [itemIndex]: ''
      }));
      return;
    }

    const maxQuantity = getQuantityValue(transactionItems[itemIndex]?.quantity);
    const parsedQuantity = parseInt(newQuantity, 10);
    const quantity = clampQuantity(Number.isFinite(parsedQuantity) ? parsedQuantity : 0, maxQuantity);
    setItemQuantities(prev => ({
      ...prev,
      [itemIndex]: quantity
    }));
  };

  const handleQuantityBlur = (itemIndex) => {
    if (itemQuantities[itemIndex] === '') {
      setItemQuantities(prev => ({
        ...prev,
        [itemIndex]: 0
      }));
    }
  };

  const adjustQuantity = (itemIndex, delta) => {
    const maxQuantity = getQuantityValue(transactionItems[itemIndex]?.quantity);
    const currentQuantity = itemQuantities[itemIndex] === ''
      ? 0
      : getQuantityValue(itemQuantities[itemIndex], getQuantityValue(transactionItems[itemIndex]?.quantity));

    setItemQuantities(prev => ({
      ...prev,
      [itemIndex]: clampQuantity(currentQuantity + delta, maxQuantity)
    }));
  };

  const filteredReplacementProducts = products
    .filter((product) => !product.archived)
    .filter((product) => {
      const query = replacementProductSearch.trim().toLowerCase();
      if (!query) return true;
      return (
        (product.name || '').toLowerCase().includes(query) ||
        (product.sku || '').toLowerCase().includes(query) ||
        (product.category || '').toLowerCase().includes(query)
      );
    })
    .slice(0, 8);

  const addIssuedReplacementProduct = (product) => {
    if (!product || (product.stock || 0) <= 0) {
      notify.warning('This product has no available stock.');
      return;
    }

    setIssuedReplacementItems((prev) => {
      const productId = product._id;
      const existing = prev.find((item) => item.productId === productId);
      if (existing) {
        return prev.map((item) => (
          item.productId === productId
            ? { ...item, quantity: clampQuantity(item.quantity + 1, product.stock || 1) }
            : item
        ));
      }

      return [
        ...prev,
        {
          productId,
          name: product.name || 'Unknown Product',
          sku: product.sku || '',
          price: Number(product.price || 0),
          stock: Number(product.stock || 0),
          quantity: 1
        }
      ];
    });
    setReplacementProductSearch('');
    setShowReplacementProducts(false);
  };

  const updateIssuedReplacementQuantity = (productId, quantity) => {
    setIssuedReplacementItems((prev) => prev.map((item) => (
      item.productId === productId
        ? { ...item, quantity: clampIssuedQuantity(quantity, item.stock || 1) }
        : item
    )));
  };

  const removeIssuedReplacementProduct = (productId) => {
    setIssuedReplacementItems((prev) => prev.filter((item) => item.productId !== productId));
  };

  const selectedReplacementValue = getItemsValue(selectedReplacement?.items || []);
  const issuedReplacementValue = getItemsValue(issuedReplacementItems);
  const replacementValueDifference = issuedReplacementValue - selectedReplacementValue;
  const isIssuedReplacementValueEnough = issuedReplacementValue >= selectedReplacementValue;
  const isApprovedReplacement = selectedReplacement?.status === 'Approved';
  const isCompletedReplacement = selectedReplacement?.status === 'Completed' || selectedReplacement?.status === 'Partial Replacement';

  const closeNewReplacementModal = () => {
    setShowNewReplacementModal(false);
  };

  const handleSubmitReplacement = async () => {
    if (!transactionId || !replacementReason || !proofMethod) {
      notify.warning('Please fill in all required fields');
      return;
    }

    if (replacementReason === 'Other' && !customReplacementReason.trim()) {
      notify.warning('Please enter the replacement reason.');
      return;
    }

    if (transactionItems.length > 0 && selectedItems.length === 0) {
      notify.warning('Please select at least one item to replace');
      return;
    }

    const sale = (returns || []).find((s) => s._id === transactionId.trim());
    if (!sale) {
      notify.error('Transaction not found. Use the exact Transaction ID.');
      return;
    }

    const itemsSummary = selectedItems.length > 0
      ? selectedItems.map(idx => transactionItems[idx]?.productName || 'Item').join(', ')
      : 'all items';

    const confirmed = await confirmAction(
      'Submit Replacement Request?',
      `This will create a replacement request for ${formatReplacementCustomer(sale.customerName)} (₱${Number(sale.total || 0).toLocaleString()}). Items: ${itemsSummary}. The replacement will be marked as Pending.`,
      'Yes, Submit',
      'warning'
    );
    if (!confirmed) return;

    const reasonText = replacementReason === 'Other'
      ? customReplacementReason.trim()
      : replacementReason;

    if (reasonText.length > MAX_REPLACEMENT_REASON_CHARS) {
      notify.warning(`Replacement reason must be ${MAX_REPLACEMENT_REASON_CHARS} characters or less`);
      return;
    }

    try {
      // Create a Pending replacement request with selected items and quantities
      const replacementItemsWithQty = selectedItems.length > 0 
        ? selectedItems.map(idx => ({
          ...transactionItems[idx],
          originalLineIndex: idx,
            quantity: itemQuantities[idx] === ''
              ? 0
              : getQuantityValue(itemQuantities[idx], getQuantityValue(transactionItems[idx].quantity))
          }))
        : transactionItems;
      
      const replacementData = {
        reason: reasonText,
        customerRemarks: additionalNotes,
        proofOfPurchaseVerified: true,
        verificationMethod: proofMethod,
        replacementItems: replacementItemsWithQty
      };
      await salesAPI.requestReturn(sale._id, replacementData);
      await refreshReplacements();
      notify.success('Replacement request submitted and marked as Pending.');
      closeNewReplacementModal();
      setActiveTab('pending');
    } catch (error) {
      console.error('Failed to process replacement', error);
      notify.error(error.response?.data?.message || 'Failed to process replacement.');
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case 'Completed':
      case 'Partial Replacement':
        return 'status-completed';
      case 'Pending':
        return 'status-pending';
      case 'Approved':
        return 'status-approved';
      default:
        return '';
    }
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <div className="sales-header-actions" ref={headerDropdownRef}>
        <div className="filter-dropdown-container">
          <button
            className={`filter-dropdown-btn sales-header-filter ${dateFilter !== 'last-30' || showDateDD ? 'active' : ''}`}
            onClick={() => { setShowDateDD(!showDateDD); setShowStatusDD(false); }}
            type="button"
          >
            <Calendar size={16} />
            <span>{getDateLabel()}</span>
            <ChevronDown size={16} className="chevron-icon" />
          </button>
          {showDateDD && (
            <div className="filter-dropdown-menu">
              {dateFilterOptions.map(opt => (
                <button
                  key={opt.value}
                  className={`filter-dropdown-item ${dateFilter === opt.value ? 'active' : ''}`}
                  onClick={() => { setDateFilter(opt.value); setShowDateDD(false); }}
                  type="button"
                >
                  <span>{opt.label}</span>
                  {dateFilter === opt.value && <span className="checkmark">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="export-report-btn sales-header-action" type="button" onClick={handleExportReport}>
          <Upload size={18} />
          <span>Export Report</span>
        </button>
        {activeTab === 'all-replacements' && (
          <button className="new-return-btn sales-header-action" onClick={openNewReplacementModal} type="button">
            <Plus size={18} />
            New Replacement
          </button>
        )}
      </div>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, activeTab, dateFilter, showDateDD, filteredReplacements.length, searchQuery, statusFilter, returns.length]);

  return (
    <div className="return-refund-container">
      <div className="return-refund-content">
        {/* Summary Stats Cards */}
        <div className="summary-stats-grid">
          <div className="dashboard-card secondary">
            <div className="stat-content-wrapper">
              <div className="stat-content">
                <div className="stat-label">Pending Replacements</div>
                <div className="stat-value">{stats.pending}</div>
                <div className="stat-description">Awaiting approval</div>
              </div>
              <div className="stat-icon icon-secondary">
                <Clock size={24} />
              </div>
            </div>
          </div>

          <div className="dashboard-card tertiary">
            <div className="stat-content-wrapper">
              <div className="stat-content">
                <div className="stat-label">Approved</div>
                <div className="stat-value">{stats.approved}</div>
                <div className="stat-description">Ready to process</div>
              </div>
              <div className="stat-icon icon-tertiary">
                <CheckCircle size={24} />
              </div>
            </div>
          </div>

          <div className="dashboard-card quaternary">
            <div className="stat-content-wrapper">
              <div className="stat-content">
                <div className="stat-label">Completed</div>
                <div className="stat-value">{stats.completed}</div>
                <div className="stat-description">This month</div>
              </div>
              <div className="stat-icon icon-quaternary">
                <RotateCcw size={24} />
              </div>
            </div>
          </div>
        </div>

        {/* Tab Content */}
        <div className="tab-content">
          <div className="return-panel-header">
            <div className="return-panel-title-wrap">
              <RotateCcw size={20} />
              <h2 className="return-panel-title">Item Replacements</h2>
              <span className="return-panel-count">{filteredReplacements.length}</span>
            </div>

            {activeTab === 'all-replacements' && (
              <div className="return-panel-actions">
                <div className="return-search-box">
                  <Search size={20} className="return-search-icon" />
                  <input
                    type="text"
                    placeholder="Search replacements..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
                    className="return-search-input"
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                </div>

                <div className="filter-dropdown-container" ref={statusDropdownRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${statusFilter !== 'All Status' || showStatusDD ? 'active' : ''}`}
                    onClick={() => { setShowStatusDD(!showStatusDD); setShowDateDD(false); }}
                  >
                    <span>{getStatusLabel()}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showStatusDD && (
                    <div className="filter-dropdown-menu">
                      {statusOptions.map(opt => (
                        <button
                          type="button"
                          key={opt.value}
                          className={`filter-dropdown-item ${statusFilter === opt.value ? 'active' : ''}`}
                          onClick={() => { setStatusFilter(opt.value); setShowStatusDD(false); }}
                        >
                          <span>{opt.label}</span>
                          {statusFilter === opt.value && <span className="checkmark">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Search and Actions */}
          <div className="return-toolbar">
            <div className="return-toolbar-tabs">
              <button
                type="button"
                className={`toolbar-tab-btn ${activeTab === 'all-replacements' ? 'active' : ''}`}
                onClick={() => setActiveTab('all-replacements')}
              >
                <RotateCcw size={16} />
                All Replacements
              </button>
              <button
                type="button"
                className={`toolbar-tab-btn ${activeTab === 'pending' ? 'active' : ''}`}
                onClick={() => setActiveTab('pending')}
              >
                <Clock size={16} />
                Pending
              </button>
              <button
                type="button"
                className={`toolbar-tab-btn ${activeTab === 'approved' ? 'active' : ''}`}
                onClick={() => setActiveTab('approved')}
              >
                <CheckCircle size={16} />
                Approved
              </button>
              <button
                type="button"
                className={`toolbar-tab-btn ${activeTab === 'completed' ? 'active' : ''}`}
                onClick={() => setActiveTab('completed')}
              >
                <Package size={16} />
                Completed
              </button>
            </div>
          </div>

          {/* Replacement table */}
          <div className="returns-table-v2-wrapper-v2">
            <table className="returns-table-v2">
              <thead>
                <tr>
                  <th>REPLACEMENT ID</th>
                  <th>ORIGINAL TRANSACTION</th>
                  <th>DATE</th>
                  <th>CUSTOMER</th>
                  <th>ITEMS</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan="7" className="empty-state">Loading replacements...</td>
                  </tr>
                ) : filteredReplacements.length > 0 ? (
                  visibleReplacements.map((replacementItem) => (
                    <tr key={replacementItem.id}>
                      <td>
                        <span className="return-id-v2">{replacementItem.code}</span>
                      </td>
                      <td>{replacementItem.originalTransaction}</td>
                      <td>{replacementItem.date}</td>
                      <td>{replacementItem.customer}</td>
                      <td>
                        <span className="items-count">{replacementItem.itemCount} items</span>
                      </td>
                      <td>
                        <span className={`status-badge-return-v2 ${getStatusClass(replacementItem.status)}`}>
                          {replacementItem.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="action-icon-return-btn action-icon-return-view"
                          onClick={() => openReplacementDetails(replacementItem)}
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="empty-state">No replacements found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {!isLoading && filteredReplacements.length > 0 && (
            <div className="st-pagination">
              <span className="st-pagination-info">
                Showing {visibleReplacements.length} of {filteredReplacements.length} replacements
              </span>
              {visibleReplacements.length < filteredReplacements.length && (
                <div className="st-pagination-controls">
                  <button type="button" className="st-page-btn" onClick={() => setVisibleReplacementCount((count) => count + 10)}>
                    See More
                  </button>
                  <button type="button" className="st-page-btn" onClick={() => setVisibleReplacementCount(filteredReplacements.length)}>
                    Show All
                  </button>
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Replacement Details Modal */}
      {showDetailsModal && selectedReplacement && (
        <div className="rr-modal-overlay" onClick={closeDetailsModal}>
          <div className="rr-modal rd-details-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Replacement Details</h2>
                <p className="um-modal-subtitle">{selectedReplacement.code} — {selectedReplacement.date}</p>
              </div>
              <button className="um-modal-close" onClick={closeDetailsModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            <div className="um-modal-body">
              {/* Status Banner */}
              <div className={`rd-status-banner rd-status-${selectedReplacement.status === 'Completed' || selectedReplacement.status === 'Partial Replacement' ? 'completed' : selectedReplacement.status === 'Approved' ? 'approved' : 'pending'}`}>
                <div className="rd-status-icon">
                  {(selectedReplacement.status === 'Completed' || selectedReplacement.status === 'Partial Replacement' || selectedReplacement.status === 'Approved') ? <CheckCircle size={20} /> : <Clock size={20} />}
                </div>
                <div className="rd-status-info">
                  <span className="rd-status-label">{selectedReplacement.status}</span>
                  <span className="rd-status-sub">
                    {selectedReplacement.status === 'Pending' && 'Waiting for approval'}
                    {selectedReplacement.status === 'Approved' && 'Ready to complete replacement'}
                    {(selectedReplacement.status === 'Completed' || selectedReplacement.status === 'Partial Replacement') && 'Replacement has been processed'}
                  </span>
                </div>
              </div>

              {/* Info Cards */}
              <div className="rd-info-grid">
                <div className="rd-info-card">
                  <div className="rd-info-icon"><RotateCcw size={16} /></div>
                  <div className="rd-info-content">
                    <span className="rd-info-label">Replacement ID</span>
                    <span className="rd-info-value rd-highlight">{selectedReplacement.code}</span>
                  </div>
                </div>
                <div className="rd-info-card">
                  <div className="rd-info-icon"><Package size={16} /></div>
                  <div className="rd-info-content">
                    <span className="rd-info-label">Original Transaction</span>
                    <span className="rd-info-value">{selectedReplacement.originalTransaction}</span>
                  </div>
                </div>
                <div className="rd-info-card">
                  <div className="rd-info-icon"><Eye size={16} /></div>
                  <div className="rd-info-content">
                    <span className="rd-info-label">Customer</span>
                    <span className="rd-info-value">{selectedReplacement.customer}</span>
                  </div>
                </div>
                <div className="rd-info-card">
                  <div className="rd-info-icon"><Calendar size={16} /></div>
                  <div className="rd-info-content">
                    <span className="rd-info-label">Processed By</span>
                    <span className="rd-info-value">{selectedReplacement.processedBy}</span>
                  </div>
                </div>
              </div>

              <div className="rd-section">
                <h3 className="rd-section-title">
                  <Calendar size={16} />
                  Replacement Eligibility
                </h3>
                <div className="rd-items-list">
                  {[
                    ['Replacement Window', `${selectedReplacement.policy?.replacementWindowDays || 7} calendar days`],
                    ['Days Elapsed', selectedReplacement.policy?.daysElapsed ?? 'N/A'],
                    ['Eligibility', selectedReplacement.policy?.eligibilityStatus || (selectedReplacement.policy?.withinReplacementPeriod ? 'Within 7-Day Replacement Period' : 'Outside 7-Day Replacement Period')],
                    ['Proof of Purchase', selectedReplacement.policy?.proofOfPurchaseVerified ? 'Verified' : 'Proof of Purchase Not Verified'],
                    ['Verification Method', selectedReplacement.policy?.verificationMethod || 'N/A'],
                    ['Assessment', selectedReplacement.assessmentStatus || 'Pending'],
                    ['Tile Same-Day Rule', selectedReplacement.policy?.tileSameDayRuleApplicable ? 'Applicable' : 'Not Applicable'],
                    ['Late Tile Damage Report', selectedReplacement.policy?.lateTileDamageReport ? 'Yes - Approval Required' : 'No'],
                    ['Disposition', selectedReplacement.returnedItemDisposition || 'For Inspection']
                  ].map(([label, value]) => (
                    <div key={label} className="rd-item-row">
                      <div className="rd-item-details">
                        <span className="rd-item-name">{label}</span>
                      </div>
                      <div style={{ textAlign: 'right', fontWeight: 600, color: '#1f2937' }}>{value}</div>
                    </div>
                  ))}
                </div>
                {selectedReplacement.policy?.replacementRuleApplied && (
                  <div className="rd-reason-box" style={{ marginTop: '12px' }}>{selectedReplacement.policy.replacementRuleApplied}</div>
                )}
                {selectedReplacement.assessmentFindings && (
                  <div className="rd-reason-box" style={{ marginTop: '12px' }}>{selectedReplacement.assessmentFindings}</div>
                )}
              </div>

              {/* Replacement Reason */}
              <div className="rd-section">
                <h3 className="rd-section-title">
                  <AlertTriangle size={16} />
                  Replacement Reason
                </h3>
                <div className="rd-reason-box">{selectedReplacement.reason}</div>
              </div>

              {/* Replacement Items */}
              <div className="rd-section">
                <h3 className="rd-section-title">
                  <Package size={16} />
                  Replacement Items
                  <span className="rd-items-badge">{selectedReplacement.items.length}</span>
                </h3>
                <div className="rd-items-list">
                  {selectedReplacement.items.map((item, index) => (
                    <div key={index} className="rd-item-row">
                      <div className="rd-item-details">
                        <div>
                          <span className="rd-item-name">{item.productName || item.name || 'Unknown Product'}</span>
                          {item.sku && <span style={{ fontSize: '11px', color: '#9ca3af', marginLeft: '8px' }}>SKU: {item.sku}</span>}
                        </div>
                        <span className="rd-item-qty" style={{ marginTop: '4px', display: 'block' }}>
                          Quantity: <strong>{getQuantityValue(item.quantity)}</strong>
                        </span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>
                          ₱{Number(item.price || 0).toLocaleString()}
                        </div>
                        <span className="rd-item-price" style={{ fontWeight: 600 }}>
                          {formatPeso(getLineValue(item))}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {selectedReplacement.items.length > 0 && (
                  <div style={{
                    marginTop: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid #e5e7eb',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <span style={{ fontWeight: 500, color: '#374151' }}>Total Replacement Value:</span>
                    <span style={{
                      fontSize: '18px',
                      fontWeight: 700,
                      color: '#2563eb'
                    }}>
                      {formatPeso(selectedReplacementValue)}
                    </span>
                  </div>
                )}
              </div>

              {(isApprovedReplacement || isCompletedReplacement) && (
                <div className="rd-section">
                  <h3 className="rd-section-title">
                    <Package size={16} />
                    Products to Give Customer
                    <span className="rd-items-badge">{issuedReplacementItems.length}</span>
                  </h3>
                  <div style={{ display: 'grid', gap: '10px' }} ref={replacementProductsRef}>
                    {isApprovedReplacement && (
                      <input
                        type="text"
                        className="po-product-search"
                        placeholder="Search replacement product by name, SKU, or category..."
                        value={replacementProductSearch}
                        onFocus={() => setShowReplacementProducts(true)}
                        onClick={() => setShowReplacementProducts(true)}
                        onChange={(e) => {
                          setReplacementProductSearch(sanitizeSearchInput(e.target.value));
                          setShowReplacementProducts(true);
                        }}
                        maxLength={SEARCH_MAX_LENGTH}
                        style={{ width: '100%' }}
                      />
                    )}
                    {isApprovedReplacement && showReplacementProducts && (
                      <div style={{
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        backgroundColor: '#ffffff'
                      }}>
                        {filteredReplacementProducts.length === 0 ? (
                          <div style={{ padding: '12px', color: '#6b7280', fontSize: '13px' }}>
                            No matching products found
                          </div>
                        ) : (
                          filteredReplacementProducts.map((product) => (
                            <button
                              key={product._id}
                              type="button"
                              onClick={() => addIssuedReplacementProduct(product)}
                              disabled={(product.stock || 0) <= 0}
                              style={{
                                width: '100%',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '12px',
                                padding: '10px 12px',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: '#ffffff',
                                color: '#111827',
                                cursor: (product.stock || 0) > 0 ? 'pointer' : 'not-allowed',
                                opacity: (product.stock || 0) > 0 ? 1 : 0.55,
                                textAlign: 'left'
                              }}
                            >
                              <span>
                                <span style={{ display: 'block', fontWeight: 600 }}>{product.name}</span>
                                <span style={{ display: 'block', fontSize: '12px', color: '#6b7280' }}>
                                  SKU: {product.sku || '-'} | ₱{Number(product.price || 0).toLocaleString()} | Stock: {product.stock || 0}
                                </span>
                              </span>
                              <Plus size={16} />
                            </button>
                          ))
                        )}
                      </div>
                    )}
                    {issuedReplacementItems.length === 0 ? (
                      <div style={{
                        border: '1px dashed #cbd5e1',
                        borderRadius: '8px',
                        padding: '14px',
                        color: '#64748b',
                        fontSize: '13px',
                        backgroundColor: '#f8fafc'
                      }}>
                        {isApprovedReplacement
                          ? 'Choose the product or products the customer will receive before completing this replacement.'
                          : 'No products to give customer were recorded for this completed replacement.'}
                      </div>
                    ) : (
                      <div className="rd-items-list">
                        {issuedReplacementItems.map((item) => (
                          <div key={item.productId} className="rd-item-row">
                            <div className="rd-item-details">
                              <div>
                                <span className="rd-item-name">{item.name}</span>
                                {item.sku && <span style={{ fontSize: '11px', color: '#9ca3af', marginLeft: '8px' }}>SKU: {item.sku}</span>}
                              </div>
                              <span className="rd-item-qty" style={{ marginTop: '4px', display: 'block' }}>
                                {isApprovedReplacement ? (
                                  <>Stock available: <strong>{item.stock}</strong></>
                                ) : (
                                  <>Quantity given: <strong>{getQuantityValue(item.quantity)}</strong></>
                                )}
                              </span>
                            </div>
                            {isApprovedReplacement ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <button
                                type="button"
                                onClick={() => updateIssuedReplacementQuantity(item.productId, item.quantity - 1)}
                                disabled={item.quantity <= 1}
                                aria-label="Decrease replacement quantity"
                                style={{
                                  width: '24px',
                                  height: '24px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  border: '1px solid #d1d5db',
                                  borderRadius: '5px',
                                  backgroundColor: item.quantity <= 1 ? '#f3f4f6' : '#ffffff',
                                  color: item.quantity <= 1 ? '#9ca3af' : '#111827',
                                  cursor: item.quantity <= 1 ? 'not-allowed' : 'pointer',
                                  padding: 0
                                }}
                              >
                                <Minus size={12} />
                              </button>
                              <input
                                type="number"
                                min="1"
                                max={item.stock}
                                value={item.quantity}
                                onChange={(e) => updateIssuedReplacementQuantity(item.productId, parseInt(e.target.value, 10) || 1)}
                                style={{
                                  width: '42px',
                                  height: '24px',
                                  padding: '2px 4px',
                                  border: '1px solid #d1d5db',
                                  borderRadius: '5px',
                                  textAlign: 'center',
                                  fontSize: '12px',
                                  fontWeight: 400,
                                  lineHeight: 1,
                                  outline: 'none',
                                  boxShadow: 'none',
                                  backgroundColor: '#ffffff',
                                  color: '#111827'
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => updateIssuedReplacementQuantity(item.productId, item.quantity + 1)}
                                disabled={item.quantity >= item.stock}
                                aria-label="Increase replacement quantity"
                                style={{
                                  width: '24px',
                                  height: '24px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  border: '1px solid #d1d5db',
                                  borderRadius: '5px',
                                  backgroundColor: item.quantity >= item.stock ? '#f3f4f6' : '#ffffff',
                                  color: item.quantity >= item.stock ? '#9ca3af' : '#111827',
                                  cursor: item.quantity >= item.stock ? 'not-allowed' : 'pointer',
                                  padding: 0
                                }}
                              >
                                <Plus size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeIssuedReplacementProduct(item.productId)}
                                aria-label="Remove replacement product"
                                style={{
                                  width: '24px',
                                  height: '24px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  border: '1px solid #fecaca',
                                  borderRadius: '5px',
                                  backgroundColor: '#fff1f2',
                                  color: '#b91c1c',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              >
                                <X size={12} />
                              </button>
                              </div>
                            ) : (
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>
                                  {formatPeso(item.price || 0)}
                                </div>
                                <span className="rd-item-price" style={{ fontWeight: 600 }}>
                                  {formatPeso(getLineValue(item))}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{
                      border: `1px solid ${isIssuedReplacementValueEnough ? '#bbf7d0' : '#fecaca'}`,
                      borderRadius: '8px',
                      padding: '12px',
                      backgroundColor: isIssuedReplacementValueEnough ? '#f0fdf4' : '#fff1f2',
                      display: 'grid',
                      gap: '6px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: '#374151' }}>Products to Give Value:</span>
                        <span style={{ fontSize: '14px', fontWeight: 700, color: isIssuedReplacementValueEnough ? '#15803d' : '#b91c1c' }}>
                          {formatPeso(issuedReplacementValue)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                        <span style={{ fontSize: '13px', color: '#6b7280' }}>
                          {isIssuedReplacementValueEnough ? 'Above Total Replacement Value:' : 'Still Needed:'}
                        </span>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: isIssuedReplacementValueEnough ? '#15803d' : '#b91c1c' }}>
                          {formatPeso(Math.abs(replacementValueDifference))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {isApprovedReplacement && (
                <div className="um-form-group">
                  <label className="um-form-label">Item Disposition</label>
                  <select
                    className="um-form-input"
                    value={returnedItemDisposition}
                    onChange={(e) => setReturnedItemDisposition(e.target.value)}
                  >
                    <option value="For Inspection">For Inspection</option>
                    <option value="Defective">Defective</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Non-Sellable">Non-Sellable</option>
                    <option value="For Supplier Return">For Supplier Review</option>
                    <option value="Sellable / Returned to Stock">Sellable / Restock</option>
                  </select>
                </div>
              )}

              {/* Notes */}
              {selectedReplacement.notes && (
                <div className="rd-section">
                  <h3 className="rd-section-title">
                    <Lightbulb size={16} />
                    Notes
                  </h3>
                  <div className="rd-reason-box">{selectedReplacement.notes}</div>
                </div>
              )}
            </div>

            <div className="um-modal-footer">
              <button type="button" className="um-btn-secondary" onClick={closeDetailsModal}>Close</button>
              {selectedReplacement.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    className="um-btn-secondary"
                    onClick={async () => {
                      const assessmentCondition = window.prompt('Enter assessment condition (e.g. Defective, Damaged, Broken, Incorrect Item):', selectedReplacement.assessmentCondition || '');
                      if (!assessmentCondition) return;
                      const assessmentFindings = window.prompt('Enter assessment findings/remarks:', selectedReplacement.assessmentFindings || '');
                      if (!assessmentFindings) return;
                      try {
                        await salesAPI.assessReturn(selectedReplacement.id, { assessmentCondition, assessmentFindings });
                        await refreshReplacements(selectedReplacement.id);
                        notify.success('Assessment recorded successfully.');
                      } catch (error) {
                        notify.error(error.response?.data?.message || 'Failed to record assessment.');
                      }
                    }}
                  >
                    Record Assessment
                  </button>
                  <button
                    type="button"
                    className="um-btn-secondary"
                    onClick={async () => {
                      const rejectionReason = window.prompt('Enter rejection reason:');
                      if (!rejectionReason) return;
                      try {
                        await salesAPI.rejectReturn(selectedReplacement.id, { rejectionReason });
                        await refreshReplacements(selectedReplacement.id);
                        notify.success('Replacement rejected.');
                        closeDetailsModal();
                      } catch (error) {
                        notify.error(error.response?.data?.message || 'Failed to reject replacement.');
                      }
                    }}
                  >
                    Reject Replacement
                  </button>
                  <button
                    type="button"
                    className="um-btn-primary"
                    onClick={async () => {
                      const overrideReason = selectedReplacement.policy?.withinReplacementPeriod === false
                        ? window.prompt('This request is outside the 7-day period. Enter override reason:')
                        : '';
                      const confirmed = await confirmAction(
                        'Approve this replacement?',
                        `Proof of Purchase: ${selectedReplacement.policy?.proofOfPurchaseVerified ? 'Verified' : 'Not Verified'}\nAssessment: ${selectedReplacement.assessmentStatus}\nReplacement Window: ${selectedReplacement.policy?.eligibilityStatus || 'Pending verification'}`,
                        'Yes, Approve',
                        'question'
                      );
                      if (!confirmed) return;
                      try {
                        await salesAPI.approveReturn(selectedReplacement.id, { overrideReason });
                        await refreshReplacements(selectedReplacement.id);
                        notify.success('Replacement approved successfully!');
                        closeDetailsModal();
                      } catch (error) {
                        console.error('Failed to approve replacement', error);
                        notify.error(error.response?.data?.message || 'Failed to approve replacement.');
                      }
                    }}
                  >
                    <CheckCircle size={16} />
                    Approve Replacement
                  </button>
                </>
              )}
              {selectedReplacement.status === 'Approved' && (
                <button
                  type="button"
                  className="um-btn-primary"
                  onClick={async () => {
                    if (issuedReplacementItems.length === 0) {
                      notify.warning('Choose at least one replacement product for the customer.');
                      return;
                    }
                    if (!isIssuedReplacementValueEnough) {
                      notify.warning(`Products to Give Customer must be at least ${formatPeso(selectedReplacementValue)}. Add ${formatPeso(Math.abs(replacementValueDifference))} more before completing.`);
                      return;
                    }
                    const confirmed = await confirmAction(
                      'Complete this replacement?',
                      `This will finalize the replacement for ${selectedReplacement.customer} (${selectedReplacement.code}) and deduct ${issuedReplacementItems.length} replacement product${issuedReplacementItems.length === 1 ? '' : 's'} from inventory. Products to give value: ${formatPeso(issuedReplacementValue)}.`,
                      'Yes, Complete',
                      'warning'
                    );
                    if (!confirmed) return;
                    try {
                      await salesAPI.completeReturn(selectedReplacement.id, {
                        reason: selectedReplacement.reason,
                        returnedItemDisposition,
                        issuedReplacementItems: issuedReplacementItems.map((item) => ({
                          productId: item.productId,
                          quantity: item.quantity
                        }))
                      });
                      await refreshReplacements(selectedReplacement.id);
                      notify.success('Replacement completed! Inventory has been adjusted.');
                      setActiveTab('completed');
                      closeDetailsModal();
                    } catch (error) {
                      console.error('Failed to complete replacement', error);
                      notify.error(error.response?.data?.message || 'Failed to complete replacement.');
                    }
                  }}
                >
                  <RotateCcw size={16} />
                  Complete Replacement
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Process Item Replacement Modal */}
      {showNewReplacementModal && (
        <div className="rr-modal-overlay" onClick={closeNewReplacementModal}>
          <div className="rr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Process Item Replacement</h2>
                <p className="um-modal-subtitle">Submit a replacement request for an existing transaction</p>
              </div>
              <button className="um-modal-close" onClick={closeNewReplacementModal} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            <div className="um-modal-body">
              {/* Transaction Picker */}
              <div className="um-form-group">
                <label className="um-form-label">Original Transaction <span className="um-required">*</span></label>
                <div className="filter-dropdown-container po-filter-picker" ref={transactionDropdownRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${transactionId || showTransactionDD ? 'active' : ''}`}
                    onClick={() => { setShowTransactionDD(!showTransactionDD); setShowReasonDD(false); }}
                  >
                    <span>{getSelectedTransactionLabel()}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showTransactionDD && (
                    <div className="filter-dropdown-menu po-filter-dropdown">
                      <div className="po-product-search-wrap">
                        <input
                          type="text"
                          className="po-product-search"
                          placeholder="Search by ID, customer name..."
                          value={transactionSearch}
                          onChange={(e) => setTransactionSearch(sanitizeSearchInput(e.target.value))}
                          onClick={(e) => e.stopPropagation()}
                          maxLength={SEARCH_MAX_LENGTH}
                        />
                      </div>
                      <div className="po-product-list">
                        {filteredTransactions.length === 0 ? (
                          <div className="po-product-empty">No completed transactions found</div>
                        ) : (
                          filteredTransactions.map((sale) => {
                            const rawId = sale._id?.toString?.() || '';
                            const shortId = rawId.slice(-4).toUpperCase();
                            const txnCode = `TXN-${new Date(sale.createdAt).getFullYear()}-${shortId}`;
                            return (
                              <button
                                type="button"
                                key={sale._id}
                                className={`filter-dropdown-item ${transactionId === sale._id ? 'active' : ''}`}
                                onClick={() => handleTransactionSelect(sale._id)}
                              >
                                {transactionId === sale._id && <span className="checkmark">✓</span>}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
                                  <span style={{ fontWeight: 600 }}>{txnCode}</span>
                                  <span style={{ fontSize: '12px', opacity: 0.7 }}>
                                    {formatReplacementCustomer(sale.customerName)} — ₱{Number(sale.total || 0).toLocaleString()}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Items Selection */}
              {transactionItems.length > 0 && (
                <div className="um-form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <label className="um-form-label" style={{ margin: 0 }}>Select Items to Replace <span className="um-required">*</span></label>
                    <button
                      type="button"
                      onClick={handleSelectAllItems}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#2563eb',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 500,
                        textDecoration: 'underline'
                      }}
                    >
                      {selectedItems.length === transactionItems.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>
                  <div style={{
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    padding: '12px',
                    backgroundColor: '#f9fafb',
                    maxHeight: '300px',
                    overflowY: 'auto'
                  }}>
                    {transactionItems.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '10px',
                          marginBottom: idx < transactionItems.length - 1 ? '8px' : '0',
                          borderBottom: idx < transactionItems.length - 1 ? '1px solid #e5e7eb' : 'none',
                          gap: '10px'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedItems.includes(idx)}
                          onChange={() => handleItemToggle(idx)}
                          style={{
                            marginTop: '0px',
                            cursor: 'pointer',
                            width: '18px',
                            height: '18px',
                            flexShrink: 0
                          }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 500, marginBottom: '4px' }}>
                            {item.productName || item.name || 'Unknown Product'}
                          </div>
                          <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>
                            Price: ₱{Number(item.price || 0).toLocaleString()}
                          </div>
                          {item.sku && (
                            <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                              SKU: {item.sku}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <label style={{ fontSize: '12px', color: '#6b7280', whiteSpace: 'nowrap' }}>Qty:</label>
                          <div style={{ display: 'flex', alignItems: 'center' }}>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={itemQuantities[idx] === '' ? '' : getQuantityValue(itemQuantities[idx], getQuantityValue(item.quantity))}
                              onChange={(e) => {
                                const rawValue = e.target.value.replace(/[^\d]/g, '');
                                handleQuantityChange(idx, rawValue);
                              }}
                              onBlur={() => handleQuantityBlur(idx)}
                              disabled={!selectedItems.includes(idx)}
                              style={{
                                width: '36px',
                                height: '24px',
                                padding: '0 2px',
                                border: '1px solid #cbd5e1',
                                borderRight: 'none',
                                borderRadius: '6px 0 0 6px',
                                fontSize: '13px',
                                fontWeight: 400,
                                textAlign: 'center',
                                lineHeight: '24px',
                                cursor: selectedItems.includes(idx) ? 'text' : 'not-allowed',
                                opacity: selectedItems.includes(idx) ? 1 : 0.6,
                                backgroundColor: selectedItems.includes(idx) ? '#ffffff' : '#f3f4f6',
                                color: '#111827',
                                outline: 'none',
                                boxShadow: 'none',
                                boxSizing: 'border-box'
                              }}
                            />
                            <div style={{ display: 'flex', flexDirection: 'column', width: '22px', height: '24px' }}>
                              <button
                                type="button"
                                onClick={() => adjustQuantity(idx, 1)}
                                disabled={!selectedItems.includes(idx)}
                                aria-label="Increase quantity"
                                style={{
                                  height: '12px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  border: '1px solid #cbd5e1',
                                  borderBottom: 'none',
                                  borderRadius: '0 6px 0 0',
                                  backgroundColor: selectedItems.includes(idx) ? '#f9fafb' : '#f3f4f6',
                                  color: '#64748b',
                                  cursor: selectedItems.includes(idx) ? 'pointer' : 'not-allowed',
                                  opacity: selectedItems.includes(idx) ? 1 : 0.6,
                                  padding: 0
                                }}
                              >
                                <ChevronUp size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => adjustQuantity(idx, -1)}
                                disabled={!selectedItems.includes(idx)}
                                aria-label="Decrease quantity"
                                style={{
                                  height: '12px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '0 0 6px 0',
                                  backgroundColor: selectedItems.includes(idx) ? '#f9fafb' : '#f3f4f6',
                                  color: '#64748b',
                                  cursor: selectedItems.includes(idx) ? 'pointer' : 'not-allowed',
                                  opacity: selectedItems.includes(idx) ? 1 : 0.6,
                                  padding: 0
                                }}
                              >
                                <ChevronDown size={11} />
                              </button>
                            </div>
                          </div>
                          <span style={{ fontSize: '12px', color: '#94a3b8', whiteSpace: 'nowrap', minWidth: '22px' }}>
                            / {getQuantityValue(item.quantity)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '12px', color: '#6b7280' }}>
                    {selectedItems.length} of {transactionItems.length} item{transactionItems.length !== 1 ? 's' : ''} selected
                  </div>
                </div>
              )}

              {/* Replacement Reason Dropdown */}
              <div className="um-form-group">
                <label className="um-form-label">Replacement Reason <span className="um-required">*</span></label>
                <div className="filter-dropdown-container po-filter-picker" ref={reasonDropdownRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${replacementReason || showReasonDD ? 'active' : ''}`}
                    onClick={() => { setShowReasonDD(!showReasonDD); setShowTransactionDD(false); }}
                  >
                    <span>{getReasonLabel()}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showReasonDD && (
                    <div className="filter-dropdown-menu po-filter-dropdown">
                      <div className="po-product-list">
                        {reasonOptions.map((opt) => (
                          <button
                            type="button"
                            key={opt.value}
                            className={`filter-dropdown-item ${replacementReason === opt.value ? 'active' : ''}`}
                            onClick={() => {
                              setReplacementReason(opt.value);
                              setShowReasonDD(false);
                            }}
                          >
                            {replacementReason === opt.value && <span className="checkmark">✓</span>}
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {replacementReason === 'Other' && (
                <div className="um-form-group">
                  <label className="um-form-label">Enter Replacement Reason <span className="um-required">*</span></label>
                  <textarea
                    className="um-form-textarea"
                    rows="3"
                    placeholder="Describe the replacement reason..."
                    value={customReplacementReason}
                    maxLength={MAX_REPLACEMENT_REASON_CHARS}
                    onChange={(e) => setCustomReplacementReason(e.target.value.slice(0, MAX_REPLACEMENT_REASON_CHARS))}
                  />
                  <div style={{ marginTop: '6px', fontSize: '12px', color: '#6b7280', textAlign: 'right' }}>
                    {customReplacementReason.length}/{MAX_REPLACEMENT_REASON_CHARS}
                  </div>
                </div>
              )}

              {/* Additional Notes */}
              <div className="um-form-group">
                <label className="um-form-label">Proof of Purchase Verification <span className="um-required">*</span></label>
                <select
                  className="um-form-input"
                  value={proofMethod}
                  onChange={(e) => setProofMethod(e.target.value)}
                >
                  <option value="System Transaction Record">Verified Through System Transaction Record</option>
                  <option value="Original Receipt Presented">Original Receipt Presented</option>
                </select>
              </div>

              <div className="um-form-group">
                <label className="um-form-label">Detailed Customer Complaint / Remarks</label>
                <textarea
                  className="um-form-textarea"
                  rows="3"
                  placeholder="Enter the customer's complaint, delivery notes, and any tile-damage justification if needed..."
                  value={additionalNotes}
                  maxLength={MAX_REPLACEMENT_REASON_CHARS}
                  onChange={(e) => setAdditionalNotes(e.target.value.slice(0, MAX_REPLACEMENT_REASON_CHARS))}
                />
                <div style={{ marginTop: '6px', fontSize: '12px', color: '#6b7280', textAlign: 'right' }}>
                  {additionalNotes.length}/{MAX_REPLACEMENT_REASON_CHARS}
                </div>
              </div>

              {/* Notice Box */}
              <div className="notice-box">
                <AlertTriangle size={20} />
                <div className="notice-content">
                  <div className="notice-title">Important Notice</div>
                  <div className="notice-text">
                    Standard replacement period is 7 calendar days from delivery date when available, otherwise from the transaction date. Tile visible-delivery issues reported after the delivery day require extra justification and approval review.
                  </div>
                </div>
              </div>
            </div>

            <div className="um-modal-footer">
              <button type="button" className="um-btn-secondary" onClick={closeNewReplacementModal}>Cancel</button>
              <button type="button" className="um-btn-primary" onClick={handleSubmitReplacement}>
                <RotateCcw size={16} />
                Submit Replacement Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ItemReplacement;
