// src/pages/owner/Inventory/Inventory.jsx (Parent component with routing)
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
  User,
  LogOut,
  ChevronDown,
  Boxes,
  ClipboardList,
  AlertTriangle,
  Truck,
  FileText,
  Tag,
  RotateCcw,
  CreditCard,
  BarChart,
} from 'lucide-react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { confirmAction } from '../../../services/notify';
import { useOwnerNotifications } from '../../../hooks/useOwnerNotifications';
import { useCompanyLogo } from '../../../hooks/useCompanyLogo';
import '../CSS/CSS.css';
import '../CSS/Inventory.css';

// Import child components
import ProductCatalog from './ProductCatalog';
import StockManagement from './StockManagement';
import Suppliers from './Supply&Procurement';
import InventoryStatus from './InventoryStatus';
import InventoryReports from './Inventory&Reports';

const OwnerInventory = () => {
  const companyLogo = useCompanyLogo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [inventoryHeaderActions, setInventoryHeaderActions] = useState(null);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') === 'true'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') === 'true'
  ));

  const navigate = useNavigate();
  const location = useLocation();
  const isProductCatalogPage = location.pathname.includes('/owner/inventory/product-catalog');
  const isStockManagementPage = location.pathname.includes('/owner/inventory/stock-management');
  const isInventoryStatusPage = location.pathname.includes('/owner/inventory/inventory-status');
  const isSupplyProcurementPage = location.pathname.includes('/owner/inventory/supply-procurement');
  const isInventoryReportsPage = location.pathname.includes('/owner/inventory/inventory-reports');
  const inventoryHeaderTitle = isProductCatalogPage
    ? 'Product Catalog'
    : isStockManagementPage
    ? 'Stock Management'
    : isInventoryStatusPage
    ? 'Inventory Status'
    : isSupplyProcurementPage
    ? 'Supply & Procurement'
    : isInventoryReportsPage
    ? 'Inventory Reports'
    : 'Inventory Management';
  const inventoryHeaderSubtitle = isProductCatalogPage
    ? 'Manage your products, pricing and stock levels'
    : isStockManagementPage
    ? 'Manage stock movements, adjustments, and transfers'
    : isInventoryStatusPage
    ? 'Monitor stock levels, manage alerts, and track product conditions'
    : isSupplyProcurementPage
    ? 'Manage suppliers, purchase orders, and receiving'
    : isInventoryReportsPage
    ? 'Analytics, insights, and performance metrics'
    : 'Manage your products and stock levels';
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
    const confirmLogout = await confirmAction({
      title: 'Logout?',
      text: 'Are you sure you want to logout?',
      confirmText: 'Logout',
      cancelText: 'Stay'
    });
    if (confirmLogout) {
      window.location.href = '/';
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
        { id: 'returns-refunds', label: 'Item Replacements', icon: RotateCcw, route: '/owner/sales/returns-refunds' },
        { id: 'payments-cash', label: 'Payments & Cash', icon: CreditCard, route: '/owner/sales/payments-cash' },
        { id: 'sales-reports', label: 'Sales Reports', icon: BarChart, route: '/owner/sales/sales-reports' }
      ]
    },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/owner/user-management' },
    { id: 'settings', icon: Settings, label: 'Settings', route: '/owner/settings' }
  ];

  const storedUser = (() => {
    const raw = localStorage.getItem('user');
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
    'returns-refunds': 'returnsRefunds',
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
            const hasActiveSubmenu = item.hasSubmenu
              ? item.submenu.some((sub) => isRouteActive(sub.route))
              : false;
            const isActiveItem = item.hasSubmenu
              ? hasActiveSubmenu
              : isRouteActive(item.route);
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
                
                {item.hasSubmenu && isOpen && (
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

      {/* MAIN CONTENT */}
      <main className={`main-content ${isProductCatalogPage ? 'product-catalog-main' : ''} ${isStockManagementPage ? 'stock-management-main' : ''} ${isInventoryStatusPage ? 'inventory-status-main' : ''} ${isSupplyProcurementPage ? 'supply-procurement-main' : ''} ${isInventoryReportsPage ? 'inventory-reports-main' : ''}`}>
        {/* HEADER */}
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={toggleSidebar}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">
                {inventoryHeaderTitle}
              </h1>
              <p className="header-subtitle">
                {inventoryHeaderSubtitle}
              </p>
            </div>
          </div>
          <div className="header-right">
            {(isProductCatalogPage || isStockManagementPage || isInventoryStatusPage || isSupplyProcurementPage || isInventoryReportsPage) && inventoryHeaderActions}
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

        {/* ROUTED PAGES CONTENT */}
        <Routes>
          {/* Default route - redirects to product catalog */}
          <Route index element={<ProductCatalog setHeaderActions={setInventoryHeaderActions} />} />
          
          {/* All inventory sub-routes */}
          <Route path="product-catalog" element={<ProductCatalog setHeaderActions={setInventoryHeaderActions} />} />
          <Route path="stock-management" element={<StockManagement setHeaderActions={setInventoryHeaderActions} />} />
          <Route path="inventory-status" element={<InventoryStatus setHeaderActions={setInventoryHeaderActions} />} />
          <Route path="supply-procurement" element={<Suppliers setHeaderActions={setInventoryHeaderActions} />} />
          <Route path="inventory-reports" element={<InventoryReports setHeaderActions={setInventoryHeaderActions} />} />
        </Routes>
      </main>
    </div>
  );
};

export default OwnerInventory;
