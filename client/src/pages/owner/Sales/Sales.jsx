import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  Bell,
  Package,
  ShoppingCart,
  Users,
  Grid,
  Settings,
  LogOut,
  ChevronDown,
  Tag,
  FileText,
  RotateCcw,
  CreditCard,
  BarChart,
  Boxes,
  ClipboardList,
  AlertTriangle,
  Truck,
} from 'lucide-react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { authAPI } from '../../../services/api';
import { confirmAction } from '../../../services/notify';
import { useOwnerNotifications } from '../../../hooks/useOwnerNotifications';
import { useCompanyLogo } from '../../../hooks/useCompanyLogo';
import '../CSS/CSS.css';

import PointOfSale from './PointOfSale';
import Transactions from './Transactions';
import Payments from './Payments';
import ItemReplacement from './Return&Refund';
import SalesReport from './SalesReport';
import AuditLog from '../AuditLog';

const OwnerSales = () => {
  const companyLogo = useCompanyLogo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [headerActions, setHeaderActions] = useState(null);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') === 'true'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') === 'true'
  ));

  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const notificationRef = useRef(null);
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
    const shouldLogout = await confirmAction({
      title: 'Logout?',
      text: 'Are you sure you want to logout?',
      confirmText: 'Logout',
      cancelText: 'Stay'
    });
    if (shouldLogout) {
      try {
        // Call logout endpoint to invalidate JWT token on server
        await authAPI.logout();
      } catch (error) {
        console.error('Logout error:', error);
      } finally {
        // Clear all storage to prevent back-history access
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/';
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
    { id: 'dashboard', icon: Grid, label: 'Dashboard', route: '/owner/dashboard' },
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
        { id: 'inventory-reports', label: 'Inventory Reports', icon: FileText, route: '/owner/inventory/inventory-reports' },
      ],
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
        { id: 'sales-reports', label: 'Sales Reports', icon: BarChart, route: '/owner/sales/sales-reports' },
      ],
    },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/owner/user-management' },
    { id: 'settings', icon: Settings, label: 'Settings', route: '/owner/settings' },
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

  const isAuditLogRoute = location.pathname === '/owner/sales/audit-log';
  const isPointOfSaleRoute = location.pathname === '/owner/sales/point-of-sale';
  const isTransactionsRoute = location.pathname === '/owner/sales/transactions';
  const isItemReplacementRoute = location.pathname === '/owner/sales/returns-refunds';
  const isPaymentsRoute = location.pathname === '/owner/sales/payments-cash';
  const isSalesReportsRoute = location.pathname === '/owner/sales/sales-reports';
  const headerTitle = isAuditLogRoute
    ? 'Audit Log'
    : isPointOfSaleRoute
      ? 'Point of Sale'
      : isTransactionsRoute
        ? 'Transaction History'
        : isItemReplacementRoute
          ? 'Item Replacements'
          : isPaymentsRoute
            ? 'Payments & Cash'
            : isSalesReportsRoute
              ? 'Sales Reports'
              : 'Sales Management';
  const headerSubtitle = isAuditLogRoute
    ? 'Review and monitor recorded system activity'
    : isPointOfSaleRoute
      ? 'Search products, build orders, and complete sales'
      : isTransactionsRoute
        ? 'View and manage all sales transactions'
        : isItemReplacementRoute
          ? 'Track, manage, and analyze item replacements'
          : isPaymentsRoute
            ? 'Monitor cash balance, sales totals, and adjustments'
            : isSalesReportsRoute
              ? 'Comprehensive sales analytics and performance insights'
              : 'Track and manage all sales activities';

  return (
    <div className="dashboard-container">
      {sidebarOpen && <div className="overlay" onClick={toggleSidebar} />}

      {/* SIDEBAR */}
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
              ? item.submenu?.some((sub) => isRouteActive(sub.route))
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
                    if (!item.hasSubmenu && item.route) {
                      navigate(item.route);
                      if (window.innerWidth < 768) setSidebarOpen(false);
                      return;
                    }

                    if (item.id === 'inventory') {
                      setInventoryOpenPersist(!inventoryOpen);
                    }
                    if (item.id === 'sales') {
                      setSalesOpenPersist(!salesOpen);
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

                {item.hasSubmenu && isOpen && (
                  <div className="submenu">
                    {item.submenu?.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = isRouteActive(sub.route);
                      return (
                        <button
                          key={sub.id}
                          className={`submenu-item ${isSubActive ? 'active' : ''}`}
                          onClick={() => {
                            if (sub.route) {
                              navigate(sub.route);
                            }
                            if (window.innerWidth < 768) setSidebarOpen(false);
                          }}
                        >
                          {SubIcon && <SubIcon size={16} />}
                          {sub.label}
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
          <p className="copyright">
            © 2026 David Home Finishing Center
            <br />
            All rights reserved
          </p>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content">
        {/* TOP HEADER */}
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={toggleSidebar}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">{headerTitle}</h1>
              <p className="header-subtitle">{headerSubtitle}</p>
            </div>
          </div>

          <div className="header-right">
            {headerActions}

            {/* Notification Panel */}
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
                        className={`notification-item ${notification.unread ? 'unread' : ''}`}
                        onClick={() => handleNotificationClick(notification, () => setNotificationOpen(false))}
                      >
                        {notification.unread && <div className="unread-dot" />}
                        <div className="notification-content">
                          <div className="notification-title">{notification.title}</div>
                          <div className="notification-description">{notification.description}</div>
                          <div className="notification-time">{notification.time}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button className="view-all-notifications" onClick={() => handleViewAllNotifications(() => setNotificationOpen(false))}>View All Notifications</button>
                </div>
              )}
            </div>

            {/* User Dropdown */}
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
                    <LogOut size={16} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ROUTED PAGES */}
        <Routes>
          <Route index element={<PointOfSale />} />
          <Route path="point-of-sale" element={<PointOfSale />} />
          <Route path="transactions" element={<Transactions setHeaderActions={setHeaderActions} />} />
          <Route path="payments-cash" element={<Payments setHeaderActions={setHeaderActions} />} />
          <Route path="returns-refunds" element={<ItemReplacement setHeaderActions={setHeaderActions} />} />
          <Route path="sales-reports" element={<SalesReport setHeaderActions={setHeaderActions} />} />
          <Route path="audit-log" element={<AuditLog />} />
        </Routes>
      </main>
    </div>
  );
};

export default OwnerSales;
