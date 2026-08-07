import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Menu, X, Bell, TrendingUp, Package, Users, ShoppingCart, DollarSign, 
  AlertTriangle, Sparkles, ChevronDown, FileText, LogOut, User, 
  Grid, Settings, Tag, ClipboardList, Boxes, Truck, RotateCcw, 
  CreditCard, BarChart, ShieldCheck
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart as RechartsBarChart,
  LineChart as RechartsLineChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
} from 'recharts';
import { authAPI, productAPI, salesAPI } from '../../services/api';
import { confirmAction } from '../../services/notify';
import { useOwnerNotifications } from '../../hooks/useOwnerNotifications';
import { useCompanyLogo } from '../../hooks/useCompanyLogo';
import './CSS/CSS.css';

const WEEK_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const formatCurrency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const formatPesoK = (value) => `₱${Math.round(Number(value || 0) / 1000)}k`;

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

const ChartCard = ({ title, actionText = 'View Details', onAction, children, className = '' }) => (
  <div className={`dashboard-chart ${className}`.trim()}>
    <div className="chart-header">
      <h3 className="chart-title">{title}</h3>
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

const OrdersTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const value = Number(payload[0].value || 0);
  return (
    <div className="dashboard-tooltip weekly-tooltip">
      <div className="dashboard-tooltip-title">{label}</div>
      <div className="dashboard-tooltip-row orange">Orders : {value}</div>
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
    { id: 'audit-log', icon: ShieldCheck, label: 'Audit Log', route: '/owner/sales/audit-log' },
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
    'audit-log': 'salesReports',
    'user-management': 'userManagement',
    settings: 'settings'
  };

  const canAccess = (key) => isAdminUser || Boolean(userPermissions[key]);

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
    sales: []
  });

  const loadDashboardData = async ({ silent = false } = {}) => {
    if (!silent) setDashboardLoading(true);
    setDashboardError('');
    try {
      const [productsRes, salesRes] = await Promise.allSettled([
        productAPI.getAll(),
        salesAPI.getAll()
      ]);

      const products = productsRes.status === 'fulfilled' ? (productsRes.value || []) : [];
      const sales = salesRes.status === 'fulfilled' ? (salesRes.value || []) : [];

      if (productsRes.status === 'rejected' && salesRes.status === 'rejected') {
        throw new Error('Unable to load dashboard data. Please refresh and try again.');
      }

      setDashboardPayload({ products, sales });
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

    const weekStart = startOfWeekMonday(today);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);
    const weeklySalesMap = WEEK_SHORT.reduce((acc, day) => ({ ...acc, [day]: 0 }), {});
    const weeklyOrdersMap = WEEK_SHORT.reduce((acc, day) => ({ ...acc, [day]: 0 }), {});
    sales.forEach((sale) => {
      const createdAt = new Date(sale?.createdAt);
      if (createdAt < weekStart || createdAt >= weekEnd) return;
      const jsDay = createdAt.getDay();
      const weekIndex = jsDay === 0 ? 6 : jsDay - 1;
      const key = WEEK_SHORT[weekIndex];
      weeklySalesMap[key] += Number(sale?.total || 0);
      weeklyOrdersMap[key] += 1;
    });
    const weeklyData = WEEK_SHORT.map((day) => ({ day, value: Math.round(weeklySalesMap[day] || 0) }));
    const weeklyOrdersData = WEEK_SHORT.map((day) => ({ day, value: weeklyOrdersMap[day] || 0 }));
    const weeklyMaxValue = Math.max(100000, ...weeklyData.map((d) => d.value));
    const weeklyYAxisMax = Math.ceil(weeklyMaxValue / 25000) * 25000;
    const weeklyOrdersMax = Math.max(5, ...weeklyOrdersData.map((d) => d.value));

    const statCards = [
      {
        key: 'today-sales',
        label: "Today's Sales",
        value: formatCurrency(todaysSales),
        change: formatTrend(percentChange(todaysSales, yesterdaysSales)),
        changeType: percentChange(todaysSales, yesterdaysSales) >= 0 ? 'positive' : 'negative',
        iconClass: 'success',
        icon: DollarSign
      },
      {
        key: 'month-sales',
        label: 'Monthly Sales',
        value: formatCurrency(monthSales),
        change: formatTrend(percentChange(monthSales, prevMonthSales)),
        changeType: percentChange(monthSales, prevMonthSales) >= 0 ? 'positive' : 'negative',
        iconClass: 'success',
        icon: TrendingUp
      },
      {
        key: 'products',
        label: 'Total Products',
        value: totalProducts.toLocaleString(),
        change: `${formatTrend(percentChange(totalProducts, Math.max(0, totalProducts - 1)))} catalog growth`,
        changeType: percentChange(totalProducts, Math.max(0, totalProducts - 1)) >= 0 ? 'positive' : 'negative',
        iconClass: 'blue',
        icon: Package
      },
      {
        key: 'out-stock',
        label: 'Out of Stock',
        value: outOfStockCount.toLocaleString(),
        change: outOfStockCount > 0 ? 'Restock required' : 'All items available',
        changeType: outOfStockCount > 0 ? 'negative' : 'positive',
        iconClass: 'danger',
        icon: Package
      },
      {
        key: 'low-stock',
        label: 'Low Stock Items',
        value: lowStockCount.toLocaleString(),
        change: `${lowStockCount} item(s) need reorder`,
        changeType: lowStockCount > 0 ? 'negative' : 'positive',
        iconClass: 'warning',
        icon: AlertTriangle
      },
      // Pending Returns card removed
    ];

    return {
      statCards,
      weeklyData,
      weeklyOrdersData,
      weeklyYAxisMax,
      weeklyOrdersMax
    };
  }, [dashboardPayload]);

  const weeklyTicks = useMemo(() => {
    const max = Math.max(100000, Number(computed.weeklyYAxisMax || 100000));
    const step = Math.max(25000, Math.ceil(max / 4 / 5000) * 5000);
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
        <div className="content">
          <div className="page-header-section">
          </div>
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
          <div className="charts-row">
            <ChartCard
              title="Weekly Sales Performance"
              onAction={() => navigate('/owner/sales/sales-reports')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={computed.weeklyData} margin={{ top: 12, right: 8, left: 8, bottom: 4 }}>
                  <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical horizontal />
                  <XAxis
                    dataKey="day"
                    axisLine={{ stroke: '#9CA3AF' }}
                    tickLine={{ stroke: '#9CA3AF' }}
                    tick={{ fill: '#8B94A6', fontSize: 13 }}
                  />
                  <YAxis
                    domain={[0, computed.weeklyYAxisMax]}
                    ticks={weeklyTicks}
                    axisLine={{ stroke: '#9CA3AF' }}
                    tickLine={{ stroke: '#9CA3AF' }}
                    tick={{ fill: '#8B94A6', fontSize: 13 }}
                    tickFormatter={formatPesoK}
                  />
                  <RechartsTooltip
                    content={<WeeklyTooltip />}
                    cursor={{ fill: 'rgba(17, 24, 39, 0.22)' }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <Bar
                    dataKey="value"
                    fill="#F59E0B"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={68}
                    activeBar={{ fill: '#F2A000' }}
                  />
                </RechartsBarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard
              title="Weekly Order Trend"
              className="weekly-order-chart-card"
              onAction={() => navigate('/owner/sales/transactions')}
            >
              <ResponsiveContainer width="100%" height="100%">
                <RechartsLineChart data={computed.weeklyOrdersData} margin={{ top: 16, right: 18, left: 14, bottom: 14 }}>
                  <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                  <XAxis
                    dataKey="day"
                    axisLine={{ stroke: '#9CA3AF' }}
                    tickLine={{ stroke: '#9CA3AF' }}
                    tick={{ fill: '#8B94A6', fontSize: 13 }}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    domain={[0, computed.weeklyOrdersMax]}
                    padding={{ top: 8, bottom: 8 }}
                    allowDecimals={false}
                    axisLine={{ stroke: '#9CA3AF' }}
                    tickLine={{ stroke: '#9CA3AF' }}
                    tick={{ fill: '#8B94A6', fontSize: 13 }}
                  />
                  <RechartsTooltip
                    content={<OrdersTooltip />}
                    cursor={{ stroke: '#1E3A5F', strokeDasharray: '4 4' }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#1E3A5F"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#1E3A5F' }}
                    activeDot={{ r: 6, fill: '#F59E0B', stroke: '#1E3A5F', strokeWidth: 2 }}
                  />
                </RechartsLineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>
      </main>
    </div>
  );
};
export default Dashboard;
