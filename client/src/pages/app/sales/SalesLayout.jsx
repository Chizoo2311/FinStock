import ScrollRevealHeader from '../../../components/ScrollRevealHeader';
import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  Package,
  ShoppingCart,
  Users,
  Grid,
  Settings,
  ChevronDown,
  Tag,
  FileText,
  RotateCcw,
  CreditCard,
  BarChart,
  Boxes,
  ClipboardList,
  AlertTriangle,
  Truck
} from 'lucide-react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import PageAccess from '../../../components/PageAccess';
import NotificationBell from '../../../components/NotificationBell';
import AccountProfile from '../../../components/AccountProfile';
import { useCompanyLogo } from '../../../hooks/useCompanyLogo';
import { useSidebarCollapse } from '../../../hooks/useSidebarCollapse';
import '../../../styles/pages/AppLayout.css';
import '../../../styles/pages/ExportResponsive.css';

import PointOfSale from './PointOfSale';
import Transactions from './Transactions';
import Payments from './PaymentsCash';
import ItemReplacement from './ItemReplacements';
import SalesReport from './SalesReports';
import AuditLog from './AuditLog';

const OwnerSales = () => {
  const companyLogo = useCompanyLogo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { sidebarCollapsed, toggleSidebarCollapsed } = useSidebarCollapse();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [headerActions, setHeaderActions] = useState(null);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') !== 'false'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') !== 'false'
  ));

  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);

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
    { id: 'dashboard', icon: Grid, label: 'Dashboard', route: '/dashboard' },
    {
      id: 'inventory',
      icon: Package,
      label: 'Inventory',
      hasSubmenu: true,
      submenu: [
        { id: 'product-catalog', label: 'Product Catalog', icon: Boxes, route: '/inventory/product-catalog' },
        { id: 'stock-management', label: 'Stock Management', icon: ClipboardList, route: '/inventory/stock-management' },
        { id: 'inventory-status', label: 'Inventory Status', icon: AlertTriangle, route: '/inventory/inventory-status' },
        { id: 'supply-procurement', label: 'Supply & Procurement', icon: Truck, route: '/inventory/supply-procurement' },
        { id: 'inventory-reports', label: 'Inventory Reports', icon: FileText, route: '/inventory/inventory-reports' },
      ],
    },
    {
      id: 'sales',
      icon: ShoppingCart,
      label: 'Sales',
      hasSubmenu: true,
      submenu: [
        { id: 'point-of-sale', label: 'Point of Sale', icon: Tag, route: '/sales/point-of-sale' },
        { id: 'transactions', label: 'Transactions', icon: FileText, route: '/sales/transactions' },
        { id: 'item-replacements', label: 'Item Replacements', icon: RotateCcw, route: '/sales/returns-refunds' },
        { id: 'payments-cash', label: 'Payments & Cash', icon: CreditCard, route: '/sales/payments-cash' },
        { id: 'sales-reports', label: 'Sales Reports', icon: BarChart, route: '/sales/sales-reports' },
      ],
    },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/user-management' },
    { id: 'settings', icon: Settings, label: 'Settings', route: '/settings' },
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

  // A page opens only with its permission, even when its address is typed directly.
  const firstAllowedRoute = filteredMenuItems.map((item) => (item.hasSubmenu ? item.submenu[0]?.route : item.route)).find(Boolean);
  const guarded = (pageId, element) => (
    <PageAccess allowed={canAccess(pageId in menuPermissionMap ? menuPermissionMap[pageId] : pageId)} home={firstAllowedRoute}>{element}</PageAccess>
  );

  const isAuditLogRoute = location.pathname === '/sales/audit-log';
  const isPointOfSaleRoute = location.pathname === '/sales/point-of-sale';
  const isTransactionsRoute = location.pathname === '/sales/transactions';
  const isItemReplacementRoute = location.pathname === '/sales/returns-refunds';
  const isPaymentsRoute = location.pathname === '/sales/payments-cash';
  const isSalesReportsRoute = location.pathname === '/sales/sales-reports';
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
        ? 'View and manage recorded sales and exchange transactions'
        : isItemReplacementRoute
          ? 'Track, manage, and analyze item replacements'
          : isPaymentsRoute
            ? 'Monitor opening cash, completed cash sales, and recorded drawer movements'
            : isSalesReportsRoute
              ? 'Comprehensive sales analytics and performance insights'
              : 'Track and manage all sales activities';

  return (
    <div className={`dashboard-container ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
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
            const itemRoute = item.route || (item.id === 'dashboard' ? '/dashboard' : undefined);
            const hasActiveSubmenu = item.hasSubmenu
              ? item.submenu?.some((sub) => isRouteActive(sub.route))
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
                    if (!item.hasSubmenu && item.route) {
                      navigateFromSidebar(item.route);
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
                              navigateFromSidebar(sub.route);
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
              <h1 className="header-title">{headerTitle}</h1>
              <p className="header-subtitle">{headerSubtitle}</p>
            </div>
          </div>

          <div className="header-right">
            {headerActions}

            {/* Notification Panel */}
            <NotificationBell />

            <AccountProfile
              containerRef={dropdownRef}
              user={storedUser}
              open={dropdownOpen}
              onToggle={toggleDropdown}
            />
          </div>
        </ScrollRevealHeader>

        {/* ROUTED PAGES */}
        <Routes>
          <Route index element={guarded('point-of-sale', <PointOfSale />)} />
          <Route path="point-of-sale" element={guarded('point-of-sale', <PointOfSale />)} />
          <Route path="transactions" element={guarded('transactions', <Transactions setHeaderActions={setHeaderActions} />)} />
          <Route path="payments-cash" element={guarded('payments-cash', <Payments setHeaderActions={setHeaderActions} />)} />
          <Route path="returns-refunds" element={guarded('item-replacements', <ItemReplacement setHeaderActions={setHeaderActions} />)} />
          <Route path="sales-reports" element={guarded('sales-reports', <SalesReport />)} />
          <Route path="audit-log" element={guarded(['salesReports', 'settings', 'settingsSystemActivity'], <AuditLog />)} />
        </Routes>
      </main>
    </div>
  );
};

export default OwnerSales;
