import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Menu, X, Bell, TrendingUp, Package, Users, ShoppingCart, DollarSign, 
  AlertTriangle, Sparkles, ChevronDown, FileText, LogOut, User, 
  Grid, Settings, Tag, ClipboardList, Boxes, Truck, RotateCcw, 
  CreditCard, BarChart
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
import { authAPI, procurementAPI, productAPI, salesAPI } from '../../services/api';
import { confirmAction } from '../../services/notify';
import { useOwnerNotifications } from '../../hooks/useOwnerNotifications';
import { useCompanyLogo } from '../../hooks/useCompanyLogo';
import './CSS/CSS.css';

const WEEK_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const formatCurrency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const formatPesoAxis = (value) => {
  const amount = Number(value || 0);
  if (Math.abs(amount) < 1000) return formatCurrency(amount);
  return `₱${Number(amount / 1000).toLocaleString('en-PH', { maximumFractionDigits: 1 })}k`;
};

const getNiceWeeklyAxisMax = (value) => {
  const amount = Math.max(0, Number(value || 0));
  if (amount <= 0) return 1000;

  const targetStep = (amount * 1.15) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const normalized = targetStep / magnitude;
  const niceMultiplier = normalized <= 1
    ? 1
    : normalized <= 2
      ? 2
      : normalized <= 2.5
        ? 2.5
        : normalized <= 5
          ? 5
          : 10;

  return niceMultiplier * magnitude * 4;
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

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const startOfWeekMonday = (inputDate = new Date()) => {
  const d = new Date(inputDate);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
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
  const companyLogo = useCompanyLogo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') === 'true'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') === 'true'
  ));
  const dropdownRef = useRef(null);
  const notificationRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const {
    notifications,
    unreadCount,
    handleNotificationClick,
    handleViewAllNotifications
  } = useOwnerNotifications();

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const toggleDropdown = () => setDropdownOpen(!dropdownOpen);
  const toggleNotification = () => setNotificationOpen(!notificationOpen);

  const setInventoryOpenPersist = (next) => {
    setInventoryOpen(next);
    sessionStorage.setItem('sidebar.inventoryOpen', String(next));
  };

  const setSalesOpenPersist = (next) => {
    setSalesOpen(next);
    sessionStorage.setItem('sidebar.salesOpen', String(next));
  };

  const handleLogout = async () => {
    const confirmLogout = await confirmAction({
      title: 'Logout?',
      text: 'Are you sure you want to logout?',
      confirmText: 'Logout',
      cancelText: 'Stay'
    });
    if (confirmLogout) {
      try {
        // Call logout endpoint to invalidate JWT token on server
        await authAPI.logout();
      } catch (error) {
        console.error('Logout error:', error);
      } finally {
        // Clear all storage to prevent back-history access
        localStorage.clear();
        sessionStorage.clear();
        navigate('/');
      }
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setNotificationOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setNotificationOpen(false);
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

  const fullName = (storedUser && (storedUser.fullName || storedUser.name || storedUser.email)) || '';
  const nameParts = fullName.trim().split(' ').filter(Boolean);
  const firstName = nameParts[0] || 'User';
  const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';
  const displayName = lastName ? `${firstName} ${lastName}` : firstName;
  const avatarText = lastName
    ? `${firstName.charAt(0).toUpperCase()}${lastName.charAt(0).toUpperCase()}`
    : firstName.charAt(0).toUpperCase();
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
      Boolean(userPermissions[permissionKey])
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
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardPayload, setDashboardPayload] = useState({
    products: [],
    sales: [],
    purchaseOrders: [],
    receivings: []
  });

  const loadDashboardData = async ({ silent = false } = {}) => {
    if (!silent) setDashboardLoading(true);
    setDashboardError('');
    try {
      const [productsRes, salesRes, purchaseOrdersRes, receivingsRes] = await Promise.allSettled([
        productAPI.getAll(),
        salesAPI.getAll(),
        procurementAPI.getPurchaseOrders(),
        procurementAPI.getReceivings()
      ]);

      const products = productsRes.status === 'fulfilled' ? (productsRes.value || []) : [];
      const sales = salesRes.status === 'fulfilled' ? (salesRes.value || []) : [];
      const purchaseOrders = purchaseOrdersRes.status === 'fulfilled' ? (purchaseOrdersRes.value || []) : [];
      const receivings = receivingsRes.status === 'fulfilled' ? (receivingsRes.value || []) : [];

      if (productsRes.status === 'rejected' && salesRes.status === 'rejected') {
        throw new Error('Unable to load dashboard data. Please refresh and try again.');
      }

      setDashboardPayload({ products, sales, purchaseOrders, receivings });
    } catch (error) {
      setDashboardError(error?.message || 'Failed to load dashboard data.');
    } finally {
      if (!silent) setDashboardLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      loadDashboardData({ silent: true });
    }, 30000);
    return () => clearInterval(intervalId);
  }, []);

  const computed = useMemo(() => {
    const products = Array.isArray(dashboardPayload.products) ? dashboardPayload.products : [];
    const allSales = Array.isArray(dashboardPayload.sales) ? dashboardPayload.sales : [];
    const purchaseOrders = Array.isArray(dashboardPayload.purchaseOrders) ? dashboardPayload.purchaseOrders : [];
    const receivings = Array.isArray(dashboardPayload.receivings) ? dashboardPayload.receivings : [];
    const isRevenueSale = (sale) => {
      const status = String(sale?.status || '').toLowerCase();
      const hasReplacementItems = Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0;
      const hasIssuedReplacementItems = Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0;
      const isReplacementSale = hasReplacementItems || hasIssuedReplacementItems;
      return status === 'completed'
        || (isReplacementSale && ['approved', 'returned', 'partial return', 'partial-return'].includes(status));
    };
    const sales = allSales.filter(isRevenueSale);
    const today = startOfToday();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevMonthEnd = new Date(monthStart.getTime() - 1);

    const salesTotal = (start, end) => sales.reduce((sum, sale) => {
      const createdAt = new Date(sale?.createdAt);
      if (createdAt >= start && createdAt < end) return sum + Number(sale?.total || 0);
      return sum;
    }, 0);

    const todaysSales = salesTotal(today, tomorrow);
    const yesterdaysSales = salesTotal(yesterday, today);
    const monthSales = salesTotal(monthStart, tomorrow);
    const prevMonthSales = salesTotal(prevMonthStart, prevMonthEnd);

    const totalProducts = products.length;
    const lowStockCount = products.filter((product) => {
      const stock = Number(product?.stock || 0);
      const reorderLevel = Math.max(Number(product?.reorderLevel ?? product?.reorderPoint ?? 26), 26);
      return stock > 0 && stock <= reorderLevel;
    }).length;
    const outOfStockCount = products.filter((product) => Number(product?.stock || 0) <= 0).length;
    const inStockCount = Math.max(0, totalProducts - lowStockCount - outOfStockCount);
    const inventoryHealthData = [
      { name: 'In stock', value: inStockCount, color: '#17a668' },
      { name: 'Low stock', value: lowStockCount, color: '#f2a20b' },
      { name: 'Out of stock', value: outOfStockCount, color: '#e83d46' }
    ];
    const inventoryValue = products.reduce(
      (sum, product) => sum + (Number(product?.stock || 0) * Number(product?.price || 0)),
      0
    );

    const weekStart = startOfWeekMonday(today);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);
    const weeklySalesMap = WEEK_SHORT.reduce((acc, day) => ({ ...acc, [day]: 0 }), {});
    sales.forEach((sale) => {
      const createdAt = new Date(sale?.createdAt);
      if (createdAt < weekStart || createdAt >= weekEnd) return;
      const jsDay = createdAt.getDay();
      const weekIndex = jsDay === 0 ? 6 : jsDay - 1;
      const key = WEEK_SHORT[weekIndex];
      weeklySalesMap[key] += Number(sale?.total || 0);
    });
    const weeklyData = WEEK_SHORT.map((day) => ({ day, value: Math.round(weeklySalesMap[day] || 0) }));
    const weeklyMaxValue = Math.max(0, ...weeklyData.map((d) => d.value));
    const weeklyYAxisMax = getNiceWeeklyAxisMax(weeklyMaxValue);

    const monthlyProductSales = new Map();
    sales.forEach((sale) => {
      const createdAt = new Date(sale?.createdAt);
      if (createdAt < monthStart || createdAt >= tomorrow) return;
      (Array.isArray(sale?.items) ? sale.items : []).forEach((item) => {
        const name = String(item?.name || 'Unnamed product').trim();
        monthlyProductSales.set(name, (monthlyProductSales.get(name) || 0) + Number(item?.quantity || 0));
      });
    });
    const topProducts = Array.from(monthlyProductSales, ([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
    const topProductMax = Math.max(1, ...topProducts.map((product) => product.quantity));

    const recentTransactions = [...sales]
      .sort((a, b) => new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0))
      .slice(0, 5)
      .map((sale) => {
        const createdAt = sale?.createdAt ? new Date(sale.createdAt) : null;
        const rawId = sale?._id?.toString?.() || String(sale?._id || '');
        const year = createdAt?.getFullYear() || new Date().getFullYear();
        return {
          id: rawId || `${year}-${createdAt?.getTime() || 'unknown'}`,
          code: `TXN-${year}-${rawId.slice(-4).toUpperCase() || '0000'}`,
          time: createdAt
            ? createdAt.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
            : '-',
          payment: sale?.paymentMethod || 'Cash',
          total: Number(sale?.total || 0)
        };
      });

    const openPurchaseOrders = purchaseOrders.filter((order) => ['pending', 'partial'].includes(String(order?.status || '').toLowerCase()));
    const overduePurchaseOrders = openPurchaseOrders.filter((order) => {
      const expected = order?.expectedDelivery ? new Date(order.expectedDelivery) : null;
      return expected && !Number.isNaN(expected.getTime()) && expected < today;
    });
    const dueSoonLimit = new Date(today);
    dueSoonLimit.setDate(today.getDate() + 7);
    const dueSoonPurchaseOrders = openPurchaseOrders.filter((order) => {
      const expected = order?.expectedDelivery ? new Date(order.expectedDelivery) : null;
      return expected && !Number.isNaN(expected.getTime()) && expected >= today && expected < dueSoonLimit;
    });
    const replacementCases = allSales.filter((sale) => Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0);
    const pendingReplacementAssessments = replacementCases.filter((sale) => String(sale?.assessmentStatus || 'Pending').toLowerCase() === 'pending');
    const approvedReplacementReleases = replacementCases.filter((sale) => {
      const approved = String(sale?.status || '').toLowerCase() === 'approved';
      return approved && (!Array.isArray(sale?.issuedReplacementItems) || sale.issuedReplacementItems.length === 0);
    });
    const receivedThisMonth = receivings.filter((record) => {
      const receivedAt = new Date(record?.receivedDate || record?.createdAt || 0);
      return receivedAt >= monthStart && receivedAt < tomorrow;
    });
    const receivedUnitsThisMonth = receivedThisMonth.reduce((sum, record) => (
      sum + (Array.isArray(record?.receivedItems)
        ? record.receivedItems.reduce((itemSum, item) => itemSum + Number(item?.receivedQty || 0), 0)
        : Number(record?.items || 0))
    ), 0);
    const procurementStatus = ['Pending', 'Partial', 'Received'].map((status) => ({
      status,
      count: purchaseOrders.filter((order) => String(order?.status || '').toLowerCase() === status.toLowerCase()).length
    }));
    const recentReceivings = [...receivings]
      .sort((a, b) => new Date(b?.receivedDate || b?.createdAt || 0) - new Date(a?.receivedDate || a?.createdAt || 0))
      .slice(0, 4)
      .map((record) => ({
        id: record?._id || `${record?.poNumber}-${record?.receivedDate}`,
        poNumber: record?.poNumber || 'No PO number',
        receivedBy: record?.receivedBy || 'Not recorded',
        items: Array.isArray(record?.receivedItems)
          ? record.receivedItems.reduce((sum, item) => sum + Number(item?.receivedQty || 0), 0)
          : Number(record?.items || 0),
        date: record?.receivedDate
          ? new Date(record.receivedDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })
          : '-'
      }));

    const statCards = [
      {
        key: 'today-sales',
        label: "Today's Sales",
        value: formatCurrency(todaysSales),
        change: `${formatTrend(percentChange(todaysSales, yesterdaysSales))} vs yesterday`,
        changeType: percentChange(todaysSales, yesterdaysSales) >= 0 ? 'positive' : 'negative',
        iconClass: 'success',
        icon: DollarSign
      },
      {
        key: 'month-sales',
        label: 'Monthly Sales',
        value: formatCurrency(monthSales),
        change: `${formatTrend(percentChange(monthSales, prevMonthSales))} vs last month`,
        changeType: percentChange(monthSales, prevMonthSales) >= 0 ? 'positive' : 'negative',
        iconClass: 'blue',
        icon: TrendingUp
      },
      {
        key: 'transactions',
        label: 'Total Transactions',
        value: sales.length.toLocaleString(),
        change: `${sales.filter((sale) => new Date(sale?.createdAt) >= monthStart).length} completed this month`,
        changeType: 'positive',
        iconClass: 'warning',
        icon: FileText
      }
    ];

    return {
      statCards,
      weeklyData,
      weeklyYAxisMax,
      totalProducts,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      inventoryHealthData,
      inventoryValue,
      topProducts,
      topProductMax,
      recentTransactions,
      openPurchaseOrders: openPurchaseOrders.length,
      overduePurchaseOrders: overduePurchaseOrders.length,
      dueSoonPurchaseOrders: dueSoonPurchaseOrders.length,
      pendingReplacementAssessments: pendingReplacementAssessments.length,
      approvedReplacementReleases: approvedReplacementReleases.length,
      receivedThisMonth: receivedThisMonth.length,
      receivedUnitsThisMonth,
      procurementStatus,
      recentReceivings
    };
  }, [dashboardPayload]);

  const weeklyTicks = useMemo(() => {
    const max = Math.max(1000, Number(computed.weeklyYAxisMax || 1000));
    const step = max / 4;
    return [0, step, step * 2, step * 3, step * 4];
  }, [computed.weeklyYAxisMax]);

  return (
    <div className="dashboard-container">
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
          <button className="sidebar-close" onClick={toggleSidebar}>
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
              (item.id === 'inventory' && (inventoryOpen || hasActiveSubmenu)) ||
              (item.id === 'sales' && (salesOpen || hasActiveSubmenu));
            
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
                      navigate(item.route);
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
                              navigate(subItem.route);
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
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={toggleSidebar}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">Dashboard</h1>
              <p className="header-subtitle">Real-time overview of your inventory and sales</p>
            </div>
          </div>
          <div className="header-right">
            <div className="notification-wrapper" ref={notificationRef}>
              <button className="notification-btn" onClick={toggleNotification}>
                <Bell size={18} />
                {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
              </button>
              
              {notificationOpen && (
                <div className="notification-panel">
                  <div className="notification-panel-header">
                    <h3>Notifications</h3>
                  </div>
                  <div className="notification-list">
                    {notifications.map((notification) => (
                      <div 
                        key={notification.id} 
                        className={`notification-item ${notification.type} ${notification.unread ? 'unread' : ''}`}
                        onClick={() => handleNotificationClick(notification, () => setNotificationOpen(false))}
                      >
                        <div className="notification-content">
                          <div className="notification-title">{notification.title}</div>
                          <div className="notification-description">{notification.description}</div>
                          <div className="notification-time">{notification.time}</div>
                        </div>
                        {notification.unread && <div className="unread-dot"></div>}
                      </div>
                    ))}
                  </div>
                  <button className="view-all-notifications" onClick={() => handleViewAllNotifications(() => setNotificationOpen(false))}>View all notifications</button>
                </div>
              )}
            </div>
            
            <div className="user-dropdown" ref={dropdownRef}>
              <div className="user-chip" onClick={toggleDropdown}>
                <div className="user-avatar-header">{avatarText}</div>
                <span className="user-name-header">{displayName}</span>
                <ChevronDown size={16} />
              </div>
              {dropdownOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-divider"></div>
                  <button className="dropdown-item danger" onClick={handleLogout}>
                    <LogOut size={16} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="content dashboard-content">
          {(dashboardLoading || dashboardError) && (
            <div className={`dashboard-data-status ${dashboardError ? 'error' : ''}`} role="status">
              {dashboardError || 'Updating dashboard data...'}
            </div>
          )}
          <div className="stats-grid dashboard-stats-grid">
            {computed.statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div className="dashboard-card" key={card.key}>
                  <div className="stat-content-wrapper">
                    <div className="stat-content">
                      <div className="stat-label">{card.label}</div>
                      <div className="stat-value">{card.value}</div>
                      <div className={`stat-change ${card.changeType}`}>
                        <TrendingUp size={14} style={card.changeType === 'negative' ? { transform: 'rotate(180deg)' } : undefined} />
                        {card.change}
                      </div>
                    </div>
                    <div className={`stat-icon-wrapper ${card.iconClass}`}>
                      <Icon size={20} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <section className="dashboard-section" aria-labelledby="dashboard-sales-heading">
            <h2 id="dashboard-sales-heading" className="dashboard-section-label">Sales</h2>
            <div className="charts-row dashboard-sales-grid">
            <ChartCard
              title="Sales performance"
              subtitle="Daily sales, this week"
              onAction={() => navigate('/owner/sales/sales-reports')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <RechartsAreaChart data={computed.weeklyData} margin={{ top: 16, right: 10, left: 4, bottom: 4 }}>
                  <defs>
                    <linearGradient id="dashboardSalesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2f80c9" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#2f80c9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#d8e0ea" strokeDasharray="4 5" vertical={false} />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#66758c', fontSize: 12 }}
                  />
                  <YAxis
                    domain={[0, computed.weeklyYAxisMax]}
                    ticks={weeklyTicks}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#66758c', fontSize: 12 }}
                    tickFormatter={formatPesoAxis}
                  />
                  <RechartsTooltip
                    content={<WeeklyTooltip />}
                    cursor={{ stroke: '#9db7d4', strokeDasharray: '4 4' }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#2f80c9"
                    strokeWidth={3}
                    fill="url(#dashboardSalesFill)"
                    dot={{ r: 4, fill: '#2f80c9', stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#f5b51b', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </RechartsAreaChart>
              </ResponsiveContainer>
            </ChartCard>
              <div className="dashboard-chart dashboard-top-products">
                <div className="chart-header">
                  <div>
                    <h3 className="chart-title">Top-selling products</h3>
                    <p className="chart-subtitle">Top 5 by quantity sold, this month</p>
                  </div>
                  <button className="chart-action" onClick={() => navigate('/owner/sales/sales-reports')}>View all</button>
                </div>
                <div className="dashboard-product-list">
                  {computed.topProducts.length ? computed.topProducts.map((product) => (
                    <div className="dashboard-product-row" key={product.name}>
                      <span className="dashboard-product-name" title={product.name}>{product.name}</span>
                      <div className="dashboard-product-track" aria-label={`${product.name}: ${product.quantity} sold`}>
                        <span style={{ width: `${Math.max(12, (product.quantity / computed.topProductMax) * 100)}%` }} />
                      </div>
                      <strong>{product.quantity}</strong>
                    </div>
                  )) : (
                    <div className="dashboard-empty-state">No product sales recorded this month.</div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="dashboard-section" aria-labelledby="dashboard-inventory-heading">
            <h2 id="dashboard-inventory-heading" className="dashboard-section-label">Inventory</h2>
            <div className="dashboard-inventory-grid">
              <div className="dashboard-panel dashboard-health-panel">
                <h3>Inventory health</h3>
                <div className="dashboard-health-content">
                  <div className={`dashboard-health-chart ${computed.totalProducts === 0 ? 'empty' : ''}`}>
                    {computed.totalProducts > 0 && (
                      <ResponsiveContainer width="100%" height="100%">
                        <RechartsPieChart>
                          <Pie
                            data={computed.inventoryHealthData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="64%"
                            outerRadius="88%"
                            paddingAngle={2}
                            stroke="#f8fafc"
                            strokeWidth={2}
                          >
                            {computed.inventoryHealthData.map((item) => (
                              <Cell key={item.name} fill={item.color} />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            content={<InventoryHealthTooltip />}
                            offset={20}
                            allowEscapeViewBox={{ x: true, y: true }}
                            wrapperStyle={{ outline: 'none', zIndex: 5 }}
                          />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                    )}
                    <div className="dashboard-health-center">
                      <strong>{computed.totalProducts}</strong>
                      <span>products</span>
                    </div>
                  </div>
                  <div className="dashboard-health-legend">
                    <div><span className="health-dot in-stock" />In stock <strong>{computed.inStockCount}</strong></div>
                    <div><span className="health-dot low-stock" />Low stock <strong>{computed.lowStockCount}</strong></div>
                    <div><span className="health-dot out-stock" />Out of stock <strong>{computed.outOfStockCount}</strong></div>
                  </div>
                </div>
              </div>

              <div className="dashboard-panel dashboard-alerts-panel">
                <div className="dashboard-panel-heading">
                  <h3>Inventory alerts</h3>
                  <button className="chart-action" onClick={() => navigate('/owner/inventory/stock-management')}>Manage stock</button>
                </div>
                <button className="dashboard-alert-row danger" onClick={() => navigate('/owner/inventory/inventory-status')}>
                  <span className="dashboard-alert-icon"><Package size={19} /></span>
                  <span><strong>Out of stock</strong><small>Unavailable for sale - restock now</small></span>
                  <b>{computed.outOfStockCount}</b>
                </button>
                <button className="dashboard-alert-row warning" onClick={() => navigate('/owner/inventory/inventory-status')}>
                  <span className="dashboard-alert-icon"><AlertTriangle size={19} /></span>
                  <span><strong>Low stock</strong><small>Below reorder point</small></span>
                  <b>{computed.lowStockCount}</b>
                </button>
              </div>

              <div className="dashboard-panel dashboard-value-panel">
                <span>Inventory value</span>
                <div className="dashboard-value-icon"><Boxes size={22} /></div>
                <strong>{formatCurrency(computed.inventoryValue)}</strong>
                <p>{computed.totalProducts.toLocaleString()} SKUs on hand</p>
              </div>
            </div>
          </section>

          <section className="dashboard-section" aria-labelledby="dashboard-operations-heading">
            <h2 id="dashboard-operations-heading" className="dashboard-section-label">Operations</h2>
            <div className="dashboard-operations-grid">
              <div className="dashboard-panel dashboard-operations-queue">
                <div className="dashboard-panel-heading">
                  <div><h3>Action queue</h3><p>Operational items that need attention</p></div>
                </div>
                <button className={`dashboard-operation-row ${computed.overduePurchaseOrders ? 'danger' : 'neutral'}`} onClick={() => navigate('/owner/inventory/supply-procurement')}>
                  <span className="dashboard-operation-icon"><Truck size={18} /></span>
                  <span><strong>Overdue deliveries</strong><small>{computed.dueSoonPurchaseOrders} more due within 7 days</small></span>
                  <b>{computed.overduePurchaseOrders}</b>
                </button>
                <button className={`dashboard-operation-row ${computed.pendingReplacementAssessments ? 'warning' : 'neutral'}`} onClick={() => navigate('/owner/sales/returns-refunds')}>
                  <span className="dashboard-operation-icon"><RotateCcw size={18} /></span>
                  <span><strong>Replacement assessments</strong><small>Cases awaiting assessment</small></span>
                  <b>{computed.pendingReplacementAssessments}</b>
                </button>
                <button className={`dashboard-operation-row ${computed.lowStockCount ? 'info' : 'neutral'}`} onClick={() => navigate('/owner/inventory/stock-management')}>
                  <span className="dashboard-operation-icon"><Package size={18} /></span>
                  <span><strong>Reorder attention</strong><small>Products at or below reorder level</small></span>
                  <b>{computed.lowStockCount}</b>
                </button>
              </div>

              <div className="dashboard-panel dashboard-procurement-panel">
                <div className="dashboard-panel-heading">
                  <div><h3>Procurement pipeline</h3><p>Purchase order progress</p></div>
                  <button className="chart-action" onClick={() => navigate('/owner/inventory/supply-procurement')}>Manage</button>
                </div>
                <div className="dashboard-pipeline-summary">
                  {computed.procurementStatus.map((item) => (
                    <div className={`dashboard-pipeline-stat ${item.status.toLowerCase()}`} key={item.status}>
                      <span>{item.status}</span><strong>{item.count}</strong>
                    </div>
                  ))}
                </div>
                <div className="dashboard-procurement-highlight">
                  <div className="dashboard-procurement-icon"><ClipboardList size={21} /></div>
                  <div><span>Open purchase orders</span><strong>{computed.openPurchaseOrders}</strong></div>
                </div>
                <div className="dashboard-receiving-metric">
                  <span>Received this month</span>
                  <strong>{computed.receivedUnitsThisMonth.toLocaleString()} units</strong>
                  <small>across {computed.receivedThisMonth} receiving {computed.receivedThisMonth === 1 ? 'record' : 'records'}</small>
                </div>
              </div>

              <div className="dashboard-panel dashboard-receivings-panel">
                <div className="dashboard-panel-heading">
                  <div><h3>Latest receiving</h3><p>Most recent stock arrivals</p></div>
                  <button className="chart-action" onClick={() => navigate('/owner/inventory/supply-procurement')}>View all</button>
                </div>
                <div className="dashboard-receiving-list">
                  {computed.recentReceivings.length ? computed.recentReceivings.map((record) => (
                    <div className="dashboard-receiving-row" key={record.id}>
                      <span className="dashboard-receiving-date">{record.date}</span>
                      <div><strong>{record.poNumber}</strong><small>Received by {record.receivedBy}</small></div>
                      <b>{record.items} units</b>
                    </div>
                  )) : <div className="dashboard-empty-state">No receiving records yet.</div>}
                </div>
                {computed.approvedReplacementReleases > 0 && (
                  <button className="dashboard-release-notice" onClick={() => navigate('/owner/sales/returns-refunds')}>
                    <RotateCcw size={16} /><span>{computed.approvedReplacementReleases} approved replacement {computed.approvedReplacementReleases === 1 ? 'case is' : 'cases are'} awaiting release</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
export default Dashboard;
