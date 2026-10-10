import { effectiveReorderLevel } from '../../utils/stockStatus.mjs';
import ScrollRevealHeader from '../../components/ScrollRevealHeader';
import { useQueries } from '@tanstack/react-query';
import { businessQueryOptions, readableQueryData } from '../../services/queryCache';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Menu, X, Bell, TrendingUp, Package, Users, ShoppingCart, DollarSign, 
  AlertTriangle, Sparkles, ChevronDown, FileText, User,
  Grid, Settings, Tag, ClipboardList, Boxes, Truck, RotateCcw, RefreshCw,
  CreditCard, BarChart, CheckCheck, SlidersHorizontal,
  Activity as ActivityIcon, ArrowRight, CheckCircle2, Clock, Layers, Zap, Warehouse
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart as RechartsAreaChart,
  Area,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  auditLogAPI, cashAPI, procurementAPI, productAPI,
  replacementAPI, salesAPI, stockAPI
} from '../../services/api';
import NotificationBell from '../../components/NotificationBell';
import AccountProfile from '../../components/AccountProfile';
import { useCompanyLogo } from '../../hooks/useCompanyLogo';
import { useSidebarCollapse } from '../../hooks/useSidebarCollapse';
import SystemState, { LoadingSkeleton } from '../../components/SystemState';
import { getErrorMessage } from '../../utils/errorMessages';
import './CSS/CSS.css';

const WEEK_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const formatCurrency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const formatPesoAxis = (value) => {
  const amount = Number(value || 0);
  if (Math.abs(amount) < 1000) return formatCurrency(amount);
  return `₱${Number(amount / 1000).toLocaleString('en-PH', { maximumFractionDigits: 1 })}k`;
};

const percentChange = (current, previous) => {
  const curr = Number(current || 0);
  const prev = Number(previous || 0);
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 100);
};

const formatTrend = (value) => {
  const num = Number(value || 0);
  if (num > 0) return `+${num}%`;
  if (num < 0) return `${num}%`;
  return '0%';
};

// The whole application reports on the Asia/Manila business day; Dashboard
// derives "today" the same way so its figures line up with POS, Transactions,
// Payments & Cash, and Sales Reports.
const BUSINESS_TIME_ZONE = 'Asia/Manila';
const businessDateKey = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
}).format(value instanceof Date ? value : new Date(value));
const isSameBusinessDay = (value, key = businessDateKey()) => {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && businessDateKey(date) === key;
};
const shiftedBusinessKey = (days) => businessDateKey(new Date(Date.now() + days * 86400000));
const relativeTime = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
};

const ChartCard = ({ title, subtitle, actionText = 'View Details', onAction, children, className = '' }) => (
  <div className={`dashboard-chart ${className}`.trim()}>
    <div className="chart-header">
      <div>
        <h3 className="chart-title">{title}</h3>
        {subtitle && <p className="chart-subtitle">{subtitle}</p>}
      </div>
      <button className="chart-action" onClick={onAction}>{actionText}</button>
    </div>
    <div className="chart-container">{children}</div>
  </div>
);

const WeeklyTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const value = Number(payload[0].value || 0);
  return (
    <div className="dashboard-tooltip weekly-tooltip">
      <div className="dashboard-tooltip-title">{label}</div>
      <div className="dashboard-tooltip-row orange">Sales : {formatCurrency(value)}</div>
    </div>
  );
};

const InventoryHealthTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload || {};
  const count = Number(item.value || 0);
  return (
    <div className="dashboard-tooltip inventory-health-tooltip">
      <div className="dashboard-tooltip-title">{item.name}</div>
      <div className="dashboard-tooltip-row">{count.toLocaleString()} {count === 1 ? 'product' : 'products'}</div>
    </div>
  );
};

const Dashboard = () => {
  const [inventoryTooltipPosition, setInventoryTooltipPosition] = useState(undefined);
  const positionInventoryTooltip = (slice, _index, event) => {
    const svg = event.currentTarget.closest('svg');
    const bounds = svg?.getBoundingClientRect();
    if (!bounds) return;
    // The dashboard is drawn scaled on desktop; chart coordinates are unscaled, so convert the pointer to them.
    const scale = bounds.width / (svg.width?.baseVal?.value || bounds.width) || 1;
    const width = 168;
    const height = 70;
    const gap = 8;
    const pointerX = (event.clientX - bounds.left) / scale;
    const pointerY = (event.clientY - bounds.top) / scale;
    const left = bounds.left / scale;
    const viewport = window.innerWidth / scale;
    const onRight = pointerX >= slice.cx;
    let x = onRight
      ? slice.cx + slice.outerRadius + gap
      : slice.cx - slice.outerRadius - gap - width;
    let y = pointerY - height / 2;
    // Near a viewport edge, use the nearest vertical side of the ring.
    if (left + x < gap || left + x + width > viewport - gap) {
      x = Math.max(gap - left, Math.min(pointerX - width / 2, viewport - left - width - gap));
      y = pointerY < slice.cy
        ? slice.cy - slice.outerRadius - gap - height
        : slice.cy + slice.outerRadius + gap;
    }
    setInventoryTooltipPosition({ x, y });
  };
  const companyLogo = useCompanyLogo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { sidebarCollapsed, toggleSidebarCollapsed } = useSidebarCollapse();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') !== 'false'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') !== 'false'
  ));
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const toggleDropdown = () => setDropdownOpen(!dropdownOpen);

  const setInventoryOpenPersist = (next) => {
    setInventoryOpen(next);
    sessionStorage.setItem('sidebar.inventoryOpen', String(next));
  };

  const setSalesOpenPersist = (next) => {
    setSalesOpen(next);
    sessionStorage.setItem('sidebar.salesOpen', String(next));
  };

  const navigateFromSidebar = (route) => {
    const menu = document.querySelector('.sidebar .menu');
    sessionStorage.setItem('sidebar.menuScrollTop', String(menu?.scrollTop || 0));
    navigate(route);
  };



  useEffect(() => {
    requestAnimationFrame(() => {
      const savedMenuScroll = Number(sessionStorage.getItem('sidebar.menuScrollTop') || 0);
      const menu = document.querySelector('.sidebar .menu');
      if (menu) menu.scrollTop = savedMenuScroll;
    });

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);
  const menuItems = [
    { id: 'dashboard', icon: Grid, label: 'Dashboard' },
    { 
      id: 'inventory', 
      icon: Package, 
      label: 'Inventory',
      hasSubmenu: true,
      submenu: [
        { id: 'product-catalog', label: 'Product Catalog', icon: Boxes, route: '/owner/inventory/product-catalog' },
        { id: 'stock-management', label: 'Stock Management', icon: ClipboardList, route: '/owner/inventory/stock-management' },
        { id: 'inventory-status', label: 'Inventory Status', icon: AlertTriangle, route: '/owner/inventory/inventory-status' },
        { id: 'supply-procurement', label: 'Supply & Procurement', icon: Truck, route: '/owner/inventory/supply-procurement' },
        { id: 'inventory-reports', label: 'Inventory Reports', icon: FileText, route: '/owner/inventory/inventory-reports' }
      ]
    },
    { 
      id: 'sales', 
      icon: ShoppingCart, 
      label: 'Sales',
      hasSubmenu: true,
      submenu: [
        { id: 'point-of-sale', label: 'Point of Sale', icon: Tag, route: '/owner/sales/point-of-sale' },
        { id: 'transactions', label: 'Transactions', icon: FileText, route: '/owner/sales/transactions' },
        { id: 'item-replacements', label: 'Item Replacements', icon: RotateCcw, route: '/owner/sales/returns-refunds' },
        { id: 'payments-cash', label: 'Payments & Cash', icon: CreditCard, route: '/owner/sales/payments-cash' },
        { id: 'sales-reports', label: 'Sales Reports', icon: BarChart, route: '/owner/sales/sales-reports' }
      ]
    },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/owner/user-management' },
    { id: 'settings', icon: Settings, label: 'Settings', route: '/owner/settings' }
  ];

  const storedUser = (() => {
    const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
    if (!raw || raw === 'undefined') return {};
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  })();
  const userPermissions = storedUser.permissions || {};
  const normalizedRole = String(storedUser.role || '').toLowerCase();
  const isAdminUser = normalizedRole === 'admin' || normalizedRole === 'owner';

  const settingsPermissionKeys = [
    'settingsCompanyInformation',
    'settingsBranding',
    'settingsAccountsSecurity',
    'settingsSystemActivity',
    'settingsArchive'
  ];

  const menuPermissionMap = {
    dashboard: 'dashboard',
    'product-catalog': 'productCatalog',
    'stock-management': 'stockManagement',
    'inventory-status': 'inventoryStatus',
    'supply-procurement': 'supplyProcurement',
    'inventory-reports': 'inventoryReports',
    'point-of-sale': 'pointOfSale',
    transactions: 'transactions',
    'item-replacements': 'returnsRefunds',
    'payments-cash': 'paymentsCash',
    'sales-reports': 'salesReports',
    'user-management': 'userManagement',
    settings: settingsPermissionKeys
  };

  const canAccess = (key) => {
    if (isAdminUser) return true;
    const keys = Array.isArray(key) ? key : [key];
    return keys.some((permissionKey) => (
      permissionKey === 'settingsAccountsSecurity'
      || Boolean(userPermissions[permissionKey])
      || (String(permissionKey).startsWith('settings') && Boolean(userPermissions.settings))
    ));
  };

  const filteredMenuItems = menuItems.reduce((acc, item) => {
    if (item.hasSubmenu) {
      const filteredSubmenu = item.submenu.filter(
        (sub) => canAccess(menuPermissionMap[sub.id])
      );
      if (filteredSubmenu.length) {
        acc.push({ ...item, submenu: filteredSubmenu });
      }
      return acc;
    }
    if (!menuPermissionMap[item.id] || canAccess(menuPermissionMap[item.id])) {
      acc.push(item);
    }
    return acc;
  }, []);
  const [salesPeriod, setSalesPeriod] = useState('7d');

  // Every source is fetched only when the signed-in user may see that module,
  // so a restricted account never receives data it is not allowed to view. The
  // server enforces the same permissions; this simply avoids pointless calls.
  const sources = {
    inventory: canAccess(['productCatalog', 'stockManagement', 'inventoryStatus']),
    sales: canAccess(['pointOfSale', 'transactions', 'salesReports']),
    procurement: canAccess('supplyProcurement'),
    replacements: canAccess('returnsRefunds'),
    cash: canAccess('paymentsCash'),
    activity: canAccess(['settingsSystemActivity', 'settings'])
  };

  const salesParams = { startDate: shiftedBusinessKey(-62) };
  const definitions = [
    ['products', {}, productAPI.getAll, sources.inventory, 'inventory'],
    ['sales', salesParams, () => salesAPI.getAll(salesParams), sources.sales, 'sales'],
    ['purchaseOrders', {}, procurementAPI.getPurchaseOrders, sources.procurement, 'procurement'],
    ['receivings', {}, procurementAPI.getReceivings, sources.procurement, 'procurement'],
    ['replacements', { limit: 100 }, () => replacementAPI.list({ limit: 100 }), sources.replacements, 'replacements'],
    ['audit', { limit: 12 }, () => auditLogAPI.getEntries({ limit: 12 }), sources.activity, 'activity'],
    ['cashSummary', {}, () => cashAPI.getSummary({}), sources.cash, 'cash'],
    ['stockMovements', { limit: 100 }, () => stockAPI.getAll({ limit: 100 }), sources.inventory, 'movements'],
  ];
  const queries = useQueries({ queries: definitions.map(([resource, params, queryFn, allowed]) =>
    businessQueryOptions(resource, params, queryFn, { enabled: allowed, refetchInterval: 60_000 })) });
  const dashboardLoading = queries.some((query, index) => definitions[index][3] && query.isPending);
  const failures = queries.filter((query, index) => definitions[index][3] && query.error);
  const sectionErrors = Object.fromEntries(definitions.map((definition) => [definition[4],
    queries.some((query, index) => definitions[index][4] === definition[4] && definitions[index][3] && Boolean(query.error) && readableQueryData(query) === undefined)]));
  const dashboardError = failures.length
    ? getErrorMessage(failures[0].error, 'Some dashboard data could not be refreshed. Previously loaded figures may be out of date. Try again.') : '';
  const loadDashboardData = () => Promise.all(queries.map((query, index) => definitions[index][3] ? query.refetch({ cancelRefetch: false }) : null));
  const [products, sales, purchaseOrders, receivings, replacements, activity, cashSummary, stockMovements] = queries.map((query, index) => definitions[index][3] ? readableQueryData(query) : undefined);
  const dashboardPayload = useMemo(() => ({
    products: products || [], sales: sales || [], purchaseOrders: purchaseOrders || [],
    receivings: receivings || [], replacements: replacements?.replacements || [],
    activity: Array.isArray(activity) ? activity : (activity?.entries || activity?.logs || []),
    cashSummary: cashSummary || null, stockMovements: stockMovements || [],
  }), [products, sales, purchaseOrders, receivings, replacements, activity, cashSummary, stockMovements]);

  // The single derivation for every card on the redesigned dashboard. It reads
  // only from the module payloads above - nothing here mutates, recalculates
  // cash-drawer maths, or invents a value the source modules do not already
  // hold.
  const overview = useMemo(() => {
    const products = Array.isArray(dashboardPayload.products) ? dashboardPayload.products : [];
    const allSales = Array.isArray(dashboardPayload.sales) ? dashboardPayload.sales : [];
    const purchaseOrders = Array.isArray(dashboardPayload.purchaseOrders) ? dashboardPayload.purchaseOrders : [];
    const receivings = Array.isArray(dashboardPayload.receivings) ? dashboardPayload.receivings : [];
    const replacements = Array.isArray(dashboardPayload.replacements) ? dashboardPayload.replacements : [];
    const movements = Array.isArray(dashboardPayload.stockMovements) ? dashboardPayload.stockMovements : [];
    const activityEntries = Array.isArray(dashboardPayload.activity) ? dashboardPayload.activity : [];
    const cash = dashboardPayload.cashSummary;

    const todayKey = businessDateKey();
    const yesterdayKey = shiftedBusinessKey(-1);

    // Sales figures follow the same completed-sale rule the Sales Reports and
    // Transactions modules use. Replacements are separate records and never
    // reach these totals, so an exchange cannot inflate revenue.
    const completedSales = allSales.filter((sale) => String(sale?.status || '').toLowerCase() === 'completed');
    const salesOn = (key) => completedSales.filter((sale) => isSameBusinessDay(sale?.createdAt, key));
    const sumTotals = (rows) => rows.reduce((total, sale) => total + Number(sale?.total || 0), 0);
    const todaySales = salesOn(todayKey);
    const todaysSalesTotal = sumTotals(todaySales);
    const yesterdaySales = salesOn(yesterdayKey);
    const yesterdaysSalesTotal = sumTotals(yesterdaySales);
    // A comparison is only shown when yesterday actually has sales to compare
    // against; otherwise the trend is omitted rather than faked.
    const salesTrend = yesterdaySales.length
      ? { value: percentChange(todaysSalesTotal, yesterdaysSalesTotal), label: 'vs yesterday' }
      : null;
    const transactionTrend = yesterdaySales.length
      ? { value: percentChange(todaySales.length, yesterdaySales.length), label: 'vs yesterday' }
      : null;

    const periodDays = salesPeriod === 'today' ? 1 : salesPeriod === '30d' ? 30 : 7;
    const seriesKeys = Array.from({ length: periodDays }, (unused, index) => shiftedBusinessKey(-(periodDays - 1 - index)));
    const series = seriesKeys.map((key) => {
      const rows = salesOn(key);
      const [, month, day] = key.split('-');
      const stamp = new Date(`${key}T12:00:00`);
      return {
        key,
        day: `${stamp.toLocaleDateString('en-PH', { month: 'short' })} ${Number(day)}`,
        weekday: stamp.toLocaleDateString('en-PH', { weekday: 'short' }),
        month,
        value: Math.round(sumTotals(rows)),
        count: rows.length
      };
    });
    const periodTotal = series.reduce((total, point) => total + point.value, 0);
    const periodTransactions = series.reduce((total, point) => total + point.count, 0);
    const periodAverage = periodDays ? periodTotal / periodDays : 0;
    const periodHasSales = series.some((point) => point.value > 0);
    const previousKeys = Array.from({ length: periodDays }, (unused, index) => shiftedBusinessKey(-(periodDays * 2 - 1 - index)));
    const previousTotal = previousKeys.reduce((total, key) => total + sumTotals(salesOn(key)), 0);
    const previousTransactions = previousKeys.reduce((total, key) => total + salesOn(key).length, 0);
    const periodTrend = previousTotal > 0 ? percentChange(periodTotal, previousTotal) : null;
    const periodTransactionTrend = previousTransactions > 0 ? percentChange(periodTransactions, previousTransactions) : null;

    // Stock status uses the same reorder rule as Inventory Status, and each
    // product lands in exactly one bucket.
    const reorderLevelOf = (product) => effectiveReorderLevel(product?.reorderLevel ?? product?.reorderPoint);
    const outOfStock = products.filter((product) => Number(product?.stock || 0) <= 0);
    const lowStock = products.filter((product) => {
      const stock = Number(product?.stock || 0);
      return stock > 0 && stock <= reorderLevelOf(product);
    });
    const inStockCount = Math.max(0, products.length - lowStock.length - outOfStock.length);
    // Valued at cost, the same basis Inventory Reports uses.
    const inventoryValue = products.reduce(
      (total, product) => total + (Number(product?.stock || 0) * Number(product?.cost || 0)),
      0
    );
    const inventoryHealth = [
      { name: 'In stock', key: 'in', value: inStockCount, color: '#17a668' },
      { name: 'Low stock', key: 'low', value: lowStock.length, color: '#f2a20b' },
      { name: 'Out of stock', key: 'out', value: outOfStock.length, color: '#e83d46' }
    ];
    const stockShare = (count) => (products.length ? Math.round((count / products.length) * 100) : 0);

    const statusOf = (record) => String(record?.status || '').toLowerCase();
    const pendingPurchaseOrders = purchaseOrders.filter((order) => statusOf(order) === 'pending');
    const partialPurchaseOrders = purchaseOrders.filter((order) => statusOf(order) === 'partial');
    const receivedTodayOrders = purchaseOrders.filter((order) => (
      statusOf(order) === 'received' && isSameBusinessDay(order?.updatedAt || order?.receivedDate, todayKey)
    ));
    const overduePurchaseOrders = [...pendingPurchaseOrders, ...partialPurchaseOrders].filter((order) => {
      const expected = order?.expectedDelivery ? businessDateKey(order.expectedDelivery) : '';
      return expected && expected < todayKey;
    });
    const dueTodayPurchaseOrders = [...pendingPurchaseOrders, ...partialPurchaseOrders].filter((order) => (
      order?.expectedDelivery && businessDateKey(order.expectedDelivery) === todayKey
    ));

    // A receipt counts only while its order still has items outstanding; once the order is fully
    // received the alert clears instead of staying for every partial delivery ever recorded.
    const partialOrderNumbers = new Set(partialPurchaseOrders.map((order) => order?.poNumber).filter(Boolean));
    const receivingWithDiscrepancy = receivings.filter((record) => (
      Boolean(record?.hasDiscrepancy)
      || (partialOrderNumbers.has(record?.poNumber) && Array.isArray(record?.receivedItems) && record.receivedItems.some((item) => (
        Number(item?.orderedQty || 0) > 0 && Number(item?.receivedQty || 0) !== Number(item.orderedQty)
      )))
    ));
    const receivingCompletedToday = receivings.filter((record) => isSameBusinessDay(record?.receivedDate || record?.createdAt, todayKey));

    // Replacement counts come from the live replacement records, not the
    // retired assessment flags that used to live on Sale.
    const replacementsByStatus = (status) => replacements.filter((record) => record?.status === status);
    const pendingReplacements = replacementsByStatus('Pending');
    const approvedReplacements = replacementsByStatus('Approved');
    const scheduledReplacements = approvedReplacements.filter((record) => (
      record?.fulfillmentMethod === 'Delivery' && Boolean(record?.scheduledDeliveryDate)
    ));
    const movementsToday = movements.filter((movement) => isSameBusinessDay(movement?.createdAt || movement?.date, todayKey));

    // Cash attention is Payments & Cash's own verdict, never re-derived here.
    const openingCashMissing = Boolean(cash) && cash?.currentPosition?.hasOpeningCash === false;
    const cashVariance = Number(cash?.variance ?? cash?.expectedVariance ?? 0);
    const needsReconciliation = Boolean(cash) && (cash?.requiresReconciliation === true || Math.abs(cashVariance) > 0.009);

    const alerts = [];
    if (sources.inventory && outOfStock.length) {
      alerts.push({
        key: 'out-of-stock', tone: 'danger', icon: Package,
        title: `${outOfStock.length} product${outOfStock.length === 1 ? ' is' : 's are'} out of stock`,
        meta: 'Inventory • Stock attention required',
        actionLabel: 'View Products', route: '/owner/inventory/inventory-status', state: { dashboardView: 'Out of Stock' }
      });
    }
    if (sources.inventory && lowStock.length) {
      alerts.push({
        key: 'low-stock', tone: 'warning', icon: Boxes,
        title: `${lowStock.length} product${lowStock.length === 1 ? ' is' : 's are'} below reorder point`,
        meta: 'Inventory • Reorder recommended',
        actionLabel: 'View Products', route: '/owner/inventory/inventory-status', state: { dashboardView: 'Low Stock' }
      });
    }
    overduePurchaseOrders.slice(0, 2).forEach((order) => {
      alerts.push({
        key: `po-${order?._id || order?.poNumber}`, tone: 'danger', icon: FileText,
        title: `Purchase Order ${order?.poNumber || 'record'} is overdue`,
        meta: `Purchase Orders • Expected ${order?.expectedDelivery ? new Date(order.expectedDelivery).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'earlier'}`,
        actionLabel: 'View Order', route: `/owner/inventory/supply-procurement?purchaseOrder=${order._id}`
      });
    });
    if (dueTodayPurchaseOrders.length) {
      alerts.push({
        key: 'po-due-today', tone: 'info', icon: Truck,
        title: `${dueTodayPurchaseOrders.length} purchase order${dueTodayPurchaseOrders.length === 1 ? ' is' : 's are'} expected today`,
        meta: 'Purchase Orders • Delivery expected',
        actionLabel: 'View Orders', route: '/owner/inventory/supply-procurement', state: { dashboardView: 'purchase-orders', poDate: 'due-today' }
      });
    }
    if (pendingReplacements.length) {
      alerts.push({
        key: 'replacements-pending', tone: 'info', icon: RotateCcw,
        title: `${pendingReplacements.length} replacement request${pendingReplacements.length === 1 ? '' : 's'} awaiting approval`,
        meta: 'Item Replacements', actionLabel: 'Review Requests', route: '/owner/sales/returns-refunds', state: { activeTab: 'pending' }
      });
    }
    if (approvedReplacements.length) {
      alerts.push({
        key: 'replacements-approved', tone: 'warning', icon: RotateCcw,
        title: `${approvedReplacements.length} approved replacement${approvedReplacements.length === 1 ? '' : 's'} awaiting fulfillment`,
        meta: 'Item Replacements • Ready to complete',
        actionLabel: 'Review Requests', route: '/owner/sales/returns-refunds', state: { activeTab: 'approved' }
      });
    }
    if (receivingWithDiscrepancy.length) {
      alerts.push({
        key: 'receiving-discrepancy', tone: 'warning', icon: Truck,
        title: `${receivingWithDiscrepancy.length} receiving record${receivingWithDiscrepancy.length === 1 ? ' has' : 's have'} a quantity discrepancy`,
        meta: 'Receiving • For validation',
        actionLabel: 'Review Receiving', route: '/owner/inventory/supply-procurement', state: { dashboardView: 'receiving', receivingView: 'discrepancy' }
      });
    }
    if (openingCashMissing) {
      alerts.push({
        key: 'opening-cash', tone: 'warning', icon: CreditCard,
        title: 'Opening cash has not been set for today',
        meta: 'Payments & Cash • Start of day',
        actionLabel: 'Review', route: '/owner/sales/payments-cash', state: { quickAction: 'opening-cash' }
      });
    } else if (needsReconciliation) {
      alerts.push({
        key: 'cash-reconciliation', tone: 'danger', icon: CreditCard,
        title: 'Cash drawer requires reconciliation',
        meta: 'Payments & Cash • Out of balance',
        actionLabel: 'Review', route: '/owner/sales/payments-cash', state: { quickAction: 'reconcile-cash' }
      });
    }

    // Most sold items this month, counted from completed POS sale lines only.
    const monthKeyPrefix = todayKey.slice(0, 7);
    const soldThisMonth = new Map();
    completedSales.forEach((sale) => {
      if (!sale?.createdAt || businessDateKey(sale.createdAt).slice(0, 7) !== monthKeyPrefix) return;
      (Array.isArray(sale?.items) ? sale.items : []).forEach((item) => {
        const name = String(item?.name || 'Unnamed product').trim();
        soldThisMonth.set(name, (soldThisMonth.get(name) || 0) + Number(item?.quantity || 0));
      });
    });
    const topProducts = Array.from(soldThisMonth, ([name, quantity]) => ({ name, quantity }))
      .sort((left, right) => right.quantity - left.quantity)
      .slice(0, 5);
    const topProductMax = Math.max(1, ...topProducts.map((product) => product.quantity));

    // Audit entries are rendered as sentences with their real references, never
    // as raw enum names.
    const activity = activityEntries.slice(0, 5).map((entry, index) => {
      const entity = String(entry?.entity || '').toLowerCase();
      const action = String(entry?.action || '').replace(/[_-]+/g, ' ').trim();
      const readableAction = action ? action.charAt(0).toUpperCase() + action.slice(1).toLowerCase() : 'Activity';
      let detail = {};
      try { detail = entry?.details ? JSON.parse(entry.details) : {}; } catch { detail = {}; }
      const reference = entry?.reference || detail?.poNumber || detail?.code || detail?.replacementCode || '';
      const map = {
        sale: { module: 'POS', icon: ShoppingCart, tone: 'green' },
        replacement: { module: 'Item Replacements', icon: RotateCcw, tone: 'violet' },
        purchaseorder: { module: 'Purchase Orders', icon: FileText, tone: 'blue' },
        receiving: { module: 'Receiving', icon: Truck, tone: 'green' },
        product: { module: 'Inventory', icon: Package, tone: 'blue' },
        stockmovement: { module: 'Inventory', icon: Package, tone: 'blue' },
        cashadjustment: { module: 'Payments & Cash', icon: CreditCard, tone: 'red' },
        user: { module: 'User Management', icon: Users, tone: 'slate' }
      };
      const meta = map[entity.replace(/\s+/g, '')] || { module: entry?.entity || 'System', icon: ActivityIcon, tone: 'slate' };
      // A sale shows its value in place of the module name, but only when the
      // audit record actually carries one — never a fabricated figure.
      const saleAmount = entity === 'sale'
        ? [detail?.total, detail?.grandTotal, detail?.amount].map(Number).find((n) => Number.isFinite(n) && n > 0)
        : undefined;
      return {
        id: entry?._id || `${entity}-${index}`,
        icon: meta.icon,
        module: meta.module,
        tone: meta.tone || 'slate',
        amountLabel: saleAmount ? `₱${saleAmount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '',
        text: `${entry?.entity || 'Record'}${reference ? ` ${reference}` : ''} ${readableAction.toLowerCase()}`.trim(),
        time: relativeTime(entry?.createdAt || entry?.timestamp)
      };
    });

    return {
      todaysSalesTotal, todayTransactionCount: todaySales.length, salesTrend, transactionTrend,
      series, periodTotal, periodAverage, periodTransactions, periodHasSales, periodTrend, periodTransactionTrend, periodDays,
      products, inventoryValue, inventoryHealth, stockShare,
      lowStockCount: lowStock.length, outOfStockCount: outOfStock.length, inStockCount,
      pendingPurchaseOrders: pendingPurchaseOrders.length,
      partialPurchaseOrders: partialPurchaseOrders.length,
      receivedTodayOrders: receivedTodayOrders.length,
      receivingAwaiting: pendingPurchaseOrders.length + partialPurchaseOrders.length,
      receivingDiscrepancy: receivingWithDiscrepancy.length,
      receivingCompletedToday: receivingCompletedToday.length,
      pendingReplacements: pendingReplacements.length,
      approvedReplacements: approvedReplacements.length,
      scheduledReplacements: scheduledReplacements.length,
      movementsToday: movementsToday.length,
      topProducts, topProductMax,
      alerts, activity
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardPayload, salesPeriod]);

  // Cards, statuses, and actions are assembled from permissions, so a
  // restricted account simply receives a shorter list and the grid reflows.
  // Nothing is rendered disabled, and no restricted figure reaches the markup.
  const kpiCards = useMemo(() => {
    const cards = [];
    if (sources.sales) {
      cards.push({
        key: 'todays-sales', label: "TODAY'S SALES", tone: 'green', icon: ShoppingCart,
        value: formatCurrency(overview.todaysSalesTotal), trend: overview.salesTrend,
        caption: 'Completed POS sales today', route: '/owner/sales/sales-reports'
      });
      cards.push({
        key: 'transactions-today', label: 'TRANSACTIONS TODAY', tone: 'blue', icon: FileText,
        value: overview.todayTransactionCount.toLocaleString(), trend: overview.transactionTrend,
        caption: 'Completed today', route: '/owner/sales/transactions'
      });
    }
    if (sources.inventory) {
      cards.push({
        key: 'inventory-value', label: 'INVENTORY VALUE', tone: 'violet', icon: Layers,
        value: formatCurrency(overview.inventoryValue), trend: null,
        caption: `Across ${overview.products.length.toLocaleString()} active SKUs`, route: '/owner/inventory/inventory-reports'
      });
      cards.push({
        key: 'low-stock', label: 'LOW STOCK', tone: 'amber', icon: AlertTriangle,
        value: `${overview.lowStockCount.toLocaleString()} item${overview.lowStockCount === 1 ? '' : 's'}`, trend: null,
        caption: 'Below reorder point', route: '/owner/inventory/stock-management'
      });
    }
    if (sources.replacements) {
      cards.push({
        key: 'pending-replacements', label: 'PENDING REPLACEMENTS', tone: 'red', icon: RotateCcw,
        value: `${overview.pendingReplacements.toLocaleString()} request${overview.pendingReplacements === 1 ? '' : 's'}`, trend: null,
        caption: 'For approval/assessment', route: '/owner/sales/returns-refunds'
      });
    }
    return cards;
  }, [overview, sources.sales, sources.inventory, sources.replacements]);

  const operationalGroups = useMemo(() => {
    const groups = [];
    if (sources.procurement) {
      groups.push({
        key: 'purchase-orders', title: 'Purchase Orders', icon: ShoppingCart, tone: 'green', route: '/owner/inventory/supply-procurement', state: { dashboardView: 'purchase-orders' }, linkLabel: 'View Purchase Orders',
        rows: [
          { label: 'Pending', value: overview.pendingPurchaseOrders, state: { dashboardView: 'purchase-orders', poStatus: 'Pending' } },
          { label: 'Partially Received', value: overview.partialPurchaseOrders, state: { dashboardView: 'purchase-orders', poStatus: 'Partial' } },
          { label: 'Received Today', value: overview.receivedTodayOrders, state: { dashboardView: 'purchase-orders', poStatus: 'Received', poDate: 'received-today' } }
        ]
      });
      groups.push({
        key: 'receiving', title: 'Receiving', icon: Truck, tone: 'blue', route: '/owner/inventory/supply-procurement', state: { dashboardView: 'receiving' }, linkLabel: 'View Receiving',
        rows: [
          { label: 'Awaiting Completion', value: overview.receivingAwaiting, route: '/owner/inventory/supply-procurement', state: { dashboardView: 'purchase-orders', poStatus: 'Open' } },
          { label: 'With Discrepancy', value: overview.receivingDiscrepancy, state: { dashboardView: 'receiving', receivingView: 'discrepancy' } },
          { label: 'Completed Today', value: overview.receivingCompletedToday, state: { dashboardView: 'receiving', receivingView: 'completed-today' } }
        ]
      });
    }
    if (sources.replacements) {
      groups.push({
        key: 'replacements', title: 'Item Replacements', icon: RefreshCw, tone: 'blue', route: '/owner/sales/returns-refunds', state: { activeTab: 'all-replacements' }, linkLabel: 'View Replacements',
        rows: [
          { label: 'Pending', value: overview.pendingReplacements, state: { activeTab: 'pending' } },
          { label: 'Approved', value: overview.approvedReplacements, state: { activeTab: 'approved' } },
          { label: 'Scheduled for Delivery', value: overview.scheduledReplacements, state: { activeTab: 'approved' } }
        ]
      });
    }
    if (sources.inventory) {
      groups.push({
        key: 'inventory', title: 'Inventory', icon: Package, tone: 'green', route: '/owner/inventory/inventory-status', state: { dashboardView: 'All Stock' }, linkLabel: 'View Inventory',
        rows: [
          { label: 'Low Stock', value: overview.lowStockCount, state: { dashboardView: 'Low Stock' } },
          { label: 'Out of Stock', value: overview.outOfStockCount, state: { dashboardView: 'Out of Stock' } },
          { label: 'Stock Movements Today', value: overview.movementsToday, route: '/owner/inventory/stock-management', state: { dashboardView: 'movements-today' } }
        ]
      });
    }
    return groups;
  }, [overview, sources.procurement, sources.replacements, sources.inventory]);

  const quickActions = useMemo(() => {
    const actions = [];
    if (canAccess('pointOfSale')) actions.push({ key: 'new-sale', label: 'New Sale', icon: ShoppingCart, route: '/owner/sales/point-of-sale' });
    if (canAccess('supplyProcurement')) {
      actions.push({ key: 'create-po', label: 'Create Purchase Order', icon: FileText, tone: 'blue', route: '/owner/inventory/supply-procurement', state: { quickAction: 'create-purchase-order' } });
      actions.push({ key: 'receive-order', label: 'Receive Order', icon: Truck, tone: 'green', route: '/owner/inventory/supply-procurement', state: { quickAction: 'receive-order' } });
    }
    if (canAccess('returnsRefunds')) actions.push({ key: 'replacement', label: 'Replacement Request', icon: RotateCcw, tone: 'violet', route: '/owner/sales/returns-refunds', state: { quickAction: 'new-replacement' } });
    if (canAccess('stockManagement')) actions.push({ key: 'stock-adjustment', label: 'Stock Adjustment', icon: SlidersHorizontal, tone: 'slate', route: '/owner/inventory/stock-management', state: { quickAction: 'stock-adjustment' } });
    return actions;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userPermissions, isAdminUser]);

  return (
    <div className={`dashboard-container ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {sidebarOpen && <div className="overlay" onClick={toggleSidebar} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-icon">
              <img src={companyLogo} alt="David Home Finishing Center logo" />
            </div>
            <div className="logo-text">
              <h1 className="logo-title">David Home</h1>
              <p className="logo-subtitle">Finishing Center</p>
            </div>
          </div>

            <button
              type="button"
              className="sidebar-collapse-toggle sidebar-brand-toggle"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Show navigation' : 'Hide navigation'}
              title={sidebarCollapsed ? 'Show navigation' : 'Hide navigation'}
              aria-pressed={sidebarCollapsed}
            >
              <Menu size={22} />
            </button>
          <button type="button" className="sidebar-close" onClick={toggleSidebar} aria-label="Close navigation">
            <X size={20} />
          </button>
        </div>
        <nav className="menu">
          {filteredMenuItems.map((item) => {
            const Icon = item.icon;
            const isRouteActive = (route) => route && location.pathname.startsWith(route);
            const itemRoute = item.route || (item.id === 'dashboard' ? '/owner/dashboard' : undefined);
            const hasActiveSubmenu = item.hasSubmenu
              ? item.submenu.some((sub) => isRouteActive(sub.route))
              : false;
            const isActiveItem = item.hasSubmenu
              ? hasActiveSubmenu
              : isRouteActive(itemRoute);
            const isOpen = 
              (item.id === 'inventory' && inventoryOpen) ||
              (item.id === 'sales' && salesOpen);
            
            return (
              <div key={item.id}>
                <button
                  className={`menu-item ${isActiveItem ? 'active' : ''}`}
                  onClick={() => {
                    if (item.hasSubmenu) {
                      if (item.id === 'inventory') {
                        setInventoryOpenPersist(!inventoryOpen);
                      } else if (item.id === 'sales') {
                        setSalesOpenPersist(!salesOpen);
                      }
                    } else if (item.route) {
                      navigateFromSidebar(item.route);
                      if (window.innerWidth < 768) setSidebarOpen(false);
                    }
                  }}
                >
                  <Icon size={20} />
                  <span className="menu-label">{item.label}</span>
                  {item.hasSubmenu && (
                    <ChevronDown 
                      size={16} 
                      className="menu-chevron"
                      style={{
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      }} 
                    />
                  )}
                </button>
                
                {item.hasSubmenu && isOpen && item.submenu && (
                  <div className="submenu">
                    {item.submenu.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const isSubActive = isRouteActive(subItem.route);
                      return (
                        <button
                          key={subItem.id}
                          className={`submenu-item ${isSubActive ? 'active' : ''}`}
                          onClick={() => {
                            if (subItem.route) {
                              navigateFromSidebar(subItem.route);
                            }
                            if (window.innerWidth < 768) setSidebarOpen(false);
                          }}
                        >
                          <SubIcon size={16} />
                          {subItem.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="copyright">© 2026 David Home Finishing Center<br />All rights reserved</div>
        </div>
      </aside>
      <main className="main-content">
        <ScrollRevealHeader className="header">
          <div className="header-left">
            {sidebarCollapsed && (
            <button
              type="button"
              className="sidebar-collapse-toggle"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Show navigation' : 'Hide navigation'}
              title={sidebarCollapsed ? 'Show navigation' : 'Hide navigation'}
              aria-pressed={sidebarCollapsed}
            >
              <Menu size={22} />
            </button>
            )}

            <button type="button" className="menu-toggle" onClick={toggleSidebar} aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">Dashboard</h1>
              <p className="header-subtitle">Real-time overview of your inventory and sales</p>
            </div>
          </div>
          <div className="header-right">
            <NotificationBell />
            
            <AccountProfile
              containerRef={dropdownRef}
              user={storedUser}
              open={dropdownOpen}
              onToggle={toggleDropdown}
            />
          </div>
        </ScrollRevealHeader>
        <div className="content dashboard-content">
          {dashboardLoading ? (
            <LoadingSkeleton rows={8} label="Loading dashboard" />
          ) : (
            <>

          {dashboardError && (
            <SystemState
              state="error"
              compact
              title="Some dashboard widgets could not be refreshed"
              message={dashboardError}
              actionLabel="Retry dashboard"
              onAction={() => loadDashboardData()}
            />
          )}

          {/* KPI row */}
          <div className="dash-kpi-grid">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              const unavailable = sectionErrors[{
                'todays-sales': 'sales', 'transactions-today': 'sales',
                'inventory-value': 'inventory', 'low-stock': 'inventory',
                'pending-replacements': 'replacements',
              }[card.key]];
              return (
                <button type="button" className="summary-metric-card dash-kpi" key={card.key} onClick={() => navigate(card.route)}>
                  <span className={`dash-kpi-icon ${card.tone}`}><Icon size={20} /></span>
                  <span className="dash-kpi-body">
                    <span className="dash-kpi-label">{card.label}</span>
                    <span className="dash-kpi-value" title={unavailable ? 'Unavailable' : String(card.value)}>{unavailable ? 'Unavailable' : card.value}</span>
                    {!unavailable && card.trend ? (
                      <span className={`dash-kpi-trend ${card.trend.value >= 0 ? 'up' : 'down'}`}>
                        <TrendingUp size={12} style={card.trend.value < 0 ? { transform: 'rotate(180deg)' } : undefined} />
                        {formatTrend(card.trend.value)} {card.trend.label}
                      </span>
                    ) : <span className="dash-kpi-caption">{unavailable ? 'Retry dashboard to load this figure' : card.caption}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sales, attention and quick actions */}
          <div className="dash-row dash-row-main">
            {sources.sales && (
              <section className="dash-card dash-sales">
                <div className="dash-card-head">
                  <div className="dash-card-title">
                    <span className="dash-card-icon blue"><BarChart size={18} /></span>
                    <div><h3>Sales Overview</h3><p>Total sales and transactions over time</p></div>
                  </div>
                  <div className="dash-period">
                    {[['today', 'Today'], ['7d', '7 Days'], ['30d', '30 Days']].map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={salesPeriod === value ? 'active' : ''}
                        onClick={() => setSalesPeriod(value)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
                {sectionErrors.sales ? (
                  <SystemState state="error" compact title="Unable to load sales data" message="Sales figures could not be retrieved." actionLabel="Retry" onAction={() => loadDashboardData()} />
                ) : overview.periodHasSales ? (
                  <>
                    <div className="dash-chart">
                      <ResponsiveContainer debounce={50} width="100%" height="100%">
                        <RechartsAreaChart data={overview.series} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="dashSalesFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2f80c9" stopOpacity={0.24} />
                              <stop offset="100%" stopColor="#2f80c9" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="#e6ebf2" strokeDasharray="4 5" vertical={false} />
                          <XAxis
                            dataKey="day"
                            axisLine={false}
                            tickLine={false}
                            interval="preserveStartEnd"
                            tickMargin={10}
                            tick={({ x, y, payload, index }) => {
                              const point = overview.series[index] || {};
                              return (
                                <g transform={`translate(${x},${y})`}>
                                  <text x={0} y={0} dy={12} textAnchor="middle" fill="#66758c" fontSize={11}>{payload.value}</text>
                                  <text x={0} y={0} dy={26} textAnchor="middle" fill="#94a3b8" fontSize={10}>{point.weekday}</text>
                                </g>
                              );
                            }}
                            height={42}
                          />
                          <YAxis axisLine={false} tickLine={false} width={54} tick={{ fill: '#66758c', fontSize: 11 }} tickFormatter={formatPesoAxis} />
                          <RechartsTooltip content={<WeeklyTooltip />} />
                          <Area type="monotone" dataKey="value" stroke="#2f80c9" strokeWidth={2.2} fill="url(#dashSalesFill)" dot={{ r: 3, fill: '#2f80c9', strokeWidth: 0 }} activeDot={{ r: 5 }} />
                        </RechartsAreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="dash-sales-summary">
                      <div>
                        <strong>{formatCurrency(overview.periodTotal)}</strong>
                        <span>Total Sales{overview.periodDays > 1 ? ` (Last ${overview.periodDays} days)` : ''}</span>
                        {overview.periodTrend !== null && (
                          <em className={overview.periodTrend >= 0 ? 'up' : 'down'}>
                            <TrendingUp size={12} style={overview.periodTrend < 0 ? { transform: 'rotate(180deg)' } : undefined} />
                            {formatTrend(overview.periodTrend)}
                          </em>
                        )}
                      </div>
                      <div>
                        <strong>{formatCurrency(overview.periodAverage)}</strong>
                        <span>Average Daily Sales</span>
                      </div>
                      <div>
                        <strong>{overview.periodTransactions.toLocaleString()}</strong>
                        <span>Total Transactions</span>
                        {overview.periodTransactionTrend !== null && (
                          <em className={overview.periodTransactionTrend >= 0 ? 'up' : 'down'}>
                            <TrendingUp size={12} style={overview.periodTransactionTrend < 0 ? { transform: 'rotate(180deg)' } : undefined} />
                            {formatTrend(overview.periodTransactionTrend)}
                          </em>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <SystemState state="empty" compact icon={BarChart} title="No completed sales for this period" message="Sales completed in POS will appear here." actionLabel="Open POS" onAction={() => navigate('/owner/sales/point-of-sale')} actionIcon={ShoppingCart} />
                )}
              </section>
            )}

            <section className="dash-card dash-attention">
              <div className="dash-card-head">
                <div className="dash-card-title">
                  <span className="dash-card-icon red"><Bell size={18} /></span>
                  <div>
                    <h3>Needs Attention</h3>
                    <p>Items that may require your action</p>
                  </div>
                </div>
                {overview.alerts.length > 0 && (
                  <button type="button" className="dash-card-link plain" onClick={() => navigate('/owner/notifications')}>View all</button>
                )}
              </div>
              {overview.alerts.length ? (
                <div className="dash-alert-list">
                  {overview.alerts.slice(0, 5).map((alert) => {
                    const Icon = alert.icon;
                    return (
                      <button type="button" className={`dash-alert ${alert.tone}`} key={alert.key} onClick={() => navigate(alert.route, alert.state ? { state: alert.state } : undefined)} title={alert.actionLabel}>
                        <span className="dash-alert-icon"><Icon size={17} /></span>
                        <span className="dash-alert-copy">
                          <strong>{alert.title}</strong>
                          <small>{alert.meta}</small>
                        </span>
                        <ArrowRight size={16} className="dash-alert-chevron" />
                      </button>
                    );
                  })}
                </div>
              ) : failures.length ? (
                <SystemState state="error" compact title="Attention items could not be verified" message="Some data could not be refreshed. Retry to check current alerts." actionLabel="Retry" onAction={loadDashboardData} />
              ) : (
                <SystemState state="empty" compact icon={CheckCircle2} title="You're all caught up" message="No items currently require attention." />
              )}
            </section>

            {quickActions.length > 0 && (
              <section className="dash-card dash-quick">
                <div className="dash-card-head">
                  <div className="dash-card-title">
                    <span className="dash-card-icon amber"><Zap size={18} /></span>
                    <div><h3>Quick Actions</h3><p>Frequently used actions</p></div>
                  </div>
                </div>
                <div className="dash-quick-list">
                  {quickActions.map((action, index) => {
                    const Icon = action.icon;
                    return (
                      <button
                        type="button"
                        key={action.key}
                        className={`dash-quick-btn ${index === 0 ? 'primary' : action.tone || ''}`}
                        onClick={() => navigate(action.route, action.state ? { state: action.state } : undefined)}
                      >
                        <Icon size={17} />
                        <span>{action.label}</span>
                        <ArrowRight size={15} />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Operations and inventory, followed by products and activity */}
          <div className="dash-row dash-row-secondary">
            {operationalGroups.length > 0 && (
              <section className="dash-card dash-operations">
                <div className="dash-card-head">
                  <div className="dash-card-title">
                    <span className="dash-card-icon blue"><ClipboardList size={18} /></span>
                    <div><h3>Operational Status</h3><p>Current status across key modules</p></div>
                  </div>
                  <button type="button" className="dash-card-link plain" onClick={() => navigate('/owner/inventory/inventory-reports')}>View all</button>
                </div>
                <div className="dash-ops-grid">
                  {operationalGroups.map((group) => {
                    const Icon = group.icon;
                    return (
                      <div className="dash-ops-group" key={group.key}>
                        <div className={`dash-ops-title tone-${group.tone || 'blue'}`}><Icon size={17} />{group.title}</div>
                        <div className="dash-ops-rows">
                          {group.rows.map((row) => (
                            <button type="button" className="dash-ops-row" key={row.label} onClick={() => navigate(row.route || group.route, { state: row.state || group.state })}>
                              <b>{sectionErrors[{'purchase-orders': 'procurement', receiving: 'procurement', replacements: 'replacements', inventory: 'inventory'}[group.key]] || (group.key === 'inventory' && row.label === 'Stock Movements Today' && sectionErrors.movements) ? 'Unavailable' : row.value}</b><span>{row.label}</span>
                            </button>
                          ))}
                        </div>
                        <button type="button" className="dash-ops-link" onClick={() => navigate(group.route, { state: group.state })}>
                          {group.linkLabel} <ArrowRight size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

                {sources.inventory && (
                  <section className="dash-card dash-inventory">
                    <div className="dash-card-head">
                      <div className="dash-card-title">
                        <span className="dash-card-icon blue"><Package size={18} /></span>
                        <div><h3>Inventory Health</h3><p>Current stock status across all products</p></div>
                      </div>
                      {!sectionErrors.inventory && overview.products.length > 0 && (
                        <div className="dash-total-chip">
                          <span>Total Products</span>
                          <strong>{overview.products.length.toLocaleString()}</strong>
                        </div>
                      )}
                    </div>
                    {sectionErrors.inventory ? (
                      <SystemState state="error" compact title="Unable to load inventory" message="Stock status could not be retrieved." actionLabel="Retry" onAction={() => loadDashboardData()} />
                    ) : overview.products.length ? (
                      <>
                        <div className="dash-inventory-body">
                          <div className="dash-donut">
                            <ResponsiveContainer debounce={50} width="100%" height="100%">
                              <RechartsPieChart>
                                <Pie data={overview.inventoryHealth} dataKey="value" innerRadius="66%" outerRadius="96%" paddingAngle={2} stroke="none"
                                  onMouseEnter={positionInventoryTooltip} onMouseMove={positionInventoryTooltip}>
                                  {overview.inventoryHealth.map((slice) => <Cell key={slice.key} fill={slice.color} />)}
                                </Pie>
                                <RechartsTooltip
                                  content={<InventoryHealthTooltip />}
                                  position={inventoryTooltipPosition}
                                  isAnimationActive={false}
                                  allowEscapeViewBox={{ x: true, y: true }}
                                  wrapperStyle={{ zIndex: 2 }}
                                />
                              </RechartsPieChart>
                            </ResponsiveContainer>
                            <div className="dash-donut-center">
                              <strong>{overview.products.length.toLocaleString()}</strong>
                              <span>products</span>
                            </div>
                          </div>
                          <ul className="dash-legend">
                            {overview.inventoryHealth.map((slice) => {
                              const share = overview.stockShare(slice.value);
                              return (
                                <li key={slice.key}>
                                  <div className="dash-legend-head">
                                    <i style={{ background: slice.color }} />
                                    <span>{slice.name}</span>
                                    <strong>{slice.value.toLocaleString()}</strong>
                                    <em>{share}%</em>
                                  </div>
                                  <div className="dash-legend-bar">
                                    <div style={{ width: `${Math.min(100, Math.max(share > 0 ? 4 : 0, share))}%`, background: slice.color }} />
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                        <div className="dash-inventory-note">
                          <Warehouse size={24} />
                          <p>Monitor your stock levels to avoid disruptions and ensure products are always available.</p>
                        </div>
                        <button type="button" className="dash-card-link" onClick={() => navigate('/owner/inventory/inventory-reports')}>
                          View Inventory Reports <ArrowRight size={15} />
                        </button>
                      </>
                    ) : (
                      <SystemState state="empty" compact icon={Package} title="No products to evaluate" message="Add a product to start tracking inventory health." actionLabel="Product Catalog" onAction={() => navigate('/owner/inventory/product-catalog')} actionIcon={Package} />
                    )}
                  </section>
                )}

                {sources.sales && (
                  <section className="dash-card dash-top-products">
                    <div className="dash-card-head">
                      <div className="dash-card-title">
                        <span className="dash-card-icon blue"><BarChart size={18} /></span>
                        <div><h3>Top Products by Quantity</h3><p>Most sold items this month</p></div>
                      </div>
                      <button type="button" className="dash-card-link plain" onClick={() => navigate('/owner/sales/sales-reports')}>View all</button>
                    </div>
                    {sectionErrors.sales ? (
                      <SystemState state="error" compact title="Unable to load sales data" message="Product sales could not be retrieved." actionLabel="Retry" onAction={() => loadDashboardData()} />
                    ) : overview.topProducts.length ? (
                      <ol className="dash-top-list">
                        {overview.topProducts.map((product, index) => (
                          <li key={product.name}>
                            <span className="dash-top-rank">{index + 1}</span>
                            <span className="dash-top-name" title={product.name}>{product.name}</span>
                            <span className="dash-top-bar">
                              <i style={{ width: `${Math.max(6, Math.round((product.quantity / overview.topProductMax) * 100))}%` }} />
                            </span>
                            <b>{product.quantity.toLocaleString()}</b>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <SystemState state="empty" compact icon={Package} title="No products sold this month" message="Completed sales will rank products here." />
                    )}
                  </section>
                )}
              {/* Activity pairs with product rankings. */}
              <section className="dash-card dash-activity">
                <div className="dash-card-head">
                  <div className="dash-card-title">
                    <span className="dash-card-icon green"><Clock size={18} /></span>
                    <div><h3>Recent Activity</h3><p>Latest system activities across all modules</p></div>
                  </div>
                  {sources.activity && (
                    <button type="button" className="dash-card-link" onClick={() => navigate('/owner/settings?tab=activity')}>
                      View System Activity <ArrowRight size={15} />
                    </button>
                  )}
                </div>
                {sectionErrors.activity ? (
                  <SystemState state="error" compact title="Unable to load activity" message="System activity could not be retrieved." actionLabel="Retry" onAction={() => loadDashboardData()} />
                ) : overview.activity.length ? (
                  <ul className="dash-activity-strip">
                    {overview.activity.map((entry) => {
                      const Icon = entry.icon;
                      return (
                        <li key={entry.id}>
                          <span className={`dash-activity-icon ${entry.tone}`}><Icon size={16} /></span>
                          <div>
                            <strong>{entry.text}</strong>
                            <small>{[entry.amountLabel || entry.module, entry.time].filter(Boolean).join(' \u2022 ')}</small>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <SystemState state="empty" compact icon={ActivityIcon} title="No recent activity yet" message="Recorded system activity will appear here." />
                )}
              </section>
          </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
export default Dashboard;
