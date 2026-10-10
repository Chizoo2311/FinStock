import ViewIcon from '../../../components/ViewIcon';
import { useUrlTab } from '../../../hooks/useUrlTab';
import ActionMenuButton from '../../../components/ActionMenuButton';
import { DollarSign } from 'lucide-react';
import { UsersRound, FilePlus2, PackageCheck } from 'lucide-react';
import React, { useState, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { createPortal } from 'react-dom';
import SupplierFormModal from '../../../components/SupplierFormModal';
import {
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  ChevronDown,
  X,
  Building2,
  Archive,
  UserCheck,
  UserX,
  MoreHorizontal,
  Edit,
  Trash2,
  Check,
  Package,
  FileText,
  Clock,
  Globe,
  Tag,
  User,
  AlertCircle,
  Calendar,
  PhilippinePeso,
  ShoppingCart,
  Ban,
  CircleCheck,
  ClipboardList,
  Truck,
  Hash,
  Upload,
  ChevronRight,
  ArrowLeft,
  Minus,
  Info,
  Pencil,
  PackageOpen,
  ArrowUpDown,
  ArrowRight,
} from 'lucide-react';
import '../CSS/Supplier.css';
import '../CSS/UserManagement.css';
import '../CSS/StockManagement.css';
import { authAPI, supplierAPI, procurementAPI, productAPI } from '../../../services/api';
import { notify, confirmAction } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, normalizeSearchQuery, sanitizeSearchInput } from '../../../utils/searchValidation';
import { useLocation, useNavigate } from 'react-router-dom';
import SystemState, { InlineEmptyState, InlineLoader, LoadingSkeleton } from '../../../components/SystemState';
import { createRequestKey, getErrorMessage } from '../../../utils/errorMessages';
import { csvRows } from '../../../utils/csvExport';
import SupplierPayments from './SupplierPayments';
import PaymentArrangementSelect from '../../../components/PaymentArrangementSelect';
import { buildPurchaseOrderWatch } from '../../../utils/purchaseOrderWatch.mjs';

const formatPOMoney = (value) => Number(value || 0).toLocaleString('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const normalizeSupplierName = (value) => String(value || '').trim().toLowerCase();
const getProductSupplierAssociation = (product, supplier) => {
  if (!product || !supplier) return null;
  const supplierId = String(supplier._id || '');
  const supplierName = normalizeSupplierName(supplier.company);
  const association = (product.suppliers || []).find((item) => (
    (item?.supplierId && String(item.supplierId?._id || item.supplierId) === supplierId)
    || normalizeSupplierName(item?.name) === supplierName
  ));
  if (association) return association;
  return normalizeSupplierName(product.supplierName) === supplierName
    ? { name: product.supplierName, cost: product.cost, legacy: true }
    : null;
};
const getSupplierUnitCost = (product, supplier) => {
  const association = getProductSupplierAssociation(product, supplier);
  // Same rule as the server: a supplier link without a positive cost uses the product's catalog cost.
  const linkedCost = Number(association?.cost);
  const associatedCost = association?.cost != null && Number.isFinite(linkedCost) && linkedCost > 0 ? linkedCost : Number(product?.cost);
  return Math.max(0, Number.isFinite(associatedCost) ? associatedCost : 0);
};
const getPOUnitCost = (product, supplier, unitCosts) => {
  const value = unitCosts?.[product?._id];
  if (value === '') return 0;
  if (value !== undefined && value !== null) return Math.max(0, Number(value) || 0);
  return getSupplierUnitCost(product, supplier);
};
const getPOQuantity = (value) => Math.min(Math.max(1, Number(value) || 1), 99999);
const renderEmailValue = (email) => {
  if (!email) return '—';
  const at = email.indexOf('@');
  if (at === -1) return email;
  return <>{email.slice(0, at + 1)}<wbr />{email.slice(at + 1)}</>;
};
const formatPODate = (value) => {
  if (!value) return 'Not set';
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? 'Not set'
    : parsed.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
};

const SupplierManagement = ({ setHeaderActions }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const getCurrentReceiveTimeParts = () => {
    const now = new Date();
    const hour24 = now.getHours();
    const hour12 = ((hour24 + 11) % 12) + 1;

    return {
      hour: String(hour12).padStart(2, '0'),
      minute: String(now.getMinutes()).padStart(2, '0'),
      period: hour24 >= 12 ? 'PM' : 'AM'
    };
  };

  const [activeTab, setActiveTab] = useUrlTab('suppliers', ['suppliers', 'purchase', 'receiving']);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [activeMenu, setActiveMenu] = useState(null);
  const [floatingActionMenu, setFloatingActionMenu] = useState(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [isSavingPO, setIsSavingPO] = useState(false);
  const [isSavingReceiving, setIsSavingReceiving] = useState(false);
  const [visibleSupplierCount, setVisibleSupplierCount] = useState(10);

  const [visiblePurchaseOrderCount, setVisiblePurchaseOrderCount] = useState(10);
  const [visibleReceivingCount, setVisibleReceivingCount] = useState(10);
  const [showCreatePOModal, setShowCreatePOModal] = useState(false);
  const [poPrefillNotice, setPoPrefillNotice] = useState('');
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [selectedReceivingReport, setSelectedReceivingReport] = useState(null);
  const [watchLimit, setWatchLimit] = useState(5);
  const [watchPayment, setWatchPayment] = useState(null);
  const poTableRef = useRef(null);
  const [poActionMenu, setPoActionMenu] = useState(null);
  const poMenuRef = useRef(null);
  const poMenuRefs = useRef({});
  const floatingActionMenuRef = useRef(null);
  const floatingActionTriggerRef = useRef(null);
  const suppliersRead = useCachedQuery('suppliers', {}, supplierAPI.getAll, { fallback: [] });
  const ordersRead = useCachedQuery('purchaseOrders', {}, procurementAPI.getPurchaseOrders, { fallback: [], refetchInterval: activeTab === 'purchase' ? 30000 : false, refetchOnWindowFocus: true });
  const receivingsRead = useCachedQuery('receivings', {}, procurementAPI.getReceivings, { fallback: [], refetchInterval: activeTab === 'purchase' ? 30000 : false, refetchOnWindowFocus: true });
  const productsRead = useCachedQuery('products', {}, productAPI.getAll, { fallback: [] });
  const categoriesRead = useCachedQuery('product-categories', {}, productAPI.getCategories, { fallback: [] });
  const suppliers = suppliersRead.data;
  const setSuppliers = suppliersRead.setData;
  const purchaseOrders = ordersRead.data;
  const setPurchaseOrders = ordersRead.setData;
  const receivingHistory = receivingsRead.data;
  const setReceivingHistory = receivingsRead.setData;
  const watchedOrders = useMemo(() => buildPurchaseOrderWatch(purchaseOrders, receivingHistory), [purchaseOrders, receivingHistory]);
  const products = useMemo(() => productsRead.data.filter((product) => !product.archived), [productsRead.data]);
  const setProducts = productsRead.setData;
  const catalogCategories = categoriesRead.data;
  const linkedOrderId = new URLSearchParams(location.search).get('purchaseOrder');
  const archivedRead = useCachedQuery('archived-purchase-orders', {}, procurementAPI.getArchivedPurchaseOrders, {
    fallback: [], enabled: Boolean(linkedOrderId) && ordersRead.hasData && !purchaseOrders.some((order) => order._id === linkedOrderId)
  });
  const linkedArchivedPO = archivedRead.data.find((order) => order._id === linkedOrderId) || null;
  const workspaceReads = [suppliersRead, ordersRead, receivingsRead, productsRead, categoriesRead, archivedRead];
  const isLoading = workspaceReads.some((read) => read.loading);
  const linkedOrderMissing = linkedOrderId && ordersRead.hasData && archivedRead.hasData
    && !purchaseOrders.some((order) => order._id === linkedOrderId) && !linkedArchivedPO;
  const loadError = [...workspaceReads.map((read) => read.error), linkedOrderMissing ? 'The linked purchase order was not found. Refresh or return to the purchase order list.' : ''].filter(Boolean).join(' ');
  const loadWorkspace = () => Promise.all(workspaceReads.filter((read) => read !== archivedRead || linkedOrderId).map((read) => read.reload()));
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [productQuantities, setProductQuantities] = useState({});
  const [productUnitCosts, setProductUnitCosts] = useState({});
  const [poStep, setPoStep] = useState(1);
  const [pendingPOGroups, setPendingPOGroups] = useState([]);
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [poCategoryFilter, setPoCategoryFilter] = useState('All categories');
  const [poProductPage, setPoProductPage] = useState({ key: '', count: 10 });
  const [poProductSort, setPoProductSort] = useState({ key: 'name', direction: 'asc' });
  // Products a draft was opened with (from an insight, Inventory Watch or a notification) stay at the top of the list.
  const [poPinnedProductIds, setPoPinnedProductIds] = useState([]);
  const [, setShowProductDropdown] = useState(false);
  const productDropdownRef = useRef(null);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('');
  const supplierDropdownRef = useRef(null);
  const [showPoCategoryDropdown, setShowPoCategoryDropdown] = useState(false);
  const poCategoryDropdownRef = useRef(null);
  const handledCreatePORequestRef = useRef('');
  const handledNotificationRouteRef = useRef('');
  const handledDashboardActionRef = useRef('');
  const poRequestKeyRef = useRef(null);
  const receivingRequestKeyRef = useRef(null);
  const poSubmissionInFlightRef = useRef(false);
  const receivingSubmissionInFlightRef = useRef(false);

  // PO tab filter dropdowns
  const [poStatusFilter, setPoStatusFilter] = useState('All');
  const [showPoStatusFilter, setShowPoStatusFilter] = useState(false);
  const poStatusFilterRef = useRef(null);
  const [poSupplierFilter, setPoSupplierFilter] = useState('All');
  const [showPoSupplierFilter, setShowPoSupplierFilter] = useState(false);
  const poSupplierFilterRef = useRef(null);
  const [poSearchQuery, setPoSearchQuery] = useState('');
  const [poSearchInput, setPoSearchInput] = useState('');
  const [poDashboardDateFilter, setPoDashboardDateFilter] = useState('');

  // PO view details modal
  const [showViewPOModal, setShowViewPOModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState(null);

  // PO modal status dropdown
  const [_showPoStatusDropdown, setShowPoStatusDropdown] = useState(false);
  const poStatusDropdownRef = useRef(null);

  // Receiving tab
  const [receiveSearchQuery, setReceiveSearchQuery] = useState('');
  const [receiveSearchInput, setReceiveSearchInput] = useState('');
  const [receivingDashboardFilter, setReceivingDashboardFilter] = useState('');

  // Receive modal PO dropdown
  const [showReceiveModalPODropdown, setShowReceiveModalPODropdown] = useState(false);
  const receiveModalPODropdownRef = useRef(null);
  const [receiveModalPOSearch, setReceiveModalPOSearch] = useState('');
  const [showReceiveHourDropdown, setShowReceiveHourDropdown] = useState(false);
  const [showReceiveMinuteDropdown, setShowReceiveMinuteDropdown] = useState(false);
  const [showReceivePeriodDropdown, setShowReceivePeriodDropdown] = useState(false);
  const [_showReceiveStatusDropdown, setShowReceiveStatusDropdown] = useState(false);
  const receiveHourDropdownRef = useRef(null);
  const receiveMinuteDropdownRef = useRef(null);
  const receivePeriodDropdownRef = useRef(null);
  const receiveStatusDropdownRef = useRef(null);

  // Receive modal - item checkboxes & quantities
  const [receiveChecked, setReceiveChecked] = useState({});
  const [receiveQuantities, setReceiveQuantities] = useState({});

  const [paymentArrangement, setPaymentArrangement] = useState('Pay Upon Receiving');
  const [manualFullPayment, setRecordFullPayment] = useState(false);
  const receiverProfile = useCachedQuery('profile', {}, authAPI.getProfile);
  const receiverFullName = String(receiverProfile.data?.user?.fullName || '').trim();
  const [poForm, setPoForm] = useState({
    supplierId: '',
    supplier: '',
    expectedDelivery: '',
    notes: '',
    status: 'Pending'
  });
  const [receiveForm, setReceiveForm] = useState({
    poId: '',
    poNumber: '',
    receivedDate: '',
    receivedBy: '',
    supplierDocumentReference: '',
    items: '',
    notes: '',
    receiveStatus: 'Received'
  });
  const [receiveHour, setReceiveHour] = useState(() => getCurrentReceiveTimeParts().hour);
  const [receiveMinute, setReceiveMinute] = useState(() => getCurrentReceiveTimeParts().minute);
  const [receivePeriod, setReceivePeriod] = useState(() => getCurrentReceiveTimeParts().period);

  const calculatedPOTotal = useMemo(() => {
    const supplier = suppliers.find((item) => item._id === poForm.supplierId);
    const total = selectedProducts.reduce((sum, product) => (
      sum + (
        getPOUnitCost(product, supplier, productUnitCosts)
        * getPOQuantity(productQuantities[product._id])
      )
    ), 0);
    return Math.round(total * 100) / 100;
  }, [poForm.supplierId, productQuantities, productUnitCosts, selectedProducts, suppliers]);

  const poStats = {
    pending: purchaseOrders.filter((po) => po.status === 'Pending').length,
    partial: purchaseOrders.filter((po) => po.status === 'Partial').length,
    received: purchaseOrders.filter((po) => po.status === 'Received').length,
    cancelled: purchaseOrders.filter((po) => po.status === 'Cancelled').length
  };

  // Form state for Add/Edit Supplier Modal
  const [formData, setFormData] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    categories: [],
    customCategory: '',
    notes: '',
    leadTimeDays: '',
  });
  const [hiddenCustomCategories, setHiddenCustomCategories] = useState([]);

  const SUPPLIER_FIELD_LIMITS = {
    companyName: 64,
    contactPerson: 64,
    phone: 10,
    address: 200,
    notes: 500,
    leadTimeDays: 3,
    email: 254,
    customCategory: 64,
  };

  // Blank means "unknown" (null clears a saved value on update).
  const parseLeadTime = (value) => (String(value ?? '').trim() === '' ? null : Number(value));

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const supplierContactPersonRegex = /^[A-Za-z\s]+$/;
  const supplierPhoneRegex = /^9\d{9}$/;
  const normalizePhilippineMobile = (value) => {
    const digits = String(value || '').replace(/\D+/g, '');
    const withoutCountryCode = digits.startsWith('63') ? digits.slice(2) : digits;
    return (withoutCountryCode.startsWith('0') ? withoutCountryCode.slice(1) : withoutCountryCode).slice(0, 10);
  };
  const formatPhilippineMobile = (value) => `+63${normalizePhilippineMobile(value)}`;
  const receivingOrder = purchaseOrders.find((po) => po._id === receiveForm.poId);
  const receivingOrderCreatedAt = receivingOrder?.createdAt ? new Date(receivingOrder.createdAt) : null;
  const receivingMinDate = receivingOrderCreatedAt && !Number.isNaN(receivingOrderCreatedAt.getTime())
    ? receivingOrderCreatedAt.toLocaleDateString('en-CA') : undefined;
  const todayDateString = new Date().toLocaleDateString('en-CA');
  const completesReceiving = Boolean(receivingOrder?.itemDetails?.length) && receivingOrder.itemDetails.every((item) => {
    const previous = receivingHistory.filter((receipt) => receipt.poNumber === receivingOrder.poNumber)
      .reduce((sum, receipt) => sum + (receipt.receivedItems || []).filter((row) => String(row.productId) === String(item.productId))
        .reduce((qty, row) => qty + Number(row.receivedQty || 0), 0), 0);
    return previous >= Number(item.quantity) || (receiveChecked[item.productId]
      && previous + Number(receiveQuantities[item.productId] || 0) === Number(item.quantity));
  });
  const recordFullPayment = receivingOrder?.paymentStatus !== 'Paid' && (completesReceiving || manualFullPayment);
  const hourOptions = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
  const minuteOptions = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));

  const formatReceivingDateTime = (value) => {
    if (!value) return value;

    return new Date(value).toLocaleString('en-US', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const buildReceiveDateTime = () => {
    if (!receiveForm.receivedDate || !receiveHour || !receiveMinute || !receivePeriod) {
      return '';
    }

    let hour24 = Number(receiveHour) % 12;
    if (receivePeriod === 'PM') {
      hour24 += 12;
    }

    const localDateTime = new Date(`${receiveForm.receivedDate}T${String(hour24).padStart(2, '0')}:${receiveMinute}`);
    return Number.isNaN(localDateTime.getTime()) ? '' : localDateTime.toISOString();
  };

  const defaultCategoryOptions = [...new Map([
    'Tiles',
    'Doors',
    'Accessories',
    'Adhesive',
    'Grout',
    'Toilet Bowls',
    'Furnitures',
    'Lights',
    'PVC Panel',
    'Water Tank',
    'Water Pump',
    'K-Sink',
    'Fixtures',
    'Lighting',
    'Furniture',
    'Adhesives',
    ...catalogCategories.map((category) => String(category.name || '').trim()).filter(Boolean)
  ].map((name) => [name.toLowerCase(), name])).values()];
  const OTHER_CATEGORY_OPTION = 'Other';
  const persistedCategoryOptions = useMemo(() => {
    const savedCategories = suppliers.flatMap((supplier) => (
      Array.isArray(supplier.categories) ? supplier.categories : []
    ));

    return Array.from(new Set(
      savedCategories
        .map((category) => String(category || '').trim())
        .filter((category) => (
          category
          && category !== OTHER_CATEGORY_OPTION
          && !defaultCategoryOptions.includes(category)
          && !hiddenCustomCategories.includes(category)
        ))
    ));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suppliers, hiddenCustomCategories, catalogCategories]);
  const customCategoryOptions = formData.categories.filter(
    (category) => (
      category !== OTHER_CATEGORY_OPTION
      && !defaultCategoryOptions.includes(category)
      && !persistedCategoryOptions.includes(category)
      && !hiddenCustomCategories.includes(category)
    )
  );
  const categoryOptions = [...defaultCategoryOptions, ...persistedCategoryOptions, ...customCategoryOptions];
  const categoryPickerOptions = [...categoryOptions, OTHER_CATEGORY_OPTION];

  const supplierMenuRefs = useRef({});

  const getFloatingActionMenuPosition = (trigger, menuEl = null) => {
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

  const closeFloatingActionMenu = () => {
    setActiveMenu(null);
    setPoActionMenu(null);
    setFloatingActionMenu(null);
    floatingActionTriggerRef.current = null;
  };

  // Calculate statistics
  const stats = {
    total: suppliers.length,
    active: suppliers.filter((s) => s.status === 'Active').length,
    inactive: suppliers.filter((s) => s.status === 'Inactive').length,
  };

  // Filter suppliers based on search
  const getFilteredSuppliers = () => {
    if (!searchQuery) return suppliers;
    
    return suppliers.filter((supplier) =>
      (supplier.company || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (supplier.contactPerson || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (supplier.email || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const filteredSuppliers = getFilteredSuppliers();
  const visibleSuppliers = filteredSuppliers.slice(0, visibleSupplierCount);

  // debounce supplier search input
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(normalizeSearchQuery(searchInput));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // debounce PO search input
  useEffect(() => {
    const t = setTimeout(() => {
      setPoSearchQuery(normalizeSearchQuery(poSearchInput));
    }, 300);
    return () => clearTimeout(t);
  }, [poSearchInput]);

  // debounce receive search input
  useEffect(() => {
    const t = setTimeout(() => {
      setReceiveSearchQuery(normalizeSearchQuery(receiveSearchInput));
    }, 300);
    return () => clearTimeout(t);
  }, [receiveSearchInput]);

  // Click outside to close menu
  useEffect(() => {
    const handleClickOutside = (e) => {
      const menuEl = floatingActionMenuRef.current;
      const supplierTrigger = activeMenu
        ? floatingActionTriggerRef.current || supplierMenuRefs.current[activeMenu]
        : null;
      const poTrigger = poActionMenu
        ? floatingActionTriggerRef.current || poMenuRefs.current[poActionMenu] || poMenuRef.current
        : null;
      const activeTrigger = supplierTrigger || poTrigger;

      if (
        activeTrigger
        && !activeTrigger.contains(e.target)
        && (!menuEl || !menuEl.contains(e.target))
      ) {
        closeFloatingActionMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [activeMenu, poActionMenu]);

  useLayoutEffect(() => {
    if (!floatingActionMenu || !floatingActionTriggerRef.current || !floatingActionMenuRef.current) return;

    const nextPosition = getFloatingActionMenuPosition(
      floatingActionTriggerRef.current,
      floatingActionMenuRef.current
    );

    setFloatingActionMenu((current) => {
      if (
        !current
        || (
          current.position?.top === nextPosition.top
          && current.position?.left === nextPosition.left
        )
      ) {
        return current;
      }

      return { ...current, position: nextPosition };
    });
  }, [floatingActionMenu]);

  useEffect(() => {
    if (!floatingActionMenu) return undefined;

    let frameId = null;
    const repositionFloatingActionMenu = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        if (!floatingActionTriggerRef.current) {
          closeFloatingActionMenu();
          return;
        }

        setFloatingActionMenu((current) => current
          ? {
            ...current,
            position: getFloatingActionMenuPosition(
              floatingActionTriggerRef.current,
              floatingActionMenuRef.current
            )
          }
          : current
        );
      });
    };

    window.addEventListener('scroll', repositionFloatingActionMenu, true);
    window.addEventListener('resize', repositionFloatingActionMenu);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', repositionFloatingActionMenu, true);
      window.removeEventListener('resize', repositionFloatingActionMenu);
    };
  }, [floatingActionMenu]);

  const hasOpenModal = Boolean(showAddUserModal || showEditModal || showViewModal
    || showReceiveModal || showViewPOModal || selectedReceivingReport);

  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const elements = [document.documentElement, document.body];
    const previous = elements.map((element) => ({
      value: element.style.getPropertyValue('overflow'),
      priority: element.style.getPropertyPriority('overflow')
    }));
    elements.forEach((element) => element.style.setProperty('overflow', 'hidden', 'important'));
    return () => {
      elements.forEach((element, index) => {
        const { value, priority } = previous[index];
        if (value) element.style.setProperty('overflow', value, priority);
        else element.style.removeProperty('overflow');
      });
    };
  }, [hasOpenModal]);


  useEffect(() => {
    const quickAction = location.state?.quickAction;
    const dashboardView = location.state?.dashboardView;
    const actionKey = `${location.key}:${quickAction || dashboardView || ''}:${location.state?.poStatus || ''}:${location.state?.poDate || location.state?.receivingView || ''}`;
    if (
      isLoading
      || (!['create-purchase-order', 'receive-order'].includes(quickAction) && !['purchase-orders', 'receiving'].includes(dashboardView))
      || handledDashboardActionRef.current === actionKey
    ) return;

    handledDashboardActionRef.current = actionKey;
    if (quickAction === 'create-purchase-order') {
      setPoStep(1);
      setShowCreatePOModal(true);
    } else if (quickAction === 'receive-order') {
      setShowReceiveModal(true);
    } else if (dashboardView === 'purchase-orders') {
      setPoStatusFilter(location.state?.poStatus || 'All');
      setPoDashboardDateFilter(location.state?.poDate || '');
    } else {
      setReceivingDashboardFilter(location.state?.receivingView || '');
    }

    const remainingState = { ...(location.state || {}) };
    delete remainingState.quickAction;
    delete remainingState.dashboardView;
    delete remainingState.poStatus;
    delete remainingState.poDate;
    delete remainingState.receivingView;
    const nextSearch = new URLSearchParams(location.search);
    nextSearch.set('tab', quickAction === 'create-purchase-order' || (quickAction !== 'receive-order' && dashboardView === 'purchase-orders') ? 'purchase' : 'receiving');
    navigate(`${location.pathname}?${nextSearch}`, {
      replace: true,
      state: Object.keys(remainingState).length ? remainingState : null
    });
  }, [isLoading, location.key, location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    const request = location.state?.createPurchaseOrder;
    if (!request || !productsRead.hasData || !suppliersRead.hasData || handledCreatePORequestRef.current === request.requestKey) return;

    const requestedProducts = Array.isArray(request.products) ? request.products : [{ productId: request.productId, quantity: request.quantity }];
    if (requestedProducts.length > 0) {
      const groupedProducts = new Map();
      const unassignedProducts = [];
      const supplierChoiceGroups = [];
      requestedProducts.forEach((requestedProduct) => {
        const product = products.find((item) => item._id === requestedProduct.productId);
        if (!product) { unassignedProducts.push('Unavailable product'); return; }
        let associatedSuppliers = suppliers.filter((item) => (
          item.status === 'Active' && getProductSupplierAssociation(product, item)
        ));
        const preferredSupplier = associatedSuppliers.find((item) => [item.company, item.name, item._id].includes(request.supplierName));
        if (preferredSupplier) associatedSuppliers = [preferredSupplier];
        if (!associatedSuppliers.length) {
          unassignedProducts.push(product.name);
          supplierChoiceGroups.push({ supplier: null, entries: [{ product, quantity: getPOQuantity(requestedProduct.quantity) }] });
          return;
        }
        const entry = {
          product,
          quantity: getPOQuantity(requestedProduct.quantity)
        };
        if (associatedSuppliers.length > 1) {
          supplierChoiceGroups.push({ supplier: null, entries: [entry] });
          return;
        }
        const [supplier] = associatedSuppliers;
        if (!groupedProducts.has(supplier._id)) {
          groupedProducts.set(supplier._id, { supplier, entries: [] });
        }
        groupedProducts.get(supplier._id).entries.push(entry);
      });

      const groups = [...Array.from(groupedProducts.values()), ...supplierChoiceGroups];
      if (!groups.length) {
        notify.warning('The selected products are unavailable. Refresh Inventory Watch and try again.');
        handledCreatePORequestRef.current = request.requestKey;
        return;
      }
      const [firstGroup, ...remainingGroups] = groups;
      setActiveTab('purchase');
      setPoPrefillNotice(unassignedProducts.length ? 'Some selected products need an active supplier association. Update them in Product Catalog before placing the order.' : !firstGroup.supplier ? 'Choose an associated supplier to load its unit price. Your selected product and quantity are ready to review.' : 'Product, quantity, supplier and unit price are pre-filled. Review them before creating the purchase order.');
      setPaymentArrangement('Pay Upon Receiving');
      poRequestKeyRef.current = null;
      setProductSearchQuery('');
      setPoCategoryFilter('All categories');
      setPoForm({ supplierId: firstGroup.supplier?._id || '', supplier: firstGroup.supplier?.company || '', expectedDelivery: '', notes: '', status: 'Pending' });
      setSelectedProducts(firstGroup.entries.map((entry) => entry.product));
      setProductQuantities(Object.fromEntries(firstGroup.entries.map((entry) => [entry.product._id, entry.quantity])));
      setProductUnitCosts(firstGroup.supplier
        ? Object.fromEntries(firstGroup.entries.map((entry) => [entry.product._id, getSupplierUnitCost(entry.product, firstGroup.supplier)]))
        : {});
      setPendingPOGroups(remainingGroups);
      setPoPinnedProductIds(firstGroup.entries.map((entry) => entry.product._id));
      setPoStep(1);
      setShowProductDropdown(false);
      setShowCreatePOModal(true);
      handledCreatePORequestRef.current = request.requestKey;
      if (unassignedProducts.length) {
        notify.warning('Review the missing supplier associations.');
      } else if (groups.length > 1) {
        notify.info(`${groups.length} supplier-specific purchase order drafts were prepared.`);
      } else if (!firstGroup.supplier) {
        notify.info('This product has multiple suppliers. Choose which supplier to use for this PO.');
      }
      return;
    }


  }, [location.state, products, suppliers, productsRead.hasData, suppliersRead.hasData, setActiveTab]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const purchaseOrderId = query.get('purchaseOrder');
    const productId = query.get('createForProduct');
    const routeKey = purchaseOrderId ? `po:${purchaseOrderId}` : productId ? `product:${productId}` : '';
    if (!routeKey || handledNotificationRouteRef.current === routeKey) return;

    if (purchaseOrderId) {
      const purchaseOrder = purchaseOrders.find((item) => item._id === purchaseOrderId) || (linkedArchivedPO?._id === purchaseOrderId ? linkedArchivedPO : null);
      if (!purchaseOrder) return;
      setActiveTab('purchase');
      setSelectedPO(purchaseOrder);
      setShowViewPOModal(true);
      handledNotificationRouteRef.current = routeKey;
      return;
    }

    const product = products.find((item) => item._id === productId);
    if (!product) return;
    setActiveTab('purchase');
    setSelectedProducts([product]);
    setProductQuantities({ [product._id]: 1 });
    setProductUnitCosts({});
    setPoStep(1);
    setPendingPOGroups([]);
    setPoPinnedProductIds([product._id]);
    setShowCreatePOModal(true);
    handledNotificationRouteRef.current = routeKey;
  }, [location.search, products, purchaseOrders, linkedArchivedPO, setActiveTab]);

  // Close all custom dropdowns on outside click
  useEffect(() => {
    const handleClickOutsideDropdowns = (e) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target)) {
        setShowProductDropdown(false);
      }
      if (supplierDropdownRef.current && !supplierDropdownRef.current.contains(e.target)) {
        setShowSupplierDropdown(false);
      }
      if (poCategoryDropdownRef.current && !poCategoryDropdownRef.current.contains(e.target)) {
        setShowPoCategoryDropdown(false);
      }
      if (poStatusFilterRef.current && !poStatusFilterRef.current.contains(e.target)) {
        setShowPoStatusFilter(false);
      }
      if (poSupplierFilterRef.current && !poSupplierFilterRef.current.contains(e.target)) {
        setShowPoSupplierFilter(false);
      }
      if (poStatusDropdownRef.current && !poStatusDropdownRef.current.contains(e.target)) {
        setShowPoStatusDropdown(false);
      }
      if (receiveModalPODropdownRef.current && !receiveModalPODropdownRef.current.contains(e.target)) {
        setShowReceiveModalPODropdown(false);
      }
      if (receiveHourDropdownRef.current && !receiveHourDropdownRef.current.contains(e.target)) {
        setShowReceiveHourDropdown(false);
      }
      if (receiveMinuteDropdownRef.current && !receiveMinuteDropdownRef.current.contains(e.target)) {
        setShowReceiveMinuteDropdown(false);
      }
      if (receivePeriodDropdownRef.current && !receivePeriodDropdownRef.current.contains(e.target)) {
        setShowReceivePeriodDropdown(false);
      }
      if (receiveStatusDropdownRef.current && !receiveStatusDropdownRef.current.contains(e.target)) {
        setShowReceiveStatusDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutsideDropdowns);
    return () => document.removeEventListener('mousedown', handleClickOutsideDropdowns);
  }, []);

  const toggleSupplierActionMenu = (supplierId, trigger) => {
    if (activeMenu === supplierId) {
      closeFloatingActionMenu();
      return;
    }
    if (trigger) {
      floatingActionTriggerRef.current = trigger;
      setFloatingActionMenu({
        type: 'supplier',
        id: supplierId,
        position: getFloatingActionMenuPosition(trigger)
      });
    }
    setPoActionMenu(null);
    setActiveMenu(supplierId);
  };
  const togglePoActionMenu = (poId, trigger) => {
    if (poActionMenu === poId) {
      closeFloatingActionMenu();
      return;
    }
    if (trigger) {
      floatingActionTriggerRef.current = trigger;
      setFloatingActionMenu({
        type: 'po',
        id: poId,
        position: getFloatingActionMenuPosition(trigger)
      });
    }
    setActiveMenu(null);
    setPoActionMenu(poId);
  };

  // Action handlers
  const handleViewDetails = (supplierId) => {
    const supplier = suppliers.find(s => s._id === supplierId);
    setSelectedSupplier(supplier);
    setShowViewModal(true);
    closeFloatingActionMenu();
  };

  const handleEditSupplier = (supplierId) => {
    const supplier = suppliers.find(s => s._id === supplierId);
    if (supplier) {
      const savedCategories = Array.isArray(supplier.categories) ? supplier.categories : [];

      setHiddenCustomCategories([]);
      setSelectedSupplier(supplier);
      setFormData({
        companyName: supplier.company,
        contactPerson: supplier.contactPerson,
        phone: normalizePhilippineMobile(supplier.phone),
        email: supplier.email,
        address: supplier.address || '',
        categories: savedCategories,
        customCategory: '',
        notes: supplier.notes || '',
        leadTimeDays: supplier.leadTimeDays ? String(supplier.leadTimeDays) : '',
      });
      setShowEditModal(true);
      closeFloatingActionMenu();
    }
  };

  const handleDeactivateSupplier = async (supplierId, companyName) => {
    const supplier = suppliers.find(s => s._id === supplierId);
    if (supplier) {
      const action = supplier.status === 'Active' ? 'deactivate' : 'activate';
      const confirmed = await confirmAction({
        title: `${action === 'deactivate' ? 'Deactivate' : 'Activate'} supplier?`,
        text: `Are you sure you want to ${action} ${companyName}?`,
        confirmText: action === 'deactivate' ? 'Deactivate' : 'Activate',
        cancelText: 'Cancel'
      });
      if (confirmed) {
        try {
          const nextStatus = supplier.status === 'Active' ? 'Inactive' : 'Active';
          const updated = await supplierAPI.updateStatus(supplierId, nextStatus);

          setSuppliers(suppliers.map(s =>
            s._id === supplierId
              ? { ...s, ...updated }
              : s
          ));
          setSuccessMessage(`${companyName} has been ${action}d successfully`);
        } catch (error) {
          console.error('Error updating supplier status:', error);
          notify.error('Failed to update supplier status. Please try again.');
        }
        closeFloatingActionMenu();
        setTimeout(() => setSuccessMessage(''), 3000);
      }
    }
  };

  // Modal handlers
  const handleOpenModal = () => {
    setHiddenCustomCategories([]);
    setShowAddUserModal(true);
  };

  const handleArchiveSupplier = async (supplierId, companyName) => {
    const confirmed = await confirmAction({
      title: 'Archive supplier?',
      text: `${companyName} will move to Settings > Archive. You can restore this supplier later.`,
      confirmText: 'Archive',
      cancelText: 'Cancel'
    });

    if (!confirmed) return;

    try {
      await supplierAPI.archive(supplierId);
      setSuppliers((current) => current.filter((supplier) => supplier._id !== supplierId));
      setSuccessMessage(`${companyName} has been archived successfully`);
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (error) {
      console.error('Error archiving supplier:', error);
      notify.error(error.response?.data?.message || 'Failed to archive supplier. Please try again.');
    } finally {
      closeFloatingActionMenu();
    }
  };

  const renderFloatingActionMenuShell = (children) => {
    if (!floatingActionMenu?.position || typeof document === 'undefined') return null;

    return createPortal(
      <div
        ref={floatingActionMenuRef}
        className="um-user-menu um-user-menu-portal"
        style={{
          top: `${floatingActionMenu.position.top}px`,
          left: `${floatingActionMenu.position.left}px`
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>,
      document.body
    );
  };

  const renderSupplierActionMenu = (supplier) => renderFloatingActionMenuShell(
    <>
      <div className="um-user-menu-header">
        <span className="um-user-menu-label">Quick Actions</span>
      </div>
      <button className="um-user-menu-item" onClick={() => handleViewDetails(supplier._id)}>
        <span className="um-user-menu-icon view"><ViewIcon /></span>
        <span className="um-user-menu-text">
          <strong>View Details</strong>
          <small>Inspect supplier information</small>
        </span>
      </button>
      <button className="um-user-menu-item" onClick={() => handleEditSupplier(supplier._id)}>
        <span className="um-user-menu-icon edit"><Edit size={14} /></span>
        <span className="um-user-menu-text">
          <strong>Edit Supplier</strong>
          <small>Update supplier details</small>
        </span>
      </button>
      <div className="um-user-menu-divider" />
      <button className={`um-user-menu-item ${supplier.status === 'Active' ? 'danger' : ''}`} onClick={() => handleDeactivateSupplier(supplier._id, supplier.company)}>
        <span className={`um-user-menu-icon ${supplier.status === 'Active' ? 'danger' : 'success'}`}>
          {supplier.status === 'Active' ? <UserX size={14} /> : <UserCheck size={14} />}
        </span>
        <span className="um-user-menu-text">
          <strong>{supplier.status === 'Active' ? 'Deactivate' : 'Activate'}</strong>
          <small>{supplier.status === 'Active' ? 'Disable this supplier' : 'Enable this supplier'}</small>
        </span>
      </button>
      <button className="um-user-menu-item danger" onClick={() => handleArchiveSupplier(supplier._id, supplier.company)}>
        <span className="um-user-menu-icon danger"><Archive size={14} /></span>
        <span className="um-user-menu-text">
          <strong>Archive Supplier</strong>
          <small>Move this supplier to archive</small>
        </span>
      </button>
    </>
  );

  const renderPoActionMenu = (po) => renderFloatingActionMenuShell(
    <>
      <div className="um-user-menu-header">
        <span className="um-user-menu-label">Quick Actions</span>
      </div>
      <button className="um-user-menu-item" onClick={() => { setSelectedPO(po); setShowViewPOModal(true); closeFloatingActionMenu(); }}>
        <span className="um-user-menu-icon view"><ViewIcon /></span>
        <span className="um-user-menu-text">
          <strong>View Details</strong>
          <small>Inspect purchase order details</small>
        </span>
      </button>
      {po.status !== 'Received' && po.status !== 'Cancelled' && (
        <button
          className="um-user-menu-item"
          onClick={() => {
            openReceivingForPO(po);
            closeFloatingActionMenu();
          }}
        >
          <span className="um-user-menu-icon success"><CircleCheck size={14} /></span>
          <span className="um-user-menu-text">
            <strong>Receive Remaining Items</strong>
            <small>Record the delivered quantities</small>
          </span>
        </button>
      )}
      {po.status !== 'Received' && po.status !== 'Cancelled' && (
        <button
          className="um-user-menu-item"
          onClick={async () => {
            const confirmed = await confirmAction({
              title: 'Cancel Purchase Order?',
              text: `Are you sure you want to cancel ${po.poNumber}?`,
              confirmText: 'Cancel PO',
              cancelText: 'Go Back'
            });
            if (confirmed) {
              try {
                await procurementAPI.updatePurchaseOrder(po._id, { status: 'Cancelled' });
                setPurchaseOrders((prev) => prev.map((p) => p._id === po._id ? { ...p, status: 'Cancelled' } : p));
                notify.success('Purchase order cancelled.');
              } catch (err) {
                console.error(err);
                notify.error('Failed to cancel PO.');
              }
            }
            closeFloatingActionMenu();
          }}
        >
          <span className="um-user-menu-icon danger"><Ban size={14} /></span>
          <span className="um-user-menu-text">
            <strong>Cancel PO</strong>
            <small>Stop processing this order</small>
          </span>
        </button>
      )}
      <div className="um-user-menu-divider"></div>
      <button
        className="um-user-menu-item danger"
        onClick={async () => {
          const swal = await import('sweetalert2');
          const result = await swal.default.fire({
            title: 'Archive purchase order?',
            text: `Archive ${po.poNumber}? It will be removed from the active list without changing inventory.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Archive',
            cancelButtonText: 'Cancel',
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
          });
          if (result.isConfirmed) {
            try {
              await procurementAPI.deletePurchaseOrder(po._id);
              setPurchaseOrders((prev) => prev.filter((p) => p._id !== po._id));
              swal.default.fire('Archived!', 'Purchase order has been archived.', 'success');
            } catch (err) {
              console.error(err);
              swal.default.fire('Failed', 'Failed to archive PO.', 'error');
            }
          }
          closeFloatingActionMenu();
        }}
      >
        <span className="um-user-menu-icon danger"><Trash2 size={14} /></span>
        <span className="um-user-menu-text">
          <strong>Archive PO</strong>
          <small>Remove this order from the active list</small>
        </span>
      </button>
    </>
  );

  const handleCloseModal = () => {
    setShowAddUserModal(false);
    setFormData({
      companyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      categories: [],
      customCategory: '',
      notes: '',
    });
    setHiddenCustomCategories([]);
  };

  const handleCloseEditModal = () => {
    setShowEditModal(false);
    setSelectedSupplier(null);
    setFormData({
      companyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      categories: [],
      customCategory: '',
      notes: '',
    });
    setHiddenCustomCategories([]);
  };

  const resetCreatePOForm = () => {
    setPoProductPage({ key: '', count: 10 });
    setPoPrefillNotice('');
    setPaymentArrangement('Pay Upon Receiving');
    setPoForm({ supplierId: '', supplier: '', expectedDelivery: '', notes: '', status: 'Pending' });
    setSelectedProducts([]);
    setProductQuantities({});
    setProductUnitCosts({});
    setPoStep(1);
    setPendingPOGroups([]);
    setPoPinnedProductIds([]);
    setProductSearchQuery('');
    setPoCategoryFilter('All categories');
    setPoProductSort({ key: 'name', direction: 'asc' });
    setShowSupplierDropdown(false);
    setSupplierSearchQuery('');
    setShowProductDropdown(false);
    setShowPoStatusDropdown(false);
    poRequestKeyRef.current = null;
  };

  async function handleCloseCreatePOModal() {
    if (isSavingPO) return;
    const hasUnsavedWork = Boolean(poForm.supplierId || poForm.expectedDelivery || poForm.notes.trim() || selectedProducts.length);
    if (hasUnsavedWork) {
      const discard = await confirmAction({
        title: 'Discard purchase order draft?',
        text: 'The supplier, selected products, quantities, and order details entered here will be lost.',
        confirmText: 'Discard draft',
        cancelText: 'Keep editing'
      });
      if (!discard) return;
    }
    setShowCreatePOModal(false);
    resetCreatePOForm();
  }

  const resetReceiveForm = () => {
    setRecordFullPayment(false);
    const currentTime = getCurrentReceiveTimeParts();
    setReceiveForm({ poId: '', poNumber: '', receivedDate: '', receivedBy: '', supplierDocumentReference: '', items: '', notes: '', receiveStatus: 'Received' });
    setReceiveHour(currentTime.hour);
    setReceiveMinute(currentTime.minute);
    setReceivePeriod(currentTime.period);
    setReceiveChecked({});
    setReceiveQuantities({});
    setShowReceiveModalPODropdown(false);
    setReceiveModalPOSearch('');
    setShowReceiveHourDropdown(false);
    setShowReceiveMinuteDropdown(false);
    setShowReceivePeriodDropdown(false);
    setShowReceiveStatusDropdown(false);
    receivingRequestKeyRef.current = null;
  };

  async function handleCloseReceiveModal() {
    if (isSavingReceiving) return;
    const hasUnsavedWork = Boolean(receiveForm.poId || receiveForm.receivedDate || receiveForm.receivedBy.trim() || receiveForm.notes.trim());
    if (hasUnsavedWork) {
      const discard = await confirmAction({
        title: 'Discard receiving details?',
        text: 'The selected purchase order, quantities, and receiving details entered here will be lost.',
        confirmText: 'Discard details',
        cancelText: 'Keep editing'
      });
      if (!discard) return;
    }
    setShowReceiveModal(false);
    resetReceiveForm();
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let nextValue = value;

    if (name === 'contactPerson') {
      nextValue = value.replace(/[^A-Za-z\s]/g, '');
    }

    if (name === 'phone') {
      nextValue = normalizePhilippineMobile(value);
    }

    if (name === 'leadTimeDays') {
      nextValue = value.replace(/\D/g, '');
    }

    const limitedValue = SUPPLIER_FIELD_LIMITS[name]
      ? nextValue.slice(0, SUPPLIER_FIELD_LIMITS[name])
      : nextValue;

    setFormData((prev) => ({
      ...prev,
      [name]: limitedValue,
    }));
  };

  const validateSupplierForm = () => {
    const trimmedCompanyName = formData.companyName.trim();
    const trimmedContactPerson = formData.contactPerson.trim();
    const trimmedEmail = formData.email.trim();
    const trimmedAddress = formData.address.trim();
    const trimmedNotes = formData.notes.trim();
    const leadTime = parseLeadTime(formData.leadTimeDays);
    const trimmedCustomCategory = formData.customCategory.trim();
    const categoriesForSave = getSupplierCategoriesForSave();

    if (!trimmedCompanyName) {
      notify.warning('Company name is required.');
      return false;
    }
    if (trimmedCompanyName.length > SUPPLIER_FIELD_LIMITS.companyName) {
      notify.warning('Company name must be 64 characters or less.');
      return false;
    }

    if (!trimmedContactPerson) {
      notify.warning('Contact person is required.');
      return false;
    }
    if (trimmedContactPerson.length > SUPPLIER_FIELD_LIMITS.contactPerson) {
      notify.warning('Contact person must be 64 characters or less.');
      return false;
    }
    if (!supplierContactPersonRegex.test(trimmedContactPerson)) {
      notify.warning('Contact person must contain letters and spaces only.');
      return false;
    }

    const trimmedPhone = formData.phone.trim();
    if (!trimmedPhone) {
      notify.warning('Phone is required.');
      return false;
    }
    if (!supplierPhoneRegex.test(trimmedPhone)) {
      notify.warning('Enter a valid Philippine mobile number: 10 digits starting with 9.');
      return false;
    }

    if (!trimmedEmail) {
      notify.warning('Email is required.');
      return false;
    }
    if (trimmedEmail.length > SUPPLIER_FIELD_LIMITS.email || !emailRegex.test(trimmedEmail)) {
      notify.warning('Please enter a valid email address.');
      return false;
    }

    if (trimmedAddress.length > SUPPLIER_FIELD_LIMITS.address) {
      notify.warning('Address must be 200 characters or less.');
      return false;
    }

    if (leadTime !== null && (leadTime < 1 || leadTime > 365)) {
      notify.warning('Lead time must be from 1 to 365 days, or left blank.');
      return false;
    }

    if (trimmedNotes.length > SUPPLIER_FIELD_LIMITS.notes) {
      notify.warning('Additional notes must be 500 characters or less.');
      return false;
    }

    if (formData.categories.includes(OTHER_CATEGORY_OPTION) && trimmedCustomCategory) {
      notify.warning('Click Add to include the other supplied category.');
      return false;
    }

    if (formData.categories.includes(OTHER_CATEGORY_OPTION) && !categoriesForSave.length) {
      notify.warning('Please specify and add the other supplied category.');
      return false;
    }

    if (!categoriesForSave.length) {
      notify.warning('Please select at least one category.');
      return false;
    }

    return true;
  };

  const handleCategoryChange = (category) => {
    setFormData((prev) => {
      const isSelected = prev.categories.includes(category);

      return {
        ...prev,
        categories: isSelected
          ? prev.categories.filter((c) => c !== category)
          : [...prev.categories, category],
        customCategory: category === OTHER_CATEGORY_OPTION && isSelected ? '' : prev.customCategory,
      };
    });
  };

  const handleAddCustomCategory = () => {
    const customCategory = formData.customCategory.trim();

    if (!customCategory) {
      notify.warning('Please enter a supplied category.');
      return;
    }

    const existingCategory = [...categoryOptions, ...customCategoryOptions].find(
      (category) => category.toLowerCase() === customCategory.toLowerCase()
    );
    const categoryToAdd = existingCategory || customCategory;

    setHiddenCustomCategories((prev) => prev.filter((category) => category !== categoryToAdd));
    setFormData((prev) => ({
      ...prev,
      categories: Array.from(new Set([
        ...prev.categories.filter((category) => category !== OTHER_CATEGORY_OPTION),
        categoryToAdd,
      ])),
      customCategory: '',
    }));
  };

  const handleDeleteCustomCategory = async (categoryToDelete) => {
    const affectedSuppliers = suppliers.filter((supplier) => (
      Array.isArray(supplier.categories) && supplier.categories.includes(categoryToDelete)
    ));
    const confirmed = await confirmAction({
      title: 'Delete category?',
      text: affectedSuppliers.length
        ? `Remove "${categoryToDelete}" from ${affectedSuppliers.length} supplier record(s)? This will stay deleted after refresh.`
        : `Remove "${categoryToDelete}" from this supplier dialog?`,
      confirmText: 'Delete',
      cancelText: 'Cancel'
    });

    if (!confirmed) return;

    const nextSuppliers = suppliers.map((supplier) => {
      if (!Array.isArray(supplier.categories) || !supplier.categories.includes(categoryToDelete)) {
        return supplier;
      }

      return {
        ...supplier,
        categories: supplier.categories.filter((category) => category !== categoryToDelete),
      };
    });

    try {
      if (affectedSuppliers.length) {
        await Promise.all(
          affectedSuppliers.map((supplier) => supplierAPI.update(supplier._id, {
            categories: supplier.categories.filter((category) => category !== categoryToDelete),
          }))
        );
      }

      setSuppliers(nextSuppliers);
      setSelectedSupplier((prev) => (
        prev?._id
          ? nextSuppliers.find((supplier) => supplier._id === prev._id) || prev
          : prev
      ));
      setHiddenCustomCategories((prev) => Array.from(new Set([...prev, categoryToDelete])));
      setFormData((prev) => ({
        ...prev,
        categories: prev.categories.filter((category) => category !== categoryToDelete),
        customCategory: prev.customCategory === categoryToDelete ? '' : prev.customCategory,
      }));
      notify.success(`"${categoryToDelete}" category has been deleted.`);
    } catch (error) {
      console.error('Error deleting supplier category:', error);
      notify.error('Failed to delete category. Please try again.');
    }
  };

  const getSupplierCategoriesForSave = () => {
    const baseCategories = formData.categories.filter((category) => category !== OTHER_CATEGORY_OPTION);

    return Array.from(new Set(baseCategories));
  };

  const getSupplierCreateErrorMessage = (error) => {
    const apiMessage = error?.response?.data?.message;
    const fieldErrors = error?.response?.data?.errors?.fieldErrors;
    const firstFieldError = fieldErrors && Object.values(fieldErrors).flat().find(Boolean);

    if (firstFieldError) {
      return firstFieldError;
    }

    if (apiMessage === 'Supplier email already exists') {
      return `Cannot add supplier. Email "${formData.email.trim()}" is already in use.`;
    }

    if (apiMessage === 'Supplier phone already exists') {
      return `Cannot add supplier. Phone number "${formData.phone.trim()}" is already in use.`;
    }

    return apiMessage || 'Failed to add supplier. Please try again.';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateSupplierForm()) {
      return;
    }

    const confirmed = await confirmAction({
      title: 'Add this supplier?',
      text: `Are you sure you want to add ${formData.companyName}?`,
      confirmText: 'Add Supplier',
      cancelText: 'Cancel'
    });

    if (!confirmed) return;

    try {
      const created = await supplierAPI.create({
        company: formData.companyName.trim(),
        contactPerson: formData.contactPerson.trim(),
        phone: formatPhilippineMobile(formData.phone),
        email: formData.email.trim(),
        address: formData.address.trim(),
        categories: getSupplierCategoriesForSave(),
        notes: formData.notes.trim(),
        leadTimeDays: parseLeadTime(formData.leadTimeDays),
        status: 'Active',
      });
      setSuppliers([created, ...suppliers]);
      setSuccessMessage(`${formData.companyName} has been added successfully`);
      handleCloseModal();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (error) {
      console.error('Error creating supplier:', error);
      notify.error(getSupplierCreateErrorMessage(error));
    }
  };

  const handleToggleProduct = (product) => {
    setSelectedProducts((prev) => {
      const exists = prev.find((p) => p._id === product._id);
      if (exists) {
        const updated = prev.filter((p) => p._id !== product._id);
        setProductQuantities((q) => {
          const newQ = { ...q };
          delete newQ[product._id];
          return newQ;
        });
        setProductUnitCosts((costs) => {
          const nextCosts = { ...costs };
          delete nextCosts[product._id];
          return nextCosts;
        });
        return updated;
      } else {
        setProductQuantities((q) => ({ ...q, [product._id]: 1 }));
        const selectedSupplier = suppliers.find((supplier) => supplier._id === poForm.supplierId);
        setProductUnitCosts((costs) => ({
          ...costs,
          [product._id]: getSupplierUnitCost(product, selectedSupplier)
        }));
        return [...prev, product];
      }
    });
  };

  const handleQuantityChange = (productId, value) => {
    if (value === '') {
      setProductQuantities((prev) => ({ ...prev, [productId]: '' }));
      return;
    }
    const qty = Math.min(Math.max(1, parseInt(value) || 1), 99999);
    setProductQuantities((prev) => ({ ...prev, [productId]: qty }));
  };

  // The PO quantity cell is a text field, so keep raw digits while the user types
  // and only clamp once there is something to clamp. Typing into an unselected
  // row selects it, mirroring what the plus button already does.
  const handlePOQuantityInput = (product, rawValue) => {
    const digits = String(rawValue).replace(/[^0-9]/g, '').slice(0, 5);
    const isSelected = selectedProducts.some((item) => item._id === product._id);

    if (digits === '') {
      if (isSelected) setProductQuantities((prev) => ({ ...prev, [product._id]: '' }));
      return;
    }

    const quantity = Math.min(Math.max(1, parseInt(digits, 10) || 1), 99999);

    if (!isSelected) {
      setSelectedProducts((prev) => (prev.some((item) => item._id === product._id) ? prev : [...prev, product]));
      setProductUnitCosts((costs) => ({
        ...costs,
        [product._id]: getSupplierUnitCost(product, suppliers.find((supplier) => supplier._id === poForm.supplierId))
      }));
    }

    setProductQuantities((prev) => ({ ...prev, [product._id]: quantity }));
  };

  // An emptied quantity field must not leave the row at "" when focus moves on.
  const handlePOQuantityBlur = (product) => {
    if (productQuantities[product._id] !== '') return;
    setProductQuantities((prev) => ({ ...prev, [product._id]: 1 }));
  };

  const getPOQuantityFieldValue = (product, isSelected) => {
    if (!isSelected) return '0';
    const raw = productQuantities[product._id];
    return raw === '' ? '' : String(getPOQuantity(raw));
  };

  const handleReceiveQtyInput = (item, rawValue) => {
    const digits = String(rawValue).replace(/[^0-9]/g, '').slice(0, 6);
    if (digits === '') {
      setReceiveQuantities((prev) => ({ ...prev, [item.productId]: '' }));
      return;
    }
    const quantity = Math.min(Math.max(1, parseInt(digits, 10) || 1), item.remainingQty);
    setReceiveQuantities((prev) => ({ ...prev, [item.productId]: quantity }));
  };

  const handleAdjustReceiveQty = (item, adjustment) => {
    setReceiveQuantities((prev) => {
      const current = Math.min(Math.max(1, Number(prev[item.productId]) || 1), item.remainingQty);
      return { ...prev, [item.productId]: Math.min(Math.max(1, current + adjustment), item.remainingQty) };
    });
  };

  const handleReceiveQtyBlur = (item) => {
    setReceiveQuantities((prev) => (
      prev[item.productId] === '' ? { ...prev, [item.productId]: 1 } : prev
    ));
  };

  const handleUnitCostChange = (productId, value) => {
    if (value === '') {
      setProductUnitCosts((prev) => ({ ...prev, [productId]: '' }));
      return;
    }
    const cost = Math.min(Math.max(0, Number(value) || 0), 99999999);
    setProductUnitCosts((prev) => ({ ...prev, [productId]: cost }));
  };

  const handleAdjustPOQuantity = (product, adjustment) => {
    const isSelected = selectedProducts.some((item) => item._id === product._id);
    const currentQuantity = isSelected ? getPOQuantity(productQuantities[product._id]) : 0;
    const nextQuantity = currentQuantity + adjustment;

    if (!isSelected && adjustment > 0) {
      handleToggleProduct(product);
      return;
    }
    if (!isSelected) return;
    if (nextQuantity <= 0) {
      handleToggleProduct(product);
      return;
    }
    handleQuantityChange(product._id, nextQuantity);
  };

  // PO status options
  const poStatusOptions = ['All', 'Open', 'Pending', 'Partial', 'Received', 'Cancelled'];

  // Get unique suppliers from POs for the filter
  const poSupplierNames = ['All', ...Array.from(new Set(purchaseOrders.map((po) => po.supplier).filter(Boolean)))];

  // Filter purchase orders based on filters
  const filteredPurchaseOrders = purchaseOrders.filter((po) => {
    if (poStatusFilter === 'Open' && !['Pending', 'Partial'].includes(po.status)) return false;
    if (!['All', 'Open'].includes(poStatusFilter) && po.status !== poStatusFilter) return false;
    if (poDashboardDateFilter === 'due-today' && (!po.expectedDelivery || new Date(po.expectedDelivery).toLocaleDateString('en-CA') !== todayDateString)) return false;
    if (poDashboardDateFilter === 'received-today' && new Date(po.updatedAt || po.receivedDate).toLocaleDateString('en-CA') !== todayDateString) return false;
    if (poSupplierFilter !== 'All' && po.supplier !== poSupplierFilter) return false;
    if (poSearchQuery) {
      const q = poSearchQuery.toLowerCase();
      return (
        (po.poNumber || '').toLowerCase().includes(q) ||
        (po.supplier || '').toLowerCase().includes(q) ||
        String(po.total).includes(q)
      );
    }
    return true;
  });
  const visiblePurchaseOrders = filteredPurchaseOrders.slice(0, visiblePurchaseOrderCount);
  const purchaseOrderFiltersActive = purchaseOrders.length > 0 && Boolean(
    poSearchQuery || poStatusFilter !== 'All' || poSupplierFilter !== 'All' || poDashboardDateFilter
  );
  const clearPurchaseOrderFilters = () => {
    setPoSearchInput('');
    setPoSearchQuery('');
    setPoStatusFilter('All');
    setPoSupplierFilter('All');
    setPoDashboardDateFilter('');
  };

  // Receive modal - filter POs
  const filteredReceiveModalPOs = purchaseOrders.filter((po) => {
    if (!receiveModalPOSearch) return true;
    const q = receiveModalPOSearch.toLowerCase();
    return (po.poNumber || '').toLowerCase().includes(q) || (po.supplier || '').toLowerCase().includes(q);
  });

  // Filter receiving history
  const filteredReceivingHistory = receivingHistory.filter((row) => {
    // Same rule as the Dashboard alert: only receipts of orders that still have items outstanding.
    if (receivingDashboardFilter === 'discrepancy' && !(
      row.hasDiscrepancy
      || ((purchaseOrders || []).some((order) => order.poNumber === row.poNumber && order.status === 'Partial')
        && row.receivedItems?.some((item) => Number(item.orderedQty || 0) > 0 && Number(item.receivedQty || 0) !== Number(item.orderedQty)))
    )) return false;
    if (receivingDashboardFilter === 'completed-today' && new Date(row.receivedDate || row.createdAt).toLocaleDateString('en-CA') !== todayDateString) return false;
    const search = receiveSearchQuery.toLowerCase();
    return (
      row.poNumber?.toLowerCase().includes(search) ||
      row.receivedBy?.toLowerCase().includes(search) ||
      row.notes?.toLowerCase().includes(search)
    );
  });
  const visibleReceivingHistory = filteredReceivingHistory.slice(0, visibleReceivingCount);
  const receivingFiltersActive = receivingHistory.length > 0 && Boolean(receiveSearchQuery || receivingDashboardFilter);
  const clearReceivingFilters = () => {
    setReceiveSearchInput('');
    setReceiveSearchQuery('');
    setReceivingDashboardFilter('');
  };
  useEffect(() => {
    setVisibleSupplierCount(10);
  }, [searchQuery]);

  useEffect(() => {
    setVisiblePurchaseOrderCount(10);
  }, [poSearchQuery, poStatusFilter, poSupplierFilter]);

  useEffect(() => {
    setVisibleReceivingCount(10);
  }, [receiveSearchQuery]);

  const downloadCsv = (filename, headers, rows) => {
    const csvContent = [headers, ...rows]
      .map((row) => csvRows([row]))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handleExportActiveTab = () => {
    const stamp = new Date().toISOString().slice(0, 10);

    if (activeTab === 'suppliers') {
      if (!filteredSuppliers.length) {
        notify.info('No suppliers to export.');
        return;
      }

      const rows = filteredSuppliers.map((supplier) => [
        supplier.company || '',
        supplier.contactPerson || '',
        supplier.phone || '',
        supplier.email || '',
        (supplier.categories || []).join(', '),
        supplier.status || ''
      ]);

      downloadCsv(
        `suppliers-${stamp}.csv`,
        ['Company', 'Contact Person', 'Phone', 'Email', 'Categories', 'Status'],
        rows
      );
      notify.success(`Exported ${filteredSuppliers.length} supplier${filteredSuppliers.length === 1 ? '' : 's'}.`);
      return;
    }

    if (activeTab === 'purchase') {
      if (!filteredPurchaseOrders.length) {
        notify.info('No purchase orders to export.');
        return;
      }

      const rows = filteredPurchaseOrders.map((po) => [
        po.poNumber || po.id || '',
        po.supplier || '',
        po.items || po.itemDetails?.length || 0,
        Number(po.total || 0).toFixed(2),
        po.expectedDelivery ? new Date(po.expectedDelivery).toLocaleDateString('en-CA') : '',
        po.status || ''
      ]);

      downloadCsv(
        `purchase-orders-${stamp}.csv`,
        ['PO Number', 'Supplier', 'Items', 'Total', 'Expected Delivery', 'Status'],
        rows
      );
      notify.success(`Exported ${filteredPurchaseOrders.length} purchase order${filteredPurchaseOrders.length === 1 ? '' : 's'}.`);
      return;
    }

    if (!filteredReceivingHistory.length) {
      notify.info('No receiving history to export.');
      return;
    }

    const rows = filteredReceivingHistory.map((row) => [
      row.poNumber || row.id || '',
      row.receivedDate ? formatReceivingDateTime(row.receivedDate) : '',
      row.receivedBy || '',
      row.receivedItems?.map((item) => `${item.productName} x${item.quantity}`).join('; ') || '',
      row.notes || ''
    ]);

    downloadCsv(
      `receiving-history-${stamp}.csv`,
      ['PO Number', 'Received Date', 'Received By', 'Items Received', 'Notes'],
      rows
    );
    notify.success(`Exported ${filteredReceivingHistory.length} receiving record${filteredReceivingHistory.length === 1 ? '' : 's'}.`);
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <>
        <button
          className="stock-action-btn export-btn supply-header-export owner-export-icon-btn"
          type="button"
          onClick={handleExportActiveTab}
          aria-label="Export current list"
          title="Export current list"
        >
          <Upload size={18} />
        </button>
        {activeTab === 'suppliers' && (
          <button className="um-add-btn supply-header-primary owner-header-primary" onClick={handleOpenModal} type="button">
            <span className="owner-header-primary__icon" aria-hidden="true"><UsersRound size={18} /></span>
            <span className="owner-header-primary__label">Add Supplier</span>
          </button>
        )}
        {activeTab === 'purchase' && !showCreatePOModal && (
          <button className="um-add-btn supply-header-primary owner-header-primary" type="button" onClick={() => setShowCreatePOModal(true)}>
            <span className="owner-header-primary__icon" aria-hidden="true"><FilePlus2 size={18} /></span>
            <span className="owner-header-primary__label">Create PO</span>
          </button>
        )}
        {activeTab === 'receiving' && (
          <button className="um-add-btn supply-header-primary owner-header-primary" type="button" onClick={() => setShowReceiveModal(true)}>
            <span className="owner-header-primary__icon" aria-hidden="true"><PackageCheck size={18} /></span>
            <span className="owner-header-primary__label">Receive Items</span>
          </button>
        )}
      </>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    setHeaderActions,
    showCreatePOModal,
    activeTab,
    suppliers,
    purchaseOrders,
    receivingHistory,
    searchQuery,
    poSearchQuery,
    receiveSearchQuery,
    poStatusFilter,
    poSupplierFilter
  ]);

  const selectedSupplierObj = suppliers.find((s) => s._id === poForm.supplierId);

  const supplierProducts = selectedSupplierObj ? products.filter((product) => (
    getProductSupplierAssociation(product, selectedSupplierObj)
  )) : selectedProducts;
  const poCategoryOptions = [
    'All categories',
    ...Array.from(new Set(supplierProducts.map((product) => product.category).filter(Boolean))).sort()
  ];
  const filteredProducts = supplierProducts.filter((p) => {
    if (poCategoryFilter !== 'All categories' && p.category !== poCategoryFilter) return false;
    return (
      p.name?.toLowerCase().includes(productSearchQuery.toLowerCase()) ||
      p.sku?.toLowerCase().includes(productSearchQuery.toLowerCase()) ||
      p.category?.toLowerCase().includes(productSearchQuery.toLowerCase())
    );
  });
  const sortedPOProducts = [...filteredProducts].sort((a, b) => {
    // Preselected products come first; the chosen sort applies within each group.
    const pinned = Number(poPinnedProductIds.includes(b._id)) - Number(poPinnedProductIds.includes(a._id));
    if (pinned) return pinned;
    const getSortValue = (product) => {
      if (poProductSort.key === 'stock') return Number(product.stock) || 0;
      if (poProductSort.key === 'cost') return getSupplierUnitCost(product, selectedSupplierObj);
      return String(product[poProductSort.key] || '').toLowerCase();
    };
    const left = getSortValue(a);
    const right = getSortValue(b);
    const comparison = typeof left === 'number' ? left - right : left.localeCompare(right);
    return poProductSort.direction === 'asc' ? comparison : -comparison;
  });
  const poProductPageKey = JSON.stringify([poForm.supplierId, productSearchQuery, poCategoryFilter, poProductSort]);
  const poProductLimit = poProductPage.key === poProductPageKey ? poProductPage.count : 10;
  const displayedPOProducts = sortedPOProducts.slice(0, poProductLimit);
  const handlePOProductSort = (key) => {
    setPoProductSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const allVisiblePOProductsSelected = displayedPOProducts.length > 0
    && displayedPOProducts.every((product) => selectedProducts.some((item) => item._id === product._id));
  const handleClearPOSelection = () => {
    setSelectedProducts([]);
    setProductQuantities({});
    setProductUnitCosts({});
  };

  const handleToggleAllPOProducts = () => {
    const visibleIds = new Set(displayedPOProducts.map((product) => product._id));
    if (allVisiblePOProductsSelected) {
      setSelectedProducts((current) => current.filter((product) => !visibleIds.has(product._id)));
      setProductQuantities((current) => Object.fromEntries(
        Object.entries(current).filter(([productId]) => !visibleIds.has(productId))
      ));
      setProductUnitCosts((current) => Object.fromEntries(
        Object.entries(current).filter(([productId]) => !visibleIds.has(productId))
      ));
      return;
    }
    const additions = displayedPOProducts.filter((product) => (
      !selectedProducts.some((item) => item._id === product._id)
    ));
    setSelectedProducts((current) => [...current, ...additions]);
    setProductQuantities((current) => ({
      ...current,
      ...Object.fromEntries(additions.map((product) => [product._id, 1]))
    }));
    setProductUnitCosts((current) => ({
      ...current,
      ...Object.fromEntries(additions.map((product) => [product._id, getSupplierUnitCost(product, selectedSupplierObj)]))
    }));
  };

  const filteredSupplierOptions = suppliers.filter((s) => {
    if (s.status !== 'Active') return false;
    if (!supplierSearchQuery) return true;
    return s.company?.toLowerCase().includes(supplierSearchQuery.toLowerCase());
  });

  const handleSelectSupplier = async (supplier) => {
    if (!supplier || supplier._id === poForm.supplierId) {
      setShowSupplierDropdown(false);
      return;
    }
    if (poForm.supplierId && selectedProducts.length > 0) {
      const confirmed = await confirmAction({
        title: 'Change supplier?',
        text: 'Changing the supplier will clear the products already selected for this purchase order.',
        confirmText: 'Change supplier',
        cancelText: 'Keep current supplier'
      });
      if (!confirmed) return;
    }
    const compatibleProducts = poForm.supplierId
      ? []
      : selectedProducts.filter((product) => getProductSupplierAssociation(product, supplier));
    setPoForm((prev) => ({ ...prev, supplierId: supplier._id, supplier: supplier.company }));
    setShowSupplierDropdown(false);
    setSupplierSearchQuery('');
    setSelectedProducts(compatibleProducts);
    setProductQuantities((quantities) => Object.fromEntries(
      compatibleProducts.map((product) => [product._id, getPOQuantity(quantities[product._id])])
    ));
    setProductUnitCosts(Object.fromEntries(
      compatibleProducts.map((product) => [product._id, getSupplierUnitCost(product, supplier)])
    ));
    setProductSearchQuery('');
    setPoCategoryFilter('All categories');
  };

  const handlePONext = () => {
    if (poStep === 1) {
      if (!selectedSupplierObj) {
        notify.warning('Please select a supplier.');
        return;
      }
      if (selectedProducts.length === 0) {
        notify.warning('Please select at least one product.');
        return;
      }
    }
    if (poStep === 2) {
      const missingCost = selectedProducts.some((product) => (
        getPOUnitCost(product, selectedSupplierObj, productUnitCosts) <= 0
      ));
      if (missingCost) {
        notify.warning('Enter a valid purchase cost for every selected product.');
        return;
      }
      if (!poForm.expectedDelivery) {
        notify.warning('Please set the expected delivery date.');
        return;
      }
      if (poForm.expectedDelivery < todayDateString) {
        notify.warning('Expected delivery date cannot be earlier than today.');
        return;
      }
    }
    setPoStep((step) => Math.min(2, step + 1));
  };

  const handleCreatePO = async (e) => {
    e.preventDefault();
    if (poSubmissionInFlightRef.current) return;
    if (!poForm.supplier) {
      notify.warning('Please select a supplier.');
      return;
    }
    if (selectedProducts.length === 0) {
      notify.warning('Please select at least one product.');
      return;
    }
    const itemDetails = selectedProducts.map((p) => ({
      productId: p._id,
      productName: p.name,
      sku: p.sku || '',
      quantity: getPOQuantity(productQuantities[p._id]),
      unitCost: getPOUnitCost(p, selectedSupplierObj, productUnitCosts)
    }));
    const totalItems = itemDetails.reduce((sum, d) => sum + d.quantity, 0);
    const productsWithoutCost = itemDetails.filter((item) => item.unitCost <= 0);
    if (productsWithoutCost.length > 0 || calculatedPOTotal <= 0) {
      const names = productsWithoutCost.map((item) => item.productName).join(', ');
      notify.warning(`Add a valid supplier purchase cost for: ${names || 'the selected products'}.`);
      return;
    }
    if (!poForm.expectedDelivery) {
      notify.warning('Please set the expected delivery date.');
      return;
    }
    if (poForm.expectedDelivery < todayDateString) {
      notify.warning('Expected delivery date cannot be earlier than today.');
      return;
    }
    const totalAmount = calculatedPOTotal;

    const confirmed = await confirmAction({
      title: 'Create Purchase Order?',
      text: `Create PO for ${poForm.supplier} with ${selectedProducts.length} product(s) and total of ₱${totalAmount.toLocaleString()}?${paymentArrangement === 'Pay Now' ? ' The full amount will be recorded as Cash Out.' : ' No payment will be recorded.'}`,
      confirmText: 'Create PO',
      cancelText: 'Cancel'
    });
    if (!confirmed) return;

    try {
      poSubmissionInFlightRef.current = true;
      setIsSavingPO(true);
      poRequestKeyRef.current ||= createRequestKey('po');
      const created = await procurementAPI.createPurchaseOrder({
        clientRequestId: poRequestKeyRef.current,
        supplier: poForm.supplier,
        supplierId: poForm.supplierId,
        paymentArrangement,
        items: totalItems,
        total: totalAmount,
        itemDetails,
        expectedDelivery: poForm.expectedDelivery || undefined,
        notes: poForm.notes || undefined,
        status: 'Pending'
      });
      poRequestKeyRef.current = null;
      setPurchaseOrders((prev) => [created, ...prev]);
      const [nextGroup, ...remainingGroups] = pendingPOGroups;
      if (nextGroup) {
        setPaymentArrangement('Pay Upon Receiving');
        setPoForm({ supplierId: nextGroup.supplier?._id || '', supplier: nextGroup.supplier?.company || '', expectedDelivery: '', notes: '', status: 'Pending' });
        setSelectedProducts(nextGroup.entries.map((entry) => entry.product));
        setProductQuantities(Object.fromEntries(nextGroup.entries.map((entry) => [entry.product._id, entry.quantity])));
        setProductUnitCosts(nextGroup.supplier
          ? Object.fromEntries(nextGroup.entries.map((entry) => [entry.product._id, getSupplierUnitCost(entry.product, nextGroup.supplier)]))
          : {});
        setPendingPOGroups(remainingGroups);
        setPoPinnedProductIds(nextGroup.entries.map((entry) => entry.product._id));
        setProductSearchQuery('');
        setPoStep(1);
        setShowProductDropdown(false);
        notify.success('Purchase order created. Next draft is ready.');
      } else {
        setShowCreatePOModal(false);
        resetCreatePOForm();
        notify.success('Purchase order created successfully.');
      }
    } catch (error) {
      console.error('Error creating purchase order:', error);
      notify.error(getErrorMessage(error, 'The purchase order could not be created. Your draft is still here; review it and try again.'));
    } finally {
      poSubmissionInFlightRef.current = false;
      setIsSavingPO(false);
    }
  };

  const handleReceive = async (e) => {
    e.preventDefault();
    if (receivingSubmissionInFlightRef.current) return;
    const receivedDateTime = buildReceiveDateTime();

    if (!receiveForm.poId) {
      notify.warning('Please select a purchase order.');
      return;
    }
    if (!receiveForm.receivedDate) {
      notify.warning('Please enter the received date.');
      return;
    }
    if (!receiveHour || !receiveMinute || !receivePeriod) {
      notify.warning('Please complete the received time.');
      return;
    }
    if (!receivedDateTime || new Date(receivedDateTime).getTime() > Date.now()) {
      notify.warning('Received date and time cannot be in the future.');
      return;
    }
    if (!receivingMinDate) {
      notify.warning('Purchase order creation time is unavailable. Refresh the purchase orders and try again.');
      return;
    }
    if (new Date(receivedDateTime) < receivingOrderCreatedAt) {
      notify.warning(`Received date and time cannot be earlier than PO creation (${receivingOrderCreatedAt.toLocaleString()}).`);
      return;
    }
    if (!receiverFullName) {
      notify.warning('Your full name is unavailable. Refresh your profile or update your full name in Settings before receiving.');
      return;
    }
    if (receiveForm.notes.trim().length > 200) {
      notify.warning('Notes must be 200 characters or less.');
      return;
    }

    const po = purchaseOrders.find((p) => p._id === receiveForm.poId);
    const poItems = po?.itemDetails || [];

    // Build receivedItems from checked items
    const receivedItems = poItems
      .filter((item) => receiveChecked[item.productId])
      .map((item) => ({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku || '',
        orderedQty: item.quantity,
        receivedQty: Number(receiveQuantities[item.productId])
      }));

    if (receivedItems.length === 0) {
      notify.warning('Please select at least one item to receive.');
      return;
    }

    if (receivedItems.some((item) => !Number.isInteger(item.receivedQty) || item.receivedQty <= 0)) {
      notify.warning('Enter a positive whole received quantity for each selected item.');
      return;
    }

    const totalReceivedItems = receivedItems.reduce((sum, i) => sum + i.receivedQty, 0);

    const confirmed = await confirmAction({
      title: 'Receive Items?',
      text: `Confirm receiving ${receivedItems.length} product(s) (${totalReceivedItems} total items) for ${po?.poNumber || 'this PO'} from ${po?.supplier || 'supplier'}? Stock will be updated.${recordFullPayment ? ` Full PO cash payment of PHP ${Number(po.total).toLocaleString()} will also be recorded.` : ''}`,
      confirmText: 'Receive',
      cancelText: 'Cancel'
    });
    if (!confirmed) return;

    try {
      receivingSubmissionInFlightRef.current = true;
      setIsSavingReceiving(true);
      receivingRequestKeyRef.current ||= createRequestKey('receiving');
      const receivingResult = await procurementAPI.createReceiving({
        clientRequestId: receivingRequestKeyRef.current,
        poNumber: receiveForm.poNumber,
        recordFullPayment,
        receivedDate: receivedDateTime,
        items: totalReceivedItems,
        receivedItems,
        supplierDocumentReference: receiveForm.supplierDocumentReference.trim(),
        notes: receiveForm.notes.trim()
      });
      const created = receivingResult.receiving;
      setReceivingHistory((prev) => [created, ...prev]);
      setPurchaseOrders((prev) => prev.map((p) => (
        p._id === receiveForm.poId ? { ...p, ...receivingResult.purchaseOrder } : p
      )));

      // Refresh products to reflect updated stock
      try {
        const updatedProducts = await productAPI.getAll();
        setProducts(updatedProducts.filter((p) => !p.archived));
      } catch (err) {
        console.warn('Could not refresh products:', err);
      }

      setShowReceiveModal(false);
      resetReceiveForm();
      notify.success(`${created.poNumber}: items received by ${created.receivedBy}.${recordFullPayment && receivingResult.purchaseOrder?.paymentStatus === 'Paid' ? ' Full cash payment recorded.' : ''}`);
    } catch (error) {
      console.error('Error receiving items:', error);
      notify.error(getErrorMessage(error, 'Receiving could not be recorded. Inventory was not changed; refresh the PO and try again.'));
      if ([404, 409].includes(error.response?.status)) loadWorkspace();
    } finally {
      receivingSubmissionInFlightRef.current = false;
      setIsSavingReceiving(false);
    }
  };

  const openReceivingForPO = (po) => {
    const previouslyReceived = {};
    receivingHistory
      .filter((receipt) => receipt.poNumber === po.poNumber)
      .forEach((receipt) => receipt.receivedItems?.forEach((item) => {
        previouslyReceived[item.productId] = (previouslyReceived[item.productId] || 0) + Number(item.receivedQty || 0);
      }));

    const checked = {};
    const quantities = {};
    (po.itemDetails || []).forEach((item) => {
      const remaining = Math.max(0, Number(item.quantity) - (previouslyReceived[item.productId] || 0));
      checked[item.productId] = remaining > 0;
      quantities[item.productId] = remaining;
    });
    setRecordFullPayment(false);
    setReceiveForm((prev) => ({ ...prev, poId: po._id, poNumber: po.poNumber }));
    setReceiveChecked(checked);
    setReceiveQuantities(quantities);
    setActiveTab('receiving');
    setShowReceiveModal(true);
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();

    if (!validateSupplierForm()) {
      return;
    }

    if (selectedSupplier) {
      const updateSupplier = async () => {
        try {
          const updated = await supplierAPI.update(selectedSupplier._id, {
            company: formData.companyName.trim(),
            contactPerson: formData.contactPerson.trim(),
            phone: formatPhilippineMobile(formData.phone),
            email: formData.email.trim(),
            address: formData.address.trim(),
            categories: getSupplierCategoriesForSave(),
            notes: formData.notes.trim(),
            leadTimeDays: parseLeadTime(formData.leadTimeDays),
          });

          setSuppliers(suppliers.map(s =>
            s._id === selectedSupplier._id
              ? { ...s, ...updated }
              : s
          ));
          setSuccessMessage(`${formData.companyName} has been updated successfully`);
          handleCloseEditModal();
          setTimeout(() => setSuccessMessage(''), 3000);
        } catch (error) {
          console.error('Error updating supplier:', error);
          notify.error('Failed to update supplier. Please try again.');
        }
      };

      updateSupplier();
    }
  };

  return (
    <div className="supplier-management-page">
      {/* Success Message */}
      {successMessage && (
        <div className="success-message-banner">
          <Check size={18} />
          {successMessage}
        </div>
      )}

      {/* Tabs */}
      <div className="sp-tabs">
        <button
          type="button"
          className={`sp-tab ${activeTab === 'suppliers' ? 'active' : ''}`}
          onClick={() => setActiveTab('suppliers')}
        >
          Supplier Management
        </button>
        <button
          type="button"
          className={`sp-tab ${activeTab === 'purchase' ? 'active' : ''}`}
          onClick={() => setActiveTab('purchase')}
        >
          Purchase Orders
        </button>
        <button
          type="button"
          className={`sp-tab ${activeTab === 'receiving' ? 'active' : ''}`}
          onClick={() => setActiveTab('receiving')}
        >
          Receiving
        </button>
      </div>

      {loadError && (
        <SystemState
          state="error"
          compact
          title="Some procurement data could not be loaded"
          message={loadError}
          actionLabel="Retry loading"
          onAction={loadWorkspace}
        />
      )}

      {activeTab === 'suppliers' && (
        <>
          {/* Stats Cards */}
          <div className="st-stats-row supplier-stats-row">
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-blue">
                <Building2 size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Total Suppliers</span>
                <span className="st-stat-value">{stats.total}</span>
              </div>
            </div>
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-green">
                <UserCheck size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Active</span>
                <span className="st-stat-value">{stats.active}</span>
              </div>
            </div>
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-amber">
                <UserX size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Inactive</span>
                <span className="st-stat-value">{stats.inactive}</span>
              </div>
            </div>
          </div>

          {/* Suppliers Table */}
          <div className="st-table-card">
            {/* Controls bar */}
            <div className="st-table-header">
              <div className="st-table-header-left">
                <h2 className="st-table-title">All Suppliers</h2>
                <span className="st-table-count">{filteredSuppliers.length}</span>
              </div>
              <div className="po-table-controls">
                <div className="search-wrapper">
                  <Search size={18} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search by name, contact or email..."
                    className="search-input"
                    value={searchInput}
                    onChange={(e) => setSearchInput(sanitizeSearchInput(e.target.value))}
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                  {searchInput && (
                    <button className="clear-btn" onClick={() => { setSearchInput(''); setSearchQuery(''); }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isLoading ? (
              <LoadingSkeleton rows={6} label="Loading suppliers" />
            ) : filteredSuppliers.length === 0 ? (
              <SystemState
                state="empty"
                icon={Building2}
                title={suppliers.length ? 'No suppliers match this search' : 'No suppliers yet'}
                message={suppliers.length ? 'Clear the search to see every supplier.' : 'Add the first supplier to start purchase orders and receiving.'}
                actionLabel={suppliers.length ? 'Clear search' : 'Add supplier'}
                onAction={suppliers.length ? () => { setSearchInput(''); setSearchQuery(''); } : handleOpenModal}
                actionIcon={suppliers.length ? X : Plus}
              />
            ) : (
              <div>
                <div className="st-table-scroll">
                  <table className="st-table">
                  <thead>
                    <tr>
                      <th>Supplier</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Categories</th>
                      <th>Status</th>
                      <th className="st-th-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSuppliers.map((supplier) => (
                      <tr key={supplier._id} className="st-row">
                        <td>
                          <div className="st-supplier-cell">
                            <div className="st-supplier-avatar">
                              {supplier.company?.charAt(0)?.toUpperCase() || 'S'}
                            </div>
                            <div className="st-supplier-info">
                              <span className="st-supplier-company">{supplier.company}</span>
                              <span className="st-supplier-contact">{supplier.contactPerson}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="st-cell-with-icon">
                            <Phone size={14} className="st-cell-icon" />
                            <span>{supplier.phone}</span>
                          </div>
                        </td>
                        <td>
                          <div className="st-cell-with-icon">
                            <Mail size={14} className="st-cell-icon" />
                            <span className="st-email">{supplier.email}</span>
                          </div>
                        </td>
                        <td>
                          <div className="st-categories">
                            {(() => {
                              const supplierCategories = Array.isArray(supplier.categories)
                                ? supplier.categories.map((cat) => String(cat || '').trim()).filter(Boolean)
                                : [];

                              if (supplierCategories.length === 0) {
                                return <span className="st-category-empty">N/A</span>;
                              }

                              return (
                                <>
                                  {supplierCategories.slice(0, 2).map((cat, index) => (
                                    <span key={index} className="st-category-tag">{cat}</span>
                                  ))}
                                  {supplierCategories.length > 2 && (
                                    <span className="st-category-more">+{supplierCategories.length - 2}</span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </td>
                        <td>
                          <span className={`st-status-pill ${supplier.status.toLowerCase()}`}>
                            <span className="st-status-dot"></span>
                            {supplier.status}
                          </span>
                        </td>
                      <td>
                        <div style={{ position: 'relative' }} ref={el => supplierMenuRefs.current[supplier._id] = el}>
                          <button
                            type="button"
                            className={`um-more-btn ${activeMenu === supplier._id ? 'active' : ''}`}
                            aria-haspopup="menu"
                            aria-expanded={activeMenu === supplier._id}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleSupplierActionMenu(supplier._id, event.currentTarget);
                            }}
                          >
                            <MoreHorizontal size={20} />
                          </button>
                          {activeMenu === supplier._id && renderSupplierActionMenu(supplier)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                  </table>
                </div>
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing {visibleSuppliers.length} of {filteredSuppliers.length} suppliers
                </span>
                {visibleSuppliers.length < filteredSuppliers.length && (
                  <div className="st-pagination-controls">
                    <button type="button" className="st-page-btn" onClick={() => setVisibleSupplierCount((count) => count + 10)}>
                      See More
                    </button>
                    <button type="button" className="st-page-btn" onClick={() => setVisibleSupplierCount(filteredSuppliers.length)}>
                      Show All
                    </button>
                  </div>
                )}
              </div>
              </div>
            )}
          </div>

        </>
      )}

      {activeTab === 'purchase' && !showCreatePOModal && (isLoading ? (
        <LoadingSkeleton rows={8} label="Loading purchase orders" />
      ) : (
        <>
          {/* PO Stats Cards */}
          <div className="st-stats-row">
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-amber">
                <Clock size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Pending</span>
                <span className="st-stat-value">{poStats.pending}</span>
              </div>
            </div>
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-blue">
                <Truck size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Partial</span>
                <span className="st-stat-value">{poStats.partial}</span>
              </div>
            </div>
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-green">
                <CircleCheck size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Received</span>
                <span className="st-stat-value">{poStats.received}</span>
              </div>
            </div>
            <div className="summary-metric-card st-stat-card">
              <div className="st-stat-icon-wrap st-stat-red">
                <Ban size={20} />
              </div>
              <div className="st-stat-info">
                <span className="st-stat-label">Cancelled</span>
                <span className="st-stat-value">{poStats.cancelled}</span>
              </div>
            </div>
          </div>

          <section className="live-po-watch" aria-label="Live Purchase Order Watch">
            <div className="live-po-watch-header"><div><h2><AlertCircle size={20} /> Live Purchase Order Watch <span>{watchedOrders.length} require attention</span></h2><p>Delayed, pending, partially received or unpaid orders. Refreshes every 30 seconds while this tab is open.</p></div><button type="button" onClick={() => { clearPurchaseOrderFilters(); poTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>View All Purchase Orders <ArrowRight size={14} /></button></div>
            {(ordersRead.refreshing || receivingsRead.refreshing) && <InlineLoader label="Updating purchase order watch" />}
            <div className="live-po-watch-scroll"><table><thead><tr>{['PO Number', 'Supplier', 'Order Date', 'Expected Date', 'Receiving Status', 'Payment Status', 'Amount', 'Progress / Remaining', 'Days', 'Actions'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{watchedOrders.slice(0, watchLimit).map((po) => <tr key={po._id}>
              <td><strong>{po.poNumber}</strong></td><td>{po.supplier}</td><td>{po.createdAt ? new Date(po.createdAt).toLocaleDateString() : 'Not recorded'}</td><td>{po.expectedDelivery ? new Date(po.expectedDelivery).toLocaleDateString() : 'Not set'}</td>
              <td><span className={`st-status-pill po-status-${po.status.toLowerCase()}`} title={po.status === 'Partial' ? 'Partially Received' : po.status} aria-label={po.status === 'Partial' ? 'Partially Received' : po.status}>{po.status}</span></td><td><span className={`live-po-payment ${po.paymentStatus === 'Paid' ? 'paid' : ''}`}>{po.paymentStatus || 'Unpaid'}</span></td><td>PHP {formatPOMoney(po.total)}</td>
              <td>{po.progress === null ? 'Not recorded' : <><progress max="100" value={po.progress} aria-label={`${po.poNumber} receiving progress`} /><small>{po.progress}% / {po.remaining} units remaining</small></>}</td>
              <td className={po.overdue ? 'live-po-overdue' : ''}>{po.overdue ? `${po.overdue} days overdue` : po.open && po.daysUntil !== null ? po.daysUntil === 0 ? 'Due today' : `Due in ${po.daysUntil} days` : po.open ? `${po.daysPending ?? '-'} days pending` : 'Awaiting payment'}</td>
              <td>
                <ActionMenuButton
                  expanded={poActionMenu === `watch:${po._id}`}
                  label={`Actions for ${po.poNumber || 'purchase order'}`}
                  onClick={(event) => togglePoActionMenu(`watch:${po._id}`, event.currentTarget)}
                />
                {poActionMenu === `watch:${po._id}` && renderFloatingActionMenuShell(
                  <>
                    <div className="um-user-menu-header"><span className="um-user-menu-label">Quick Actions</span></div>
                    <button type="button" className="um-user-menu-item" onClick={() => { closeFloatingActionMenu(); setSelectedPO(po); setShowViewPOModal(true); }}>
                      <span className="um-user-menu-icon view"><ViewIcon /></span>
                      <span className="um-user-menu-text"><strong>View PO</strong><small>Inspect purchase order details</small></span>
                    </button>
                    {po.open && <button type="button" className="um-user-menu-item" onClick={() => { closeFloatingActionMenu(); openReceivingForPO(po); }}>
                      <span className="um-user-menu-icon success"><CircleCheck size={16} /></span>
                      <span className="um-user-menu-text"><strong>Receive Items</strong><small>Record the delivered quantities</small></span>
                    </button>}
                    {po.paymentStatus !== 'Paid' && <button type="button" className="um-user-menu-item" onClick={() => { closeFloatingActionMenu(); setWatchPayment(po); }}>
                      <span className="um-user-menu-icon edit"><DollarSign size={16} /></span>
                      <span className="um-user-menu-text"><strong>Process Payment</strong><small>Record payment for this order</small></span>
                    </button>}
                  </>
                )}
              </td>
            </tr>)}</tbody></table></div>
            {!watchedOrders.length && <SystemState state="empty" compact title="No purchase orders require attention" message="There are no active orders awaiting receiving or payment." />}
            {watchedOrders.length > watchLimit && <button className="live-po-more" onClick={() => setWatchLimit((limit) => limit + 5)}>Show more orders</button>}
          </section>
          {/* PO Table */}
          <div className="st-table-card" ref={poTableRef}>
            <div className="st-table-header">
              <div className="st-table-header-left">
                <h2 className="st-table-title">All Purchase Orders</h2>
                <span className="st-table-count">{filteredPurchaseOrders.length}</span>
              </div>
              <div className="po-table-controls">
                {/* Search */}
                <div className="search-wrapper">
                  <Search size={18} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search PO number, supplier..."
                    className="search-input"
                    value={poSearchInput}
                    onChange={(e) => setPoSearchInput(sanitizeSearchInput(e.target.value))}
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                  {poSearchInput && (
                    <button className="clear-btn" onClick={() => { setPoSearchInput(''); setPoSearchQuery(''); }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
                {/* Status Filter */}
                <div className="filter-dropdown-container po-filter-picker" ref={poStatusFilterRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn po-filter-btn ${poStatusFilter !== 'All' || showPoStatusFilter ? 'active' : ''}`}
                    onClick={() => { setShowPoStatusFilter(!showPoStatusFilter); setShowPoSupplierFilter(false); }}
                  >
                    <span>{poStatusFilter === 'All' ? 'All Statuses' : poStatusFilter}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showPoStatusFilter && (
                    <div className="filter-dropdown-menu po-filter-dropdown">
                      <div className="po-product-list">
                        {poStatusOptions.map((status) => (
                          <button
                            type="button"
                            key={status}
                            className={`filter-dropdown-item ${poStatusFilter === status ? 'active' : ''}`}
                            onClick={() => { setPoStatusFilter(status); setShowPoStatusFilter(false); }}
                          >
                            {poStatusFilter === status && <span className="checkmark">✓</span>}
                            <span>{status === 'All' ? 'All Statuses' : status}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                {/* Supplier Filter */}
                <div className="filter-dropdown-container po-filter-picker" ref={poSupplierFilterRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn po-filter-btn ${poSupplierFilter !== 'All' || showPoSupplierFilter ? 'active' : ''}`}
                    onClick={() => { setShowPoSupplierFilter(!showPoSupplierFilter); setShowPoStatusFilter(false); }}
                  >
                    <span>{poSupplierFilter === 'All' ? 'All Suppliers' : poSupplierFilter}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showPoSupplierFilter && (
                    <div className="filter-dropdown-menu po-filter-dropdown">
                      <div className="po-product-list">
                        {poSupplierNames.map((name) => (
                          <button
                            type="button"
                            key={name}
                            className={`filter-dropdown-item ${poSupplierFilter === name ? 'active' : ''}`}
                            onClick={() => { setPoSupplierFilter(name); setShowPoSupplierFilter(false); }}
                          >
                            {poSupplierFilter === name && <span className="checkmark">✓</span>}
                            <span>{name === 'All' ? 'All Suppliers' : name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {filteredPurchaseOrders.length === 0 ? (
              <SystemState
                state="empty"
                icon={ClipboardList}
                title={purchaseOrderFiltersActive ? 'No purchase orders match these filters' : 'No purchase orders yet'}
                message={purchaseOrderFiltersActive ? 'Clear the search and filters to see all purchase orders.' : 'Create the first purchase order when stock needs replenishing.'}
                actionLabel={purchaseOrderFiltersActive ? 'Clear filters' : 'Create purchase order'}
                onAction={purchaseOrderFiltersActive ? clearPurchaseOrderFilters : () => setShowCreatePOModal(true)}
                actionIcon={purchaseOrderFiltersActive ? X : Plus}
                supportingTitle="Need a supplier first?"
                supportingMessage="A purchase order can only be created for an active supplier."
                supportingActionLabel="Manage suppliers"
                onSupportingAction={() => setActiveTab('suppliers')}
                supportingIcon={Building2}
              />
              ) : (
              <div>
                <div className="st-table-scroll">
                  <table className="st-table">
                  <thead>
                    <tr>
                      <th>PO Number</th>
                      <th>Supplier</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th className="st-th-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePurchaseOrders.map((po) => (
                      <tr key={po._id || po.poNumber} className="st-row">
                        <td>
                          <span className="po-number-cell">{po.poNumber || po.id}</span>
                        </td>
                        <td>
                          <div className="st-supplier-cell">
                            <div className="st-supplier-avatar">
                              {po.supplier?.charAt(0)?.toUpperCase() || 'S'}
                            </div>
                            <div className="st-supplier-info">
                              <span className="st-supplier-company">{po.supplier}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {po.itemDetails && po.itemDetails.length > 0 ? (
                            <div className="po-table-items">
                              {po.itemDetails.slice(0, 2).map((d, i) => (
                                <span key={i} className="st-category-tag" title={`${d.productName} ?${d.quantity}`}>{d.productName} ×{d.quantity}</span>
                              ))}
                              {po.itemDetails.length > 2 && (
                                <span className="st-category-more">+{po.itemDetails.length - 2}</span>
                              )}
                            </div>
                          ) : (
                            <span>{po.items} item(s)</span>
                          )}
                        </td>
                        <td>
                          <span className="po-total-cell">₱{po.total?.toLocaleString()}</span>
                        </td>
                        <td>
                          <span className={`st-status-pill po-status-${po.status?.toLowerCase()}`}>
                            <span className="st-status-dot"></span>
                            {po.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ position: 'relative' }} ref={el => {
                            poMenuRefs.current[po._id] = el;
                            if (poActionMenu === po._id) poMenuRef.current = el;
                          }}>
                            <ActionMenuButton
                              expanded={poActionMenu === po._id}
                              label={`Actions for ${po.poNumber || 'purchase order'}`}
                              onClick={(event) => togglePoActionMenu(po._id, event.currentTarget)}
                            />
                            {poActionMenu === po._id && renderPoActionMenu(po)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              <div className="st-pagination">
                  <span className="st-pagination-info">
                    Showing {visiblePurchaseOrders.length} of {filteredPurchaseOrders.length} purchase orders
                  </span>
                  {visiblePurchaseOrders.length < filteredPurchaseOrders.length && (
                    <div className="st-pagination-controls">
                      <button type="button" className="st-page-btn" onClick={() => setVisiblePurchaseOrderCount((count) => count + 10)}>
                        See More
                      </button>
                      <button type="button" className="st-page-btn" onClick={() => setVisiblePurchaseOrderCount(filteredPurchaseOrders.length)}>
                        Show All
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

        </>
      ))}

      {activeTab === 'receiving' && (isLoading ? (
        <LoadingSkeleton rows={8} label="Loading receiving history" />
      ) : (
        <>
          {/* Receiving Table Card */}
          <div className="st-table-card">
            <div className="st-table-header">
              <div className="st-table-header-left">
                <h2 className="st-table-title">Receiving History</h2>
                <span className="st-table-count">{filteredReceivingHistory.length}</span>
              </div>
              <div className="po-table-controls">
                <div className="search-wrapper">
                  <Search size={18} className="search-icon" />
                  <input
                    type="text"
                    placeholder="Search receiving records..."
                    className="search-input"
                    value={receiveSearchInput}
                    onChange={(e) => setReceiveSearchInput(sanitizeSearchInput(e.target.value))}
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                  {receiveSearchInput && (
                    <button className="clear-btn" onClick={() => { setReceiveSearchInput(''); setReceiveSearchQuery(''); }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
            {filteredReceivingHistory.length === 0 ? (
              <SystemState
                state="empty"
                icon={Truck}
                title={receivingFiltersActive ? 'No receiving records match this search' : 'No receiving history yet'}
                message={receivingFiltersActive ? 'Clear the search to see all receiving history.' : 'Receipts will appear here after items are received against a purchase order.'}
                actionLabel={receivingFiltersActive ? 'Clear search' : 'View purchase orders'}
                onAction={receivingFiltersActive ? clearReceivingFilters : () => setActiveTab('purchase')}
                actionIcon={receivingFiltersActive ? X : ClipboardList}
              />
            ) : (
            <div>
              <div className="st-table-scroll">
                <table className="st-table receiving-history-table">
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Received Date</th>
                    <th>Received By</th>
                    <th>Items Received</th>
                    <th>Notes</th>
                    <th className="st-th-actions">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReceivingHistory.map((row) => (
                    <tr key={row._id || row.id} className="st-row">
                      <td className="sp-mono">{row.poNumber || row.id}</td>
                      <td>{row.receivedDate ? formatReceivingDateTime(row.receivedDate) : row.receivedDate}</td>
                      <td>{row.receivedBy}</td>
                      <td>
                        {row.receivedItems && row.receivedItems.length > 0 ? (
                          <div className="receive-history-items">
                            {row.receivedItems.map((item, idx) => (
                              <span key={idx} className="receive-history-tag">{item.productName} ×{item.receivedQty}</span>
                            ))}
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td>{row.notes || '—'}</td>
                      <td>
                        <button data-view-icon-only="true" type="button" className="um-more-btn" onClick={() => setSelectedReceivingReport(row)} aria-label="View receiving report">
                          <ViewIcon />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing {visibleReceivingHistory.length} of {filteredReceivingHistory.length} receiving records
                </span>
                {visibleReceivingHistory.length < filteredReceivingHistory.length && (
                  <div className="st-pagination-controls">
                    <button type="button" className="st-page-btn" onClick={() => setVisibleReceivingCount((count) => count + 10)}>
                      See More
                    </button>
                    <button type="button" className="st-page-btn" onClick={() => setVisibleReceivingCount(filteredReceivingHistory.length)}>
                      Show All
                    </button>
                  </div>
                )}
              </div>
            </div>
            )}
          </div>
        </>
      ))}

      {watchPayment && <div className="um-modal-overlay"><div className="live-po-payment-modal" role="dialog" aria-modal="true" aria-label={`Payment for ${watchPayment.poNumber}`}><header><div><h3>Purchase Order Payment</h3><p>{watchPayment.poNumber} / {watchPayment.supplier}</p></div><button aria-label="Close payment" onClick={() => setWatchPayment(null)}><X size={18} /></button></header><SupplierPayments key={watchPayment._id} order={watchPayment} onPaid={() => { void ordersRead.reload(); void receivingsRead.reload(); }} /></div></div>}
      {selectedReceivingReport && (() => {
        const reportPO = purchaseOrders.find((po) => po._id === selectedReceivingReport.purchaseOrderId || po.poNumber === selectedReceivingReport.poNumber);
        const reportReceipts = receivingHistory
          .filter((receipt) => receipt.poNumber === selectedReceivingReport.poNumber)
          .sort((a, b) => new Date(a.receivedDate || a.createdAt || 0) - new Date(b.receivedDate || b.createdAt || 0));
        const currentStatus = reportPO?.status === 'Received' ? 'Fully Received' : 'Partially Received';
        const receiptIndex = Math.max(0, reportReceipts.findIndex((receipt) => String(receipt._id || receipt.id) === String(selectedReceivingReport._id || selectedReceivingReport.id)));
        return (
          <div className="um-modal-overlay" onClick={() => setSelectedReceivingReport(null)}>
            <div className="sv-detail-modal receiving-report-modal" onClick={(event) => event.stopPropagation()}>
              <div className="sa-modal-header sv-detail-header receiving-report-header">
                <div className="sa-modal-header-left sv-detail-header-left">
                  <div className="sv-detail-avatar"><ClipboardList size={24} /></div>
                  <div className="sv-detail-header-copy">
                    <h2 className="sa-modal-title sv-detail-company">Receiving Report</h2>
                    <p className="sa-modal-subtitle sv-detail-subtitle">{selectedReceivingReport._id || selectedReceivingReport.id}</p>
                  </div>
                </div>
                <div className="sv-detail-header-actions">
                  <span className={`st-status-pill po-status-${reportPO?.status?.toLowerCase() || 'partial'}`}>{currentStatus}</span>
                  <button type="button" className="modal-close-btn5" onClick={() => setSelectedReceivingReport(null)} aria-label="Close receiving report"><X size={20} /></button>
                </div>
              </div>
              <div className="sv-detail-body receiving-report-body">
                <div className="sv-detail-record-grid receiving-report-summary">
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">PO Number</span><strong className="sv-detail-record-value">{selectedReceivingReport.poNumber}</strong></div>
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">Supplier</span><strong className="sv-detail-record-value">{selectedReceivingReport.supplier || reportPO?.supplier || 'Not recorded'}</strong></div>
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">Receiving Date</span><strong className="sv-detail-record-value">{formatReceivingDateTime(selectedReceivingReport.receivedDate)}</strong></div>
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">Receiving Status</span><strong className="sv-detail-record-value">{currentStatus}</strong></div>
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">Receipt Sequence</span><strong className="sv-detail-record-value">{receiptIndex >= 0 ? `${receiptIndex + 1} of ${reportReceipts.length}` : 'Current receipt'}</strong></div>
                  <div className="sv-detail-record-row"><span className="sv-detail-record-label">Received By</span><strong className="sv-detail-record-value">{selectedReceivingReport.receivedBy}</strong></div>
                  {selectedReceivingReport.supplierDocumentReference && <div className="sv-detail-record-row"><span className="sv-detail-record-label">Supplier DR / Invoice</span><strong className="sv-detail-record-value">{selectedReceivingReport.supplierDocumentReference}</strong></div>}
                </div>
                <div className="sv-detail-section receiving-report-section">
                  <h3 className="sv-detail-section-title"><Package size={16} />Items Received</h3>
                  <div className="po-detail-items-list receiving-report-items">
                    {selectedReceivingReport.receivedItems?.map((item) => (
                      <div key={item.productId} className="po-detail-item-row receiving-report-item">
                        <div className="po-detail-item-info"><span className="po-detail-item-name">{item.productName}</span><span className="po-detail-item-sku">{item.sku ? `SKU: ${item.sku}` : 'No SKU'} · Ordered {item.orderedQty} · Previous {item.previousReceivedQty}</span></div>
                        <div className="po-detail-item-qty"><span>+{item.receivedQty} received</span><span className="po-detail-item-cost">Total {Number(item.previousReceivedQty || 0) + Number(item.receivedQty || 0)} · Remaining {item.remainingQty}</span></div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="sv-detail-section receiving-report-section">
                  <h3 className="sv-detail-section-title"><Clock size={16} />Receiving History</h3>
                  <div className="receiving-report-history">
                    {reportReceipts.length ? reportReceipts.map((receipt, index) => {
                      const receiptUnits = (receipt.receivedItems || []).reduce((sum, item) => sum + Number(item.receivedQty || 0), 0);
                      const isSelectedReceipt = String(receipt._id || receipt.id) === String(selectedReceivingReport._id || selectedReceivingReport.id);
                      return (
                        <div key={receipt._id || receipt.id || `${receipt.poNumber}-${index}`} className={`receiving-report-history-card ${isSelectedReceipt ? 'current' : ''}`}>
                          <div className="receiving-report-history-head">
                            <div>
                              <strong>Receipt {index + 1}</strong>
                              <span>{formatReceivingDateTime(receipt.receivedDate || receipt.createdAt)}</span>
                            </div>
                            <span className="receiving-report-history-pill">{receiptUnits.toLocaleString()} unit{receiptUnits === 1 ? '' : 's'}</span>
                          </div>
                          <div className="receiving-report-history-items">
                            {(receipt.receivedItems || []).map((item) => (
                              <div key={`${receipt._id || receipt.id}-${item.productId}`} className="receiving-report-history-item">
                                <span>{item.productName}</span>
                                <strong>{Number(item.receivedQty || 0).toLocaleString()} received</strong>
                                <small>Ordered {Number(item.orderedQty || 0).toLocaleString()} · Previous {Number(item.previousReceivedQty || 0).toLocaleString()} · Remaining {Number(item.remainingQty || 0).toLocaleString()}</small>
                              </div>
                            ))}
                          </div>
                          {receipt.receivedBy && <small className="receiving-report-history-by">Received by {receipt.receivedBy}</small>}
                        </div>
                      );
                    }) : (
                      <SystemState state="empty" compact title="No receiving history found" message="This receipt is available, but no other receiving transactions were returned for this purchase order." />
                    )}
                  </div>
                </div>
                {selectedReceivingReport.notes && <div className="sv-detail-meta receiving-report-notes"><strong>Notes</strong>{selectedReceivingReport.notes}</div>}
              </div>
            </div>
          </div>
        );
      })()}

      {/* View Details Modal */}
      {showViewModal && selectedSupplier && (
        <div className="um-modal-overlay" onClick={() => setShowViewModal(false)}>
          <div className="sv-detail-modal supplier-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sa-modal-header sv-detail-header">
              <div className="sa-modal-header-left sv-detail-header-left">
                <div className="sv-detail-avatar">
                  <Building2 size={24} />
                </div>
                <div className="sv-detail-header-copy">
                  <h2 className="sa-modal-title sv-detail-company">{selectedSupplier.company}</h2>
                  <p className="sa-modal-subtitle sv-detail-subtitle">
                    {selectedSupplier.contactPerson || 'No contact person'} • {selectedSupplier.email || 'No email provided'}
                  </p>
                </div>
              </div>
              <div className="sv-detail-header-actions">
                <span className={`sv-detail-status-pill ${selectedSupplier.status.toLowerCase()}`}>
                  <span className="sv-detail-status-dot"></span>
                  {selectedSupplier.status}
                </span>
                <button 
                  className="modal-close-btn5"
                  onClick={() => setShowViewModal(false)}
                  aria-label="Close modal"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="sv-detail-body">
              <div className="sv-detail-panels">
                <div className="sv-detail-panel">
                  <h3 className="sv-detail-section-title">
                    <User size={16} />
                    Contact Information
                  </h3>
                  <div className="sv-detail-info-grid">
                    <div className="sv-detail-info-card">
                      <div className="sv-detail-info-icon contact">
                        <User size={16} />
                      </div>
                      <div className="sv-detail-info-content">
                        <span className="sv-detail-info-label">Contact Person</span>
                        <span className="sv-detail-info-value">{selectedSupplier.contactPerson || 'Not provided'}</span>
                      </div>
                    </div>
                    <div className="sv-detail-info-card">
                      <div className="sv-detail-info-icon phone">
                        <Phone size={16} />
                      </div>
                      <div className="sv-detail-info-content">
                        <span className="sv-detail-info-label">Phone</span>
                        <span className="sv-detail-info-value">{selectedSupplier.phone || 'Not provided'}</span>
                      </div>
                    </div>
                    <div className="sv-detail-info-card">
                      <div className="sv-detail-info-icon email">
                        <Mail size={16} />
                      </div>
                      <div className="sv-detail-info-content">
                        <span className="sv-detail-info-label">Email</span>
                        <span className="sv-detail-info-value">{selectedSupplier.email || 'Not provided'}</span>
                      </div>
                    </div>
                    <div className="sv-detail-info-card">
                      <div className="sv-detail-info-icon address">
                        <MapPin size={16} />
                      </div>
                      <div className="sv-detail-info-content">
                        <span className="sv-detail-info-label">Address</span>
                        <span className="sv-detail-info-value">{selectedSupplier.address || 'Not provided'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="sv-detail-panel">
                  <h3 className="sv-detail-section-title">
                    <Tag size={16} />
                    Supplier Snapshot
                  </h3>
                  <div className="sv-detail-record-grid">
                    <div className="sv-detail-record-row">
                      <span className="sv-detail-record-label">Status</span>
                      <strong className="sv-detail-record-value">{selectedSupplier.status}</strong>
                    </div>
                    <div className="sv-detail-record-row">
                      <span className="sv-detail-record-label">Categories</span>
                      <strong className="sv-detail-record-value">{selectedSupplier.categories?.length || 0}</strong>
                    </div>
                    {selectedSupplier.createdAt && (
                      <div className="sv-detail-record-row">
                        <span className="sv-detail-record-label">Added</span>
                        <strong className="sv-detail-record-value">
                          {new Date(selectedSupplier.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                        </strong>
                      </div>
                    )}
                    {selectedSupplier.updatedAt && (
                      <div className="sv-detail-record-row">
                        <span className="sv-detail-record-label">Last Updated</span>
                        <strong className="sv-detail-record-value">
                          {new Date(selectedSupplier.updatedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                        </strong>
                      </div>
                    )}
                  </div>
                  <div className="sv-detail-categories">
                    {selectedSupplier.categories && selectedSupplier.categories.length > 0 ? (
                      selectedSupplier.categories.map((cat, index) => (
                        <span key={index} className="sv-detail-category-chip">
                          <Package size={12} />
                          {cat}
                        </span>
                      ))
                    ) : (
                      <span className="sv-detail-empty">No categories assigned</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="sa-modal-footer sv-detail-footer">
              <button type="button" className="sv-detail-edit-btn" onClick={() => { setShowViewModal(false); handleEditSupplier(selectedSupplier._id); }}>
                <Edit size={16} />
                Edit Supplier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Supplier Modal */}
      {showEditModal && selectedSupplier && (
        <div className="um-modal-overlay" onClick={handleCloseEditModal}>
          <div className="sa-modal supplier-form-modal edit-supplier-modal" onClick={(e) => e.stopPropagation()}>
            {/* Header with icon */}
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon sa-modal-icon-edit">
                  <Edit size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title">Edit Supplier</h2>
                  <p className="sa-modal-subtitle">Editing {selectedSupplier.company}</p>
                </div>
              </div>
              <button 
                className="modal-close-btn5"
                onClick={handleCloseEditModal}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="sa-modal-body">
              <div className="supplier-form-scroll">
              <div className="sa-modal-columns">
                <div className="sa-modal-column">
              {/* Company Section */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <Building2 size={14} />
                  <span>Company Information</span>
                </div>
                <div className="sa-form-group">
                  <label className="sa-form-label">
                    Company Name <span className="sa-required">*</span>
                  </label>
                  <div className="sa-input-wrap">
                    <Building2 size={16} className="sa-input-icon" />
                    <input
                      type="text"
                      name="companyName"
                      className="sa-form-input has-icon"
                      placeholder="Enter company name"
                      value={formData.companyName}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.companyName}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Contact Section */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <User size={14} />
                  <span>Contact Details</span>
                </div>
                <div className="sa-form-row">
                  <div className="sa-form-group">
                    <label className="sa-form-label">
                      Contact Person <span className="sa-required">*</span>
                    </label>
                    <div className="sa-input-wrap">
                      <User size={16} className="sa-input-icon" />
                      <input
                        type="text"
                        name="contactPerson"
                        className="sa-form-input has-icon"
                        placeholder="Enter contact name"
                        value={formData.contactPerson}
                        onChange={handleInputChange}
                        maxLength={SUPPLIER_FIELD_LIMITS.contactPerson}
                        required
                      />
                    </div>
                  </div>
                  <div className="sa-form-group">
                    <label className="sa-form-label">
                      Phone <span className="sa-required">*</span>
                    </label>
                    <div className="sa-input-wrap sa-phone-input-wrap">
                      <Phone size={16} className="sa-input-icon" />
                      <span className="sa-phone-prefix" aria-hidden="true">+63</span>
                      <input
                        type="tel"
                        name="phone"
                        className="sa-form-input has-icon sa-phone-input"
                        placeholder="9XXXXXXXXX"
                        value={formData.phone}
                        onChange={handleInputChange}
                        inputMode="numeric"
                        pattern="9[0-9]{9}"
                        maxLength={SUPPLIER_FIELD_LIMITS.phone}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label">
                    Email <span className="sa-required">*</span>
                  </label>
                  <div className="sa-input-wrap">
                    <Mail size={16} className="sa-input-icon" />
                    <input
                      type="email"
                      name="email"
                      className="sa-form-input has-icon"
                      placeholder="email@company.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.email}
                      required
                    />
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label">Address</label>
                  <div className="sa-input-wrap sa-address-wrap">
                    <MapPin size={16} className="sa-input-icon" />
                    <textarea
                      name="address"
                      className="sa-form-input has-icon sa-address-input"
                      placeholder="Enter full address"
                      rows={3}
                      value={formData.address}
                      onChange={handleInputChange}
                      maxLength={SUPPLIER_FIELD_LIMITS.address}
                    />
                  </div>
                </div>

                <div className="sa-form-group">
                  <label className="sa-form-label" htmlFor="supplier-lead-time">Lead time (days)</label>
                  <div className="sa-input-wrap">
                    <input
                      id="supplier-lead-time"
                      type="text"
                      inputMode="numeric"
                      name="leadTimeDays"
                      className="sa-form-input"
                      placeholder="e.g. 7 (optional)"
                      value={formData.leadTimeDays ?? ''}
                      onChange={handleInputChange}
                      maxLength={3}
                      aria-describedby="supplier-lead-time-hint"
                    />
                  </div>
                  <small id="supplier-lead-time-hint" className="sa-notes-count">Days from order to delivery (1�365). Used to time reorders; leave blank to use receiving history.</small>
                </div>
              </div>
                </div>

                <div className="sa-modal-column">
              {/* Categories Section */}
              <div className="sa-section">
                <div className="sa-section-label sa-section-label-split">
                  <span className="sa-section-label-main">
                    <Tag size={14} />
                    <span>Supplied Categories <span className="sa-required">*</span></span>
                  </span>
                  <span className="sa-category-count">
                    {formData.categories.length}/{categoryPickerOptions.length} selected
                  </span>
                </div>
                <p className="sa-section-hint">Select the product categories this supplier provides.</p>
                <div className="sa-categories-wrap">
                  <label className="sa-category-select-all">
                    <input
                      type="checkbox"
                      className="sa-checkbox"
                      checked={categoryOptions.every((c) => formData.categories.includes(c))}
                      onChange={() => {
                        const allChecked = categoryOptions.every((c) => formData.categories.includes(c));
                        setFormData((prev) => {
                          const preservedCategories = prev.categories.filter((category) => !categoryOptions.includes(category));
                          return {
                            ...prev,
                            categories: allChecked
                              ? preservedCategories
                              : Array.from(new Set([...categoryOptions, ...preservedCategories])),
                          };
                        });
                      }}
                    />
                    <span>Select All</span>
                  </label>
                  <div className="sa-categories-grid">
                    {categoryPickerOptions.map((category) => (
                      <label
                        key={category}
                        className={`sa-category-chip ${formData.categories.includes(category) ? 'selected' : ''} ${!defaultCategoryOptions.includes(category) && category !== OTHER_CATEGORY_OPTION ? 'custom' : ''}`}
                      >
                        <input 
                          type="checkbox" 
                          className="sa-checkbox-hidden"
                          checked={formData.categories.includes(category)}
                          onChange={() => handleCategoryChange(category)}
                        />
                        {formData.categories.includes(category) && <Check size={12} />}
                        <span>{category}</span>
                        {!defaultCategoryOptions.includes(category) && category !== OTHER_CATEGORY_OPTION && (
                          <button
                            type="button"
                            className="sa-category-delete"
                            aria-label={`Delete ${category} category`}
                            title={`Delete ${category}`}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              handleDeleteCustomCategory(category);
                            }}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </label>
                    ))}
                  </div>
                  {formData.categories.includes(OTHER_CATEGORY_OPTION) && (
                    <div className="sa-other-category-field">
                      <label className="sa-other-category-label" htmlFor="supplier-other-category">
                        Specify other category
                      </label>
                      <div className="sa-other-category-row">
                        <input
                          id="supplier-other-category"
                          type="text"
                          name="customCategory"
                          className="sa-other-category-input"
                          placeholder="Enter supplied category"
                          value={formData.customCategory}
                          onChange={handleInputChange}
                          autoComplete="off"
                          spellCheck="false"
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              handleAddCustomCategory();
                            }
                          }}
                          maxLength={SUPPLIER_FIELD_LIMITS.customCategory}
                        />
                        <button
                          type="button"
                          className="sa-other-category-add"
                          onClick={handleAddCustomCategory}
                          disabled={!formData.customCategory.trim()}
                        >
                          <Plus size={15} />
                          Add
                        </button>
                      </div>
                      <span className="sa-other-category-hint">
                        {formData.customCategory.length}/{SUPPLIER_FIELD_LIMITS.customCategory}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Notes */}
              <div className="sa-section">
                <div className="sa-section-label">
                  <FileText size={14} />
                  <span>Additional Notes (Optional)</span>
                </div>
                <div className="sa-form-group sa-notes-field">
                  <textarea
                    name="notes"
                    className="sa-form-textarea supplier-notes-field owner-notes-field"
                    placeholder="Add any notes, payment terms, or other details..."
                    rows={3}
                    value={formData.notes}
                    onChange={handleInputChange}
                    maxLength={SUPPLIER_FIELD_LIMITS.notes}
                  />
                  <small className="sa-notes-count">{formData.notes.length}/{SUPPLIER_FIELD_LIMITS.notes}</small>
                </div>
              </div>
                </div>
              </div>

              {/* Footer */}
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" onClick={handleCloseEditModal}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn-submit sa-btn-submit-edit">
                  <Check size={16} />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Supplier Modal */}
      {showAddUserModal && (
        <SupplierFormModal
          formData={formData}
          setFormData={setFormData}
          handleInputChange={handleInputChange}
          handleCategoryChange={handleCategoryChange}
          handleAddCustomCategory={handleAddCustomCategory}
          handleDeleteCustomCategory={handleDeleteCustomCategory}
          handleCloseModal={handleCloseModal}
          handleSubmit={handleSubmit}
          categoryOptions={categoryOptions}
          categoryPickerOptions={categoryPickerOptions}
          defaultCategoryOptions={defaultCategoryOptions}
          OTHER_CATEGORY_OPTION={OTHER_CATEGORY_OPTION}
          SUPPLIER_FIELD_LIMITS={SUPPLIER_FIELD_LIMITS}
        />
      )}
      {/* View PO Details Modal */}
      {showViewPOModal && selectedPO && (
        <div className="um-modal-overlay" onClick={() => setShowViewPOModal(false)}>
          <div className="sv-detail-modal po-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sa-modal-header sv-detail-header po-detail-header">
              <div className="sa-modal-header-left sv-detail-header-left">
                <div className="sv-detail-avatar">
                  <ClipboardList size={24} />
                </div>
                <div className="sv-detail-header-copy">
                  <h2 className="sa-modal-title sv-detail-company">{selectedPO.poNumber}</h2>
                  <p className="sa-modal-subtitle sv-detail-subtitle">Purchase order details</p>
                </div>
              </div>
              <div className="sv-detail-header-actions">
                <span className={`st-status-pill po-status-${selectedPO.status?.toLowerCase()}`}>
                  <span className="st-status-dot"></span>
                  {selectedPO.status}
                </span>
                <button
                  type="button"
                  className="modal-close-btn5"
                  onClick={() => setShowViewPOModal(false)}
                  aria-label="Close purchase order details"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="sv-detail-body">
              {/* Supplier Info */}
              {(() => {
                const poSupplier = suppliers.find((supplier) => (
                  (selectedPO.supplierId && String(supplier._id) === String(selectedPO.supplierId))
                  || supplier.company === selectedPO.supplier
                ));
                const poSupplierProducts = poSupplier
                  ? products.filter((product) => getProductSupplierAssociation(product, poSupplier))
                  : [];
                return (
                  <div className="sv-detail-section">
                    <h3 className="sv-detail-section-title">
                      <Building2 size={16} />
                      Supplier
                    </h3>
                    <div className="sv-detail-info-grid">
                      <div className="sv-detail-info-card">
                        <div className="sv-detail-info-icon contact">
                          <Building2 size={16} />
                        </div>
                        <div className="sv-detail-info-content">
                          <span className="sv-detail-info-label">Supplier Name</span>
                          <span className="sv-detail-info-value">{selectedPO.supplier}</span>
                        </div>
                      </div>
                      <div className="sv-detail-info-card">
                        <div className="sv-detail-info-icon contact">
                          <User size={16} />
                        </div>
                        <div className="sv-detail-info-content">
                          <span className="sv-detail-info-label">Contact Person</span>
                          <span className="sv-detail-info-value">{poSupplier?.contactPerson || '—'}</span>
                        </div>
                      </div>
                      <div className="sv-detail-info-card">
                        <div className="sv-detail-info-icon phone">
                          <Phone size={16} />
                        </div>
                        <div className="sv-detail-info-content">
                          <span className="sv-detail-info-label">Contact Number</span>
                          <span className="sv-detail-info-value">{poSupplier?.phone || '—'}</span>
                        </div>
                      </div>
                      <div className="sv-detail-info-card">
                        <div className="sv-detail-info-icon email">
                          <Mail size={16} />
                        </div>
                        <div className="sv-detail-info-content">
                          <span className="sv-detail-info-label">Email</span>
                          <span className="sv-detail-info-value sv-detail-info-email">{poSupplier?.email ? renderEmailValue(poSupplier.email) : '—'}</span>
                        </div>
                      </div>
                      <div className="sv-detail-info-card">
                        <div className="sv-detail-info-icon contact">
                          <Package size={16} />
                        </div>
                        <div className="sv-detail-info-content">
                          <span className="sv-detail-info-label">Products</span>
                          <span className="sv-detail-info-value">{poSupplier ? `${poSupplierProducts.length} associated product${poSupplierProducts.length === 1 ? '' : 's'}` : '—'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Order Info */}
              <div className="sv-detail-section">
                <h3 className="sv-detail-section-title">
                  <FileText size={16} />
                  Order Details
                </h3>
                <div className="sv-detail-info-grid">
                  <div className="sv-detail-info-card">
                    <div className="sv-detail-info-icon phone">
                      <PhilippinePeso size={16} />
                    </div>
                    <div className="sv-detail-info-content">
                      <span className="sv-detail-info-label">Total Amount</span>
                      <span className="sv-detail-info-value">₱{selectedPO.total?.toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="sv-detail-info-card">
                    <div className="sv-detail-info-icon email">
                      <Calendar size={16} />
                    </div>
                    <div className="sv-detail-info-content">
                      <span className="sv-detail-info-label">Expected Delivery</span>
                      <span className="sv-detail-info-value">{selectedPO.expectedDelivery ? new Date(selectedPO.expectedDelivery).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'Not set'}</span>
                    </div>
                  </div>
                  <div className="sv-detail-info-card">
                    <div className="sv-detail-info-icon contact">
                      <CircleCheck size={16} />
                    </div>
                    <div className="sv-detail-info-content">
                      <span className="sv-detail-info-label">Actual Received Date</span>
                      <span className="sv-detail-info-value">{selectedPO.actualReceivedDate ? new Date(selectedPO.actualReceivedDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'Not received yet'}</span>
                    </div>
                  </div>
                  <div className="sv-detail-info-card">
                    <div className="sv-detail-info-icon address">
                      <Package size={16} />
                    </div>
                    <div className="sv-detail-info-content">
                      <span className="sv-detail-info-label">Total Items</span>
                      <span className="sv-detail-info-value">{selectedPO.items || selectedPO.itemDetails?.reduce((s, i) => s + i.quantity, 0) || 0}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Item Details */}
              {selectedPO.itemDetails && selectedPO.itemDetails.length > 0 && (
                <div className="sv-detail-section">
                  <h3 className="sv-detail-section-title">
                    <ShoppingCart size={16} />
                    Ordered Products
                  </h3>
                  <div className="po-detail-items-list">
                    {selectedPO.itemDetails.map((item, idx) => (
                      <div key={idx} className="po-detail-item-row">
                        <div className="po-detail-item-info">
                          <span className="po-detail-item-name">{item.productName}</span>
                          {item.sku && <span className="po-detail-item-sku">SKU: {item.sku}</span>}
                        </div>
                        <div className="po-detail-item-qty">
                          <span>×{item.quantity}</span>
                          {item.unitCost > 0 && <span className="po-detail-item-cost">₱{(item.unitCost * item.quantity).toLocaleString()}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedPO.notes && (
                <div className="sv-detail-section">
                  <h3 className="sv-detail-section-title"><FileText size={16} /> Notes</h3>
                  <div className="po-review-notes"><p>{selectedPO.notes}</p></div>
                </div>
              )}

              <SupplierPayments key={selectedPO._id} order={selectedPO} onPaid={() => {
                procurementAPI.getPurchaseOrders().then((orders) => {
                  setPurchaseOrders(orders);
                  const updated = orders.find((order) => order._id === selectedPO._id);
                  if (updated) setSelectedPO(updated);
                }).catch(() => notify.warning('Payment recorded. Refresh purchase orders to see the updated balance.'));
              }} />

              {/* Meta info */}
              {(selectedPO.createdAt || selectedPO.createdByName) && (
                <div className="sv-detail-section">
                  <h3 className="sv-detail-section-title">
                    <Clock size={16} />
                    Record Info
                  </h3>
                  <div className="sv-detail-meta">
                    {selectedPO.createdAt && (
                      <span>Created: {new Date(selectedPO.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                    )}
                    <span>Ordered by: {selectedPO.createdByName || 'Not recorded'}</span>
                  </div>
                </div>
              )}
            </div>

            {!selectedPO.archived && selectedPO.status !== 'Received' && selectedPO.status !== 'Cancelled' && (
              <div className="sv-detail-footer">
                <button 
                  type="button" 
                  className="sv-detail-edit-btn" 
                  onClick={() => {
                    setShowViewPOModal(false);
                    openReceivingForPO(selectedPO);
                  }}
                >
                  <CircleCheck size={16} />
                  Receive Remaining Items
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create PO Modal */}
      {showCreatePOModal && (
        <div className="create-po-overlay" hidden={activeTab !== 'purchase'}>
          <div className="sa-modal create-po-modal" role="region" aria-labelledby="create-po-title" aria-busy={isSavingPO} onClick={(e) => e.stopPropagation()}>
            {poPrefillNotice && <p className="po-prefill-notice" role="status">{poPrefillNotice}</p>}
            {/* Header with icon */}
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon">
                  <ClipboardList size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title" id="create-po-title">Create Purchase Order</h2>
                  <p className="sa-modal-subtitle">
                    {poStep === 1
                      ? 'Select a supplier and add the products you want to order.'
                      : 'Review the details and confirm to create the purchase order.'}
                  </p>
                </div>
              </div>
              <div className="po-reference-stepper in-header" aria-label="Purchase order progress">
                {poStep === 1 ? (
                  <>
                    <div className="po-reference-step active"><span>1</span><strong>Supplier &amp; Products</strong></div>
                    <div className="po-reference-line" />
                    <div className="po-reference-step"><span>2</span><strong>Order Details &amp; Review</strong></div>
                  </>
                ) : (
                  <>
                    <div className="po-reference-step complete"><span><Check size={16} /></span><strong>Supplier &amp; Products</strong></div>
                    <div className="po-reference-line complete" />
                    <div className="po-reference-step active"><span>2</span><strong>Order Details &amp; Review</strong></div>
                  </>
                )}
              </div>
              <button 
                className="modal-close-btn5"
                onClick={handleCloseCreatePOModal}
                aria-label="Close modal"
                disabled={isSavingPO}
              >
                <X size={20} />
              </button>
            </div>

            <form className="po-reference-form" onSubmit={poStep === 1 ? (event) => { event.preventDefault(); handlePONext(); } : handleCreatePO}>
              {poStep === 1 ? (
                <>
                  <div className="po-reference-content po-reference-step-one">
                    <section className="po-reference-supplier-row">
                      <div className="po-reference-supplier-picker">
                        <label>Supplier <span>*</span></label>
                        <div className="filter-dropdown-container po-supplier-picker" ref={supplierDropdownRef}>
                          <button
                            type="button"
                            className={`filter-dropdown-btn ${poForm.supplier || showSupplierDropdown ? 'active' : ''}`}
                            onClick={() => setShowSupplierDropdown((open) => !open)}
                          >
                            <span>{poForm.supplier || 'Select supplier...'}</span>
                            <ChevronDown size={18} className="chevron-icon" />
                          </button>
                          {showSupplierDropdown && (
                            <div className="filter-dropdown-menu po-supplier-dropdown">
                              <div className="po-product-search-wrap">
                                <Search size={16} />
                                <input
                                  type="text"
                                  className="po-product-search"
                                  placeholder="Search suppliers..."
                                  value={supplierSearchQuery}
                                  onChange={(event) => setSupplierSearchQuery(sanitizeSearchInput(event.target.value))}
                                  maxLength={SEARCH_MAX_LENGTH}
                                  autoFocus
                                />
                              </div>
                              <div className="po-product-list">
                                {filteredSupplierOptions.length ? filteredSupplierOptions.map((supplier) => (
                                  <button
                                    type="button"
                                    key={supplier._id}
                                    className={`filter-dropdown-item ${poForm.supplierId === supplier._id ? 'active' : ''}`}
                                    onClick={() => handleSelectSupplier(supplier)}
                                  >
                                    <div className="po-product-info">
                                      <span className="po-product-name">{supplier.company}</span>
                                      <span className="po-product-meta">{supplier.contactPerson || supplier.email || 'No contact details'}</span>
                                    </div>
                                    {poForm.supplierId === supplier._id && <Check size={16} />}
                                  </button>
                                )) : (
                                  <InlineEmptyState icon={Building2} title="No active suppliers found" message="Add or reactivate a supplier first." />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <aside className="po-reference-supplier-note">
                        <span className="po-reference-note-icon"><Building2 size={20} /></span>
                        <div>
                          <strong>Products from this supplier</strong>
                          <p>{selectedSupplierObj ? `Only products supplied by ${selectedSupplierObj.company} are shown.` : 'Only products supplied by the selected supplier are shown.'}</p>
                        </div>
                      </aside>
                    </section>

                    <section className="po-reference-product-layout">
                      <div className="po-reference-products-panel">
                        <div className="po-reference-products-toolbar">
                          <h3>Select Products</h3>
                          <div className="po-reference-filters">
                            <label className="po-reference-search"><Search size={18} /><input type="text" placeholder="Search product name or SKU..." value={productSearchQuery} onChange={(event) => setProductSearchQuery(sanitizeSearchInput(event.target.value))} maxLength={SEARCH_MAX_LENGTH} /></label>
                            <div className="filter-dropdown-container po-reference-category" ref={poCategoryDropdownRef}>
                              <button
                                type="button"
                                className={`filter-dropdown-btn ${showPoCategoryDropdown ? 'active' : ''}`}
                                onClick={() => setShowPoCategoryDropdown((open) => !open)}
                                aria-haspopup="listbox"
                                aria-expanded={showPoCategoryDropdown}
                              >
                                <span>{poCategoryFilter}</span>
                                <ChevronDown size={17} className="chevron-icon" />
                              </button>
                              {showPoCategoryDropdown && (
                                <div className="filter-dropdown-menu po-category-dropdown" role="listbox">
                                  {poCategoryOptions.map((category) => (
                                    <button
                                      type="button"
                                      key={category}
                                      role="option"
                                      aria-selected={poCategoryFilter === category}
                                      className={`filter-dropdown-item ${poCategoryFilter === category ? 'active' : ''}`}
                                      onClick={() => { setPoCategoryFilter(category); setShowPoCategoryDropdown(false); }}
                                    >
                                      <span>{category}</span>
                                      {poCategoryFilter === category && <Check size={16} />}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="po-reference-product-table">
                          <div className="po-reference-product-head">
                            <input type="checkbox" checked={allVisiblePOProductsSelected} onChange={handleToggleAllPOProducts} disabled={!displayedPOProducts.length} aria-label="Select all visible products" />
                            <button type="button" onClick={() => handlePOProductSort('name')}>Product <ArrowUpDown size={12} /></button>
                            <button type="button" onClick={() => handlePOProductSort('sku')}>SKU <ArrowUpDown size={12} /></button>
                            <button type="button" onClick={() => handlePOProductSort('category')}>Category <ArrowUpDown size={12} /></button>
                            <button type="button" onClick={() => handlePOProductSort('stock')}>Current Stock <ArrowUpDown size={12} /></button>
                            <button type="button" onClick={() => handlePOProductSort('cost')}>Supplier Cost <ArrowUpDown size={12} /></button>
                            <span>Order Qty</span>
                          </div>
                          <div className="po-reference-product-body">
                            {displayedPOProducts.length ? displayedPOProducts.map((product) => {
                              const isSelected = selectedProducts.some((item) => item._id === product._id);
                              return (
                                <div key={product._id} className={`po-reference-product-row ${isSelected ? 'selected' : ''}`}>
                                  <input type="checkbox" checked={isSelected} onChange={() => handleToggleProduct(product)} aria-label={`Select ${product.name}`} />
                                  <strong>{product.name}</strong>
                                  <span>{product.sku || '—'}</span>
                                  <span>{product.category || '—'}</span>
                                  <span>{Number(product.stock) || 0} pcs</span>
                                  <strong>₱{formatPOMoney(getSupplierUnitCost(product, selectedSupplierObj))}</strong>
                                  <div className="po-reference-qty">
                                    <button type="button" onClick={() => handleAdjustPOQuantity(product, -1)} disabled={!isSelected} aria-label={`Decrease ${product.name} quantity`}><Minus size={16} /></button>
                                    <input type="text" inputMode="numeric" value={getPOQuantityFieldValue(product, isSelected)} onChange={(event) => handlePOQuantityInput(product, event.target.value)} onBlur={() => handlePOQuantityBlur(product)} aria-label={`Order quantity for ${product.name}`} />
                                    <button type="button" onClick={() => handleAdjustPOQuantity(product, 1)} aria-label={`Increase ${product.name} quantity`}><Plus size={17} /></button>
                                  </div>
                                </div>
                              );
                            }) : (
                              <SystemState
                                state="empty"
                                compact
                                icon={PackageOpen}
                                title={selectedSupplierObj && (productSearchQuery || poCategoryFilter !== 'All categories') ? 'No products match these filters' : selectedSupplierObj ? 'No products linked to this supplier' : 'Select a supplier to view products'}
                                message={selectedSupplierObj && (productSearchQuery || poCategoryFilter !== 'All categories') ? 'Clear the product search and category filter to see all linked products.' : selectedSupplierObj ? 'Link this supplier to products in Product Catalog first.' : 'Only products associated with the selected supplier will appear here.'}
                                actionLabel={selectedSupplierObj && (productSearchQuery || poCategoryFilter !== 'All categories') ? 'Clear filters' : selectedSupplierObj ? 'Product Catalog' : undefined}
                                onAction={selectedSupplierObj && (productSearchQuery || poCategoryFilter !== 'All categories') ? () => { setProductSearchQuery(''); setPoCategoryFilter('All categories'); } : selectedSupplierObj ? () => { handleCloseCreatePOModal(); navigate('/owner/inventory/product-catalog'); } : undefined}
                                actionIcon={selectedSupplierObj && (productSearchQuery || poCategoryFilter !== 'All categories') ? X : Package}
                              />
                            )}
                          </div>
                          {displayedPOProducts.length > 0 && (
                            <div className="po-reference-table-footer">
                              <span aria-live="polite">Showing {displayedPOProducts.length} of {sortedPOProducts.length} products | {selectedProducts.length} selected</span>
                              {displayedPOProducts.length < sortedPOProducts.length && <button type="button" onClick={() => setPoProductPage({ key: poProductPageKey, count: poProductLimit + 10 })}>See More</button>}
                              <button type="button" onClick={handleClearPOSelection} disabled={!selectedProducts.length}>Clear selection</button>
                            </div>
                          )}
                        </div>
                      </div>

                      <aside className="po-reference-side">
                        <div className="po-reference-summary-card">
                          <div className="po-reference-card-title"><ClipboardList size={20} /><h3>Order Summary</h3></div>
                          <dl><div><dt>Products selected</dt><dd>{selectedProducts.length}</dd></div><div><dt>Total units</dt><dd>{selectedProducts.reduce((sum, product) => sum + getPOQuantity(productQuantities[product._id]), 0)}</dd></div></dl>
                          <div className="po-reference-estimate"><span>Estimated PO Total</span><strong>₱{formatPOMoney(calculatedPOTotal)}</strong></div>
                        </div>
                        <div className="po-reference-help-card">
                          <Info size={23} />
                          <div><strong>{selectedSupplierObj ? "Can't find a product?" : 'No products showing?'}</strong><p>{selectedSupplierObj ? "The product you're looking for may not be linked to this supplier yet. You can add or manage products in the Product Catalog." : 'Make sure a supplier is selected. Only products associated with the selected supplier will appear here.'}</p></div>
                          <button type="button" onClick={() => navigate('/owner/inventory/product-catalog')}>Go to Product Catalog <span className="po-reference-pill-arrow"><ArrowRight size={15} /></span></button>
                        </div>
                      </aside>
                    </section>
                  </div>
                  <div className="po-reference-footer"><button type="button" className="po-reference-secondary" onClick={handleCloseCreatePOModal}>Cancel</button><button type="submit" className="po-reference-primary" disabled={!selectedSupplierObj || selectedProducts.length === 0}>Next <ChevronRight size={17} /></button></div>
                </>
              ) : (
                <>
                  <div className="po-reference-content po-reference-step-two">
                    <main className="po-reference-review-main">
                      <section className="po-reference-order-info">
                        <h3>Order Information</h3>
                        <div className="po-reference-date-grid">
                          <label><span>PO Date <b>*</b></span><div className="is-readonly"><Calendar size={18} /><span className="po-date-display">{formatPODate(todayDateString)}</span></div></label>
                          <label><span>Expected Delivery Date <b>*</b></span><input className="po-date-field" type="date" value={poForm.expectedDelivery} min={todayDateString} onChange={(event) => setPoForm((prev) => ({ ...prev, expectedDelivery: event.target.value }))} aria-label="Expected delivery date" /></label>
                        </div>
                      </section>
                      <section className="po-reference-items-section">
                        <div className="po-reference-items-title"><div><h3>{selectedProducts.length ? `Selected Items (${selectedProducts.length})` : 'Items to Order'}</h3>{!selectedProducts.length && <p>Review the selected products and adjust quantities or unit costs if needed.</p>}</div><button type="button" onClick={() => setPoStep(1)}><Plus size={18} /> Add More Products</button></div>
                        <div className="po-reference-review-table">
                          <div className="po-reference-review-head"><span>Product</span><span>SKU</span><span>Category</span><span>Qty</span><span>Unit Cost (₱)</span><span>Line Total (₱)</span><span>Actions</span></div>
                          {selectedProducts.length ? selectedProducts.map((product) => {
                            const quantity = getPOQuantity(productQuantities[product._id]);
                            const unitCost = getPOUnitCost(product, selectedSupplierObj, productUnitCosts);
                            return (
                              <div key={product._id} className="po-reference-review-row">
                                <strong>{product.name}</strong><span>{product.sku || '—'}</span><span>{product.category || '—'}</span>
                                <div className="po-reference-qty"><button type="button" onClick={() => handleAdjustPOQuantity(product, -1)} aria-label={`Decrease ${product.name} quantity`}><Minus size={16} /></button><input type="text" inputMode="numeric" value={getPOQuantityFieldValue(product, true)} onChange={(event) => handlePOQuantityInput(product, event.target.value)} onBlur={() => handlePOQuantityBlur(product)} aria-label={`Quantity for ${product.name}`} /><button type="button" onClick={() => handleAdjustPOQuantity(product, 1)} aria-label={`Increase ${product.name} quantity`}><Plus size={17} /></button></div>
                                <input type="number" min="0" step="0.01" value={productUnitCosts[product._id] ?? getSupplierUnitCost(product, selectedSupplierObj)} onChange={(event) => handleUnitCostChange(product._id, event.target.value)} aria-label={`Unit cost for ${product.name}`} />
                                <strong>₱{formatPOMoney(quantity * unitCost)}</strong>
                                <button type="button" className="po-reference-delete" onClick={() => handleToggleProduct(product)} aria-label={`Remove ${product.name}`}><Trash2 size={18} /></button>
                              </div>
                            );
                          }) : (
                            <SystemState state="empty" compact icon={PackageOpen} title="No products added yet" message="Return to the previous step and select products from this supplier." actionLabel="Back to products" onAction={() => setPoStep(1)} actionIcon={ArrowLeft} />
                          )}
                        </div>
                      </section>
                      <PaymentArrangementSelect value={paymentArrangement} onChange={setPaymentArrangement} disabled={isSavingPO} />
                      <label className="po-reference-notes"><span>Notes (Optional)</span><div className="po-reference-notes-field"><textarea placeholder="Add notes, instructions, or other details..." value={poForm.notes} onChange={(event) => setPoForm((prev) => ({ ...prev, notes: event.target.value.slice(0, 500) }))} maxLength={500} /><small>{poForm.notes.length}/500</small></div></label>
                    </main>

                    <aside className="po-reference-review-side">
                      <div className="po-reference-final-summary">
                        <div className="po-reference-card-title"><ClipboardList size={20} /><h3>Purchase Order Summary</h3></div>
                        <dl><div><dt>Products selected</dt><dd>{selectedProducts.length}</dd></div><div><dt>Total units</dt><dd>{selectedProducts.reduce((sum, product) => sum + getPOQuantity(productQuantities[product._id]), 0)}</dd></div></dl>
                        <div className="po-reference-estimate"><span>Estimated PO Total</span><strong>₱{formatPOMoney(calculatedPOTotal)}</strong></div>
                      </div>
                      <div className="po-reference-supplier-card">
                        <div className="po-reference-card-title"><h3>Supplier Information</h3><button type="button" onClick={() => setPoStep(1)}><Pencil size={16} /> Edit</button></div>
                        {selectedProducts.length > 0 && <strong className="po-reference-supplier-name">{selectedSupplierObj?.company || 'No supplier selected'}</strong>}
                        <dl>{selectedProducts.length === 0 && <div><dt>Supplier Name</dt><dd>{selectedSupplierObj?.company || '—'}</dd></div>}<div><dt>Contact Person</dt><dd>{selectedSupplierObj?.contactPerson || '—'}</dd></div><div><dt>Contact Number</dt><dd>{selectedSupplierObj?.phone || '—'}</dd></div><div><dt>Email</dt><dd>{renderEmailValue(selectedSupplierObj?.email)}</dd></div><div><dt>Products</dt><dd>{supplierProducts.length} associated product{supplierProducts.length === 1 ? '' : 's'}</dd></div></dl>
                      </div>
                    </aside>
                  </div>
                  <div className="po-reference-footer"><button type="button" className="po-reference-secondary" onClick={handleCloseCreatePOModal} disabled={isSavingPO}>Cancel</button><div><button type="button" className="po-reference-secondary" onClick={() => setPoStep(1)} disabled={isSavingPO}><ArrowLeft size={16} /> Back</button><button type="submit" className="po-reference-primary" disabled={isSavingPO || !selectedProducts.length || !poForm.expectedDelivery || calculatedPOTotal <= 0 || selectedProducts.some((product) => getPOUnitCost(product, selectedSupplierObj, productUnitCosts) <= 0)}>{isSavingPO ? <InlineLoader label="Creating purchase order…" /> : <><Check size={17} /> Create Purchase Order</>}</button></div></div>
                </>
              )}
            </form>


          </div>
        </div>
      )}

      {showReceiveModal && (
        <div className="um-modal-overlay" onClick={handleCloseReceiveModal}>
          <div className="sa-modal receive-po-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sa-modal-header">
              <div className="sa-modal-header-left">
                <div className="sa-modal-icon">
                  <Package size={22} />
                </div>
                <div>
                  <h2 className="sa-modal-title">Receive Items</h2>
                  <p className="sa-modal-subtitle">Record receiving details for a purchase order</p>
                </div>
              </div>
              <button className="modal-close-btn5" onClick={handleCloseReceiveModal} aria-label="Close modal" disabled={isSavingReceiving}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleReceive} className="sa-modal-body">
              <div className="sa-section">
                <div className="sa-section-label">
                  <ClipboardList size={14} />
                  <span>Purchase Order <span className="sa-required">*</span></span>
                </div>
                <div className="sa-form-group">
                  <div className="filter-dropdown-container po-filter-picker" ref={receiveModalPODropdownRef}>
                    <button
                      type="button"
                      className={`filter-dropdown-btn ${receiveForm.poId || showReceiveModalPODropdown ? 'active' : ''}`}
                      onClick={() => setShowReceiveModalPODropdown(!showReceiveModalPODropdown)}
                    >
                      <span>
                        {receiveForm.poId
                          ? `${receiveForm.poNumber} - ${purchaseOrders.find((p) => p._id === receiveForm.poId)?.supplier || ''}`
                          : 'Select PO...'}
                      </span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showReceiveModalPODropdown && (
                      <div className="filter-dropdown-menu po-filter-dropdown">
                        <div className="po-product-search-wrap">
                          <input
                            type="text"
                            className="po-product-search"
                            placeholder="Search PO number or supplier..."
                            value={receiveModalPOSearch}
                            onChange={(e) => setReceiveModalPOSearch(sanitizeSearchInput(e.target.value))}
                            onClick={(e) => e.stopPropagation()}
                            maxLength={SEARCH_MAX_LENGTH}
                          />
                        </div>
                        <div className="po-product-list">
                          {filteredReceiveModalPOs.filter(po => ['Pending', 'Partial'].includes(po.status)).length === 0 ? (
                            <InlineEmptyState icon={ClipboardList} title="No purchase orders match this search" />
                          ) : (
                            filteredReceiveModalPOs.filter(po => ['Pending', 'Partial'].includes(po.status)).map((po) => (
                              <button
                                type="button"
                                key={po._id}
                                className={`filter-dropdown-item ${receiveForm.poId === po._id ? 'active' : ''}`}
                                onClick={() => {
                                  setReceiveForm((prev) => ({ ...prev, poId: po._id, poNumber: po.poNumber || '' }));
                                  setShowReceiveModalPODropdown(false);
                                  setReceiveModalPOSearch('');
                                  // Default to the remaining quantities while preserving prior receipts.
                                  const checked = {};
                                  const qtys = {};
                                  const previouslyReceived = {};
                                  receivingHistory
                                    .filter((receipt) => receipt.poNumber === po.poNumber)
                                    .forEach((receipt) => receipt.receivedItems?.forEach((item) => {
                                      previouslyReceived[item.productId] = (previouslyReceived[item.productId] || 0) + Number(item.receivedQty || 0);
                                    }));
                                  (po.itemDetails || []).forEach((item) => {
                                    const remaining = Math.max(0, Number(item.quantity) - (previouslyReceived[item.productId] || 0));
                                    checked[item.productId] = remaining > 0;
                                    qtys[item.productId] = remaining;
                                  });
                                  setReceiveChecked(checked);
                                  setReceiveQuantities(qtys);
                                }}
                              >
                                {receiveForm.poId === po._id && <span className="checkmark">✓</span>}
                                <div className="po-product-info">
                                  <span className="po-product-name">{po.poNumber}</span>
                                  <span className="po-product-meta">{po.supplier} · ₱{po.total?.toLocaleString()} · {po.status}</span>
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="sa-form-group sa-date-time-group">
                  <div className="sa-receive-datetime-row">
                    <div className="sa-time-field sa-date-field">
                      <label className="sa-form-label">Received Date & Time <span className="sa-required">*</span></label>
                      <input
                        type="date"
                        className="sa-form-input sa-date-time-input"
                        value={receiveForm.receivedDate}
                        onChange={e => setReceiveForm(prev => ({ ...prev, receivedDate: e.target.value }))}
                        min={receivingMinDate}
                        max={todayDateString}
                        required
                      />
                    </div>
                    <div className="sa-time-field receive-time-picker" ref={receiveHourDropdownRef}>
                      <label className="sa-time-label">Hour</label>
                      <button
                        type="button"
                        className={`filter-dropdown-btn ${receiveHour || showReceiveHourDropdown ? 'active' : ''}`}
                        onClick={() => {
                          setShowReceiveHourDropdown((prev) => !prev);
                          setShowReceiveMinuteDropdown(false);
                          setShowReceivePeriodDropdown(false);
                          setShowReceiveStatusDropdown(false);
                        }}
                      >
                        <span>{receiveHour}</span>
                        <ChevronDown size={16} className="chevron-icon" />
                      </button>
                      {showReceiveHourDropdown && (
                        <div className="filter-dropdown-menu receive-time-dropdown">
                          {hourOptions.map((hour) => (
                            <button
                              type="button"
                              key={hour}
                              className={`filter-dropdown-item ${receiveHour === hour ? 'active' : ''}`}
                              onClick={() => {
                                setReceiveHour(hour);
                                setShowReceiveHourDropdown(false);
                              }}
                            >
                              {receiveHour === hour ? <span className="checkmark">✓</span> : null}
                              <span>{hour}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="sa-time-field receive-time-picker" ref={receiveMinuteDropdownRef}>
                      <label className="sa-time-label">Minute</label>
                      <button
                        type="button"
                        className={`filter-dropdown-btn ${receiveMinute || showReceiveMinuteDropdown ? 'active' : ''}`}
                        onClick={() => {
                          setShowReceiveMinuteDropdown((prev) => !prev);
                          setShowReceiveHourDropdown(false);
                          setShowReceivePeriodDropdown(false);
                          setShowReceiveStatusDropdown(false);
                        }}
                      >
                        <span>{receiveMinute}</span>
                        <ChevronDown size={16} className="chevron-icon" />
                      </button>
                      {showReceiveMinuteDropdown && (
                        <div className="filter-dropdown-menu receive-time-dropdown">
                          {minuteOptions.map((minute) => (
                            <button
                              type="button"
                              key={minute}
                              className={`filter-dropdown-item ${receiveMinute === minute ? 'active' : ''}`}
                              onClick={() => {
                                setReceiveMinute(minute);
                                setShowReceiveMinuteDropdown(false);
                              }}
                            >
                              {receiveMinute === minute ? <span className="checkmark">✓</span> : null}
                              <span>{minute}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="sa-time-field receive-time-picker" ref={receivePeriodDropdownRef}>
                      <label className="sa-time-label">Period</label>
                      <button
                        type="button"
                        className={`filter-dropdown-btn ${receivePeriod || showReceivePeriodDropdown ? 'active' : ''}`}
                        onClick={() => {
                          setShowReceivePeriodDropdown((prev) => !prev);
                          setShowReceiveHourDropdown(false);
                          setShowReceiveMinuteDropdown(false);
                          setShowReceiveStatusDropdown(false);
                        }}
                      >
                        <span>{receivePeriod || 'AM'}</span>
                        <ChevronDown size={16} className="chevron-icon" />
                      </button>
                      {showReceivePeriodDropdown && (
                        <div className="filter-dropdown-menu receive-time-dropdown">
                          {['AM', 'PM'].map((period) => (
                            <button
                              type="button"
                              key={period}
                              className={`filter-dropdown-item ${receivePeriod === period ? 'active' : ''}`}
                              onClick={() => {
                                setReceivePeriod(period);
                                setShowReceivePeriodDropdown(false);
                              }}
                            >
                              {receivePeriod === period ? <span className="checkmark">✓</span> : null}
                              <span>{period}</span>
                            </button>
                          ))}
                        </div>
                        )}
                      </div>
                  </div>
                  <div className="sa-receive-meta-row">
                    <div className="sa-form-group sa-received-by-group">
                      <label htmlFor="receiving-actor" className="sa-form-label">Received By <span className="sa-required">*</span></label>
                      <input
                        type="text"
                        className="sa-form-input sa-received-by-input"
                        id="receiving-actor"
                        placeholder={receiverProfile.loading ? 'Loading your full name...' : 'Full name unavailable'}
                        value={receiverFullName}
                        readOnly
                        required
                      />
                      {receiverProfile.error && <SystemState state="error" compact message={receiverProfile.error} actionLabel="Retry profile" onAction={receiverProfile.reload} />}
                      {!receiverProfile.loading && !receiverProfile.error && !receiverFullName && <SystemState state="empty" compact title="Full name required" message="Update your full name in Settings, then retry your profile." actionLabel="Retry profile" onAction={receiverProfile.reload} />}
                    </div>
                    <div className="sa-form-group sa-received-by-group">
                      <label className="sa-form-label">Supplier DR / Invoice No. <span className="sa-optional">(optional)</span></label>
                      <input
                        type="text"
                        className="sa-form-input"
                        placeholder="Supplier delivery reference"
                        value={receiveForm.supplierDocumentReference}
                        onChange={(e) => setReceiveForm((prev) => ({ ...prev, supplierDocumentReference: e.target.value.slice(0, 100) }))}
                        maxLength={100}
                      />
                    </div>
                  </div>
                </div>
              </div>
              {receiveForm.poId && (
                (() => {
                  const po = filteredReceiveModalPOs.find((p) => p._id === receiveForm.poId);
                  const poItems = po?.itemDetails || [];
                  const previouslyReceived = {};
                  receivingHistory
                    .filter((receipt) => receipt.poNumber === po?.poNumber)
                    .forEach((receipt) => receipt.receivedItems?.forEach((item) => {
                      previouslyReceived[item.productId] = (previouslyReceived[item.productId] || 0) + Number(item.receivedQty || 0);
                    }));
                  const receivableItems = poItems
                    .map((item) => ({ ...item, previousReceivedQty: previouslyReceived[item.productId] || 0, remainingQty: Math.max(0, Number(item.quantity) - (previouslyReceived[item.productId] || 0)) }))
                    .filter((item) => item.remainingQty > 0);
                  return (
                    <div className="sa-section">
                      <div className="sa-section-label">
                        <Package size={14} />
                        <span>Items Checklist</span>
                      </div>
                      <div className="receive-items-checklist">
                        <div className="receive-items-header">
                          <label className="receive-check-all">
                            <input
                              type="checkbox"
                              checked={receivableItems.length > 0 && receivableItems.every((item) => receiveChecked[item.productId])}
                              onChange={(e) => {
                                const checked = {};
                                const qtys = { ...receiveQuantities };
                                if (e.target.checked) {
                                  receivableItems.forEach((item) => {
                                    checked[item.productId] = true;
                                    if (!qtys[item.productId]) qtys[item.productId] = item.remainingQty;
                                  });
                                }
                                setReceiveChecked(checked);
                                setReceiveQuantities(qtys);
                              }}
                            />
                            <span>Select All</span>
                            <span className="receive-items-count">
                              {receivableItems.filter((item) => receiveChecked[item.productId]).length}/{receivableItems.length} selected
                            </span>
                          </label>
                        </div>
                        {receivableItems.length === 0 ? (
                          <SystemState state="empty" compact icon={CircleCheck} title="All items already received" message="This purchase order has no remaining quantities to receive." />
                        ) : (
                          receivableItems.map((item) => (
                            <div key={item.productId} className={`receive-item-row ${receiveChecked[item.productId] ? 'checked' : ''}`}>
                              <label className="receive-item-check">
                                <input
                                  type="checkbox"
                                  checked={!!receiveChecked[item.productId]}
                                  onChange={(e) => {
                                    setReceiveChecked((prev) => ({ ...prev, [item.productId]: e.target.checked }));
                                    if (e.target.checked && !receiveQuantities[item.productId]) {
                                      setReceiveQuantities((prev) => ({ ...prev, [item.productId]: item.remainingQty }));
                                    }
                                  }}
                                />
                              </label>
                              <div className="receive-item-info">
                                <span className="receive-item-name">{item.productName}</span>
                                {item.sku && <span className="receive-item-sku">SKU: {item.sku}</span>}
                              </div>
                              <div className="receive-item-qty-group">
                                  <span className="receive-item-ordered">Ordered: {item.quantity}</span>
                                  <span className="receive-item-ordered">Previous: {item.previousReceivedQty}</span>
                                  <span className="receive-item-ordered">Remaining: {item.remainingQty}</span>
                                <div className="receive-item-qty-input">
                                  <label>Recv:</label>
                                  <div className="po-reference-qty">
                                    <button
                                      type="button"
                                      onClick={() => handleAdjustReceiveQty(item, -1)}
                                      disabled={!receiveChecked[item.productId] || (Number(receiveQuantities[item.productId]) || 1) <= 1}
                                      aria-label={`Decrease received quantity for ${item.productName}`}
                                    >
                                      <Minus size={16} />
                                    </button>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={receiveQuantities[item.productId] ?? ''}
                                      onChange={(event) => handleReceiveQtyInput(item, event.target.value)}
                                      onBlur={() => handleReceiveQtyBlur(item)}
                                      disabled={!receiveChecked[item.productId]}
                                      aria-label={`Received quantity for ${item.productName}`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleAdjustReceiveQty(item, 1)}
                                      disabled={!receiveChecked[item.productId] || (Number(receiveQuantities[item.productId]) || 0) >= item.remainingQty}
                                      aria-label={`Increase received quantity for ${item.productName}`}
                                    >
                                      <Plus size={17} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })()
              )}
                {receiveForm.poId && <div className="sa-section">
                  <div className="sa-section-label"><FileText size={14} /><span>Payment</span></div>
                  <p>Payment Status: {purchaseOrders.find(order => order._id === receiveForm.poId)?.paymentStatus || 'Unpaid'}</p>
                  {purchaseOrders.find(order => order._id === receiveForm.poId)?.paymentStatus !== 'Paid' && <label>
                    <input type="checkbox" checked={recordFullPayment} disabled={isSavingReceiving || completesReceiving} onChange={event => setRecordFullPayment(event.target.checked)} />
                    Record Full Payment (Cash): PHP {Number(purchaseOrders.find(order => order._id === receiveForm.poId)?.total || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </label>}
                </div>}
              <div className="sa-section">
                <div className="sa-section-label">
                  <FileText size={14} />
                  <span>Notes</span>
                </div>

                <div className="sa-form-group">
                  <textarea
                    className="sa-form-textarea receiving-notes-field owner-notes-field"
                    rows="3"
                    placeholder="Additional notes about this receiving..."
                    value={receiveForm.notes}
                    onChange={(e) => setReceiveForm((prev) => ({ ...prev, notes: e.target.value.slice(0, 200) }))}
                    maxLength={200}
                  />
                </div>
              </div>
              <div className="sa-modal-footer">
                <button type="button" className="sa-btn-cancel" onClick={handleCloseReceiveModal} disabled={isSavingReceiving}>
                  Cancel
                </button>
                <button type="submit" className="sa-btn-submit" disabled={isSavingReceiving || !receiverFullName} aria-busy={isSavingReceiving}>
                  {isSavingReceiving ? <InlineLoader label="Recording receipt…" /> : <><Plus size={16} /> Save Receiving</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default SupplierManagement;
