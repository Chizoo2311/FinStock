import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  Bell,
  Package,
  ShoppingCart,
  Users,
  Grid,
  Settings as SettingsIcon,
  User,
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
  Save,
  Pencil,
  ShieldCheck,
  Building2,
  Phone,
  Mail,
  Image as ImageIcon,
  Store,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import './CSS/CSS.css';
import './CSS/Settings.css';
import { authAPI, settingsAPI } from '../../services/api';
import { confirmAction, notify, promptInput } from '../../services/notify';
import { useOwnerNotifications } from '../../hooks/useOwnerNotifications';
import { emitCompanyLogoUpdated, useCompanyLogo } from '../../hooks/useCompanyLogo';
import logoImage from '../../assets/david.svg';

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
const LETTERS_AND_SPACES_REGEX = /^[A-Za-z\s]*$/;
const DIGITS_ONLY_REGEX = /^\d*$/;
const NO_WHITESPACE_REGEX = /^\S*$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Settings = () => {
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
  const [companyForm, setCompanyForm] = useState({
    businessName: '',
    businessType: '',
    businessAddress: '',
    contactNumber: '',
    businessEmail: ''
  });
  const [brandingForm, setBrandingForm] = useState({
    logoUrl: ''
  });
  const [loading, setLoading] = useState(true);
  const [saveMessage, setSaveMessage] = useState('');
  const [companyErrors, setCompanyErrors] = useState({});
  const [isEditMode, setIsEditMode] = useState(false);
  const [settingsEditToken, setSettingsEditToken] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const notificationRef = useRef(null);
  const logoInputRef = useRef(null);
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

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setLoading(true);
        const data = await settingsAPI.get();
        if (!mounted) return;
        setCompanyForm({
          businessName: data?.company?.businessName || '',
          businessType: data?.company?.businessType || '',
          businessAddress: data?.company?.businessAddress || data?.company?.address || '',
          contactNumber: data?.company?.contactNumber || data?.company?.phone || '',
          businessEmail: data?.company?.businessEmail || data?.company?.email || ''
        });
        setBrandingForm({
          logoUrl: data?.branding?.logoUrl || ''
        });
        emitCompanyLogoUpdated(data?.branding?.logoUrl || '');
      } catch (error) {
        console.error('Failed to load settings', error);
        if (!mounted) return;
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  const validateCompanyForm = (values) => {
    const errors = {};
    const businessName = values.businessName.trim();
    const businessType = values.businessType.trim();
    const businessAddress = values.businessAddress.trim();
    const contactNumber = values.contactNumber;
    const businessEmail = values.businessEmail;

    if (businessName.length > 100) {
      errors.businessName = 'Business Name must be 100 characters or less.';
    } else if (businessName && !LETTERS_AND_SPACES_REGEX.test(businessName)) {
      errors.businessName = 'Business Name must contain letters and spaces only.';
    }

    if (businessType.length > 100) {
      errors.businessType = 'Business Type/Industry must be 100 characters or less.';
    } else if (businessType && !LETTERS_AND_SPACES_REGEX.test(businessType)) {
      errors.businessType = 'Business Type/Industry must contain letters and spaces only.';
    }

    if (contactNumber.length > 15 || (contactNumber && contactNumber.length < 11)) {
      errors.contactNumber = 'Business Contact Number must be 11 to 15 digits.';
    } else if (contactNumber && /\s/.test(contactNumber)) {
      errors.contactNumber = 'Business Contact Number must not contain spaces.';
    } else if (contactNumber && !DIGITS_ONLY_REGEX.test(contactNumber)) {
      errors.contactNumber = 'Business Contact Number must contain numbers only.';
    }

    if (businessEmail.length > 64) {
      errors.businessEmail = 'Business Email must be 64 characters or less.';
    } else if (businessEmail && !NO_WHITESPACE_REGEX.test(businessEmail)) {
      errors.businessEmail = 'Business Email must not contain spaces.';
    } else if (businessEmail && !EMAIL_REGEX.test(businessEmail)) {
      errors.businessEmail = 'Business Email must be a valid email address.';
    }

    if (businessAddress.length > 100) {
      errors.businessAddress = 'Business Address must be 100 characters or less.';
    }

    return errors;
  };

  const handleSettingsSaved = (updated) => {
    setCompanyForm({
      businessName: updated?.company?.businessName || '',
      businessType: updated?.company?.businessType || '',
      businessAddress: updated?.company?.businessAddress || updated?.company?.address || '',
      contactNumber: updated?.company?.contactNumber || updated?.company?.phone || '',
      businessEmail: updated?.company?.businessEmail || updated?.company?.email || ''
    });
    setBrandingForm({
      logoUrl: updated?.branding?.logoUrl || ''
    });
    setCompanyErrors({});
    setIsEditMode(false);
    setSettingsEditToken('');
    emitCompanyLogoUpdated(updated?.branding?.logoUrl || '');
    setSaveMessage('Settings saved successfully.');
    setTimeout(() => setSaveMessage(''), 2500);
  };

  const handleSave = async (section, values) => {
    if (section === 'company') {
      const validationErrors = validateCompanyForm(values);
      setCompanyErrors(validationErrors);
      if (Object.keys(validationErrors).length > 0) {
        flashMessage('Please fix the company information errors.');
        return;
      }
    }

    try {
      const payload = section === 'company'
        ? {
            company: {
              ...values,
              businessName: values.businessName.trim(),
              businessType: values.businessType.trim(),
              businessAddress: values.businessAddress.trim(),
              businessEmail: values.businessEmail.trim(),
              address: values.businessAddress.trim(),
              phone: values.contactNumber,
              email: values.businessEmail.trim()
            }
          }
        : { [section]: values };
      const updated = await settingsAPI.update(payload, settingsEditToken);
      handleSettingsSaved(updated);
    } catch (error) {
      console.error('Failed to save settings', error);
      setSaveMessage(error.response?.data?.message || 'Failed to save settings.');
      setTimeout(() => setSaveMessage(''), 2500);
    }
  };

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
    { id: 'audit-log', icon: ShieldCheck, label: 'Audit Log', route: '/owner/sales/audit-log' },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/owner/user-management' },
    { id: 'settings', icon: SettingsIcon, label: 'Settings', route: '/owner/settings' },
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

  const handleCompanyChange = (field) => (e) => {
    let nextValue = e.target.value;

    if (field === 'businessName' || field === 'businessType') {
      if (!LETTERS_AND_SPACES_REGEX.test(nextValue)) return;
      nextValue = nextValue.slice(0, 100);
    }

    if (field === 'contactNumber') {
      if (/\s/.test(nextValue) || !DIGITS_ONLY_REGEX.test(nextValue)) return;
      nextValue = nextValue.slice(0, 15);
    }

    if (field === 'businessEmail') {
      if (/\s/.test(nextValue)) return;
      nextValue = nextValue.slice(0, 64);
    }

    if (field === 'businessAddress') {
      nextValue = nextValue.slice(0, 100);
    }

    setCompanyForm((prev) => {
      const nextForm = { ...prev, [field]: nextValue };
      setCompanyErrors(validateCompanyForm(nextForm));
      return nextForm;
    });
  };

  const flashMessage = (message) => {
    setSaveMessage(message);
    setTimeout(() => setSaveMessage(''), 2500);
  };

  const handleLogoUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_LOGO_TYPES.includes(file.type)) {
      flashMessage('Please upload a PNG, JPG, or SVG logo.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      flashMessage('Logo must be 5MB or smaller.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        flashMessage('Failed to read logo file.');
        return;
      }

      setBrandingForm((prev) => ({ ...prev, logoUrl: result }));
      flashMessage('Logo ready to save.');
    };
    reader.onerror = () => {
      flashMessage('Failed to read logo file.');
    };

    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleRemoveLogo = () => {
    setBrandingForm((prev) => ({ ...prev, logoUrl: '' }));
    emitCompanyLogoUpdated('');
    if (logoInputRef.current) {
      logoInputRef.current.value = '';
    }
  };

  const handleSaveAll = async () => {
    const validationErrors = validateCompanyForm(companyForm);
    setCompanyErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      flashMessage('Please fix the company information errors.');
      return;
    }

    try {
      const updated = await settingsAPI.update({
        company: {
          ...companyForm,
          businessName: companyForm.businessName.trim(),
          businessType: companyForm.businessType.trim(),
          businessAddress: companyForm.businessAddress.trim(),
          businessEmail: companyForm.businessEmail.trim(),
          address: companyForm.businessAddress.trim(),
          phone: companyForm.contactNumber,
          email: companyForm.businessEmail.trim()
        },
        branding: brandingForm
      }, settingsEditToken);
      handleSettingsSaved(updated);
    } catch (error) {
      console.error('Failed to save settings', error);
      setSaveMessage(error.response?.data?.message || 'Failed to save settings.');
      setTimeout(() => setSaveMessage(''), 2500);
    }
  };

  const handleEnableEdit = async () => {
    try {
      const otpRequest = await settingsAPI.requestEditOtp();
      const targetEmail = otpRequest?.email || 'the owner/admin email';
      notify.info(otpRequest?.message || `OTP sent to ${targetEmail}`);

      const otp = await promptInput({
        title: 'Admin',
        inputLabel: `Enter the 6-digit OTP sent to ${targetEmail}`,
        inputPlaceholder: 'Enter OTP',
        confirmText: 'Verify',
        cancelText: 'Cancel'
      });

      if (!otp) return;

      const verification = await settingsAPI.verifyEditOtp(otp);
      setSettingsEditToken(verification.editToken || '');
      setIsEditMode(true);
      notify.success('Settings unlocked for editing.');
    } catch (error) {
      console.error('Failed to verify settings edit MFA', error);
      notify.error(error.response?.data?.message || 'Failed to verify owner/admin MFA.');
    }
  };

  const currentLogo = brandingForm.logoUrl || companyLogo || logoImage;

  return (
    <div className="dashboard-container">
      {sidebarOpen && <div className="overlay" onClick={toggleSidebar} />}

      {saveMessage && <div className="success-message-banner">{saveMessage}</div>}

      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-icon">
              <img src={currentLogo} alt="David Home Finishing Center logo" />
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
                    } else if (item.id === 'sales') {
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
          <div className="copyright">© 2026 David Home Finishing Center<br />All rights reserved</div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content">
        {loading && <div className="report-empty">Loading settings...</div>}
        {/* TOP HEADER */}
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={toggleSidebar}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">Settings</h1>
              <p className="header-subtitle">Manage your store configuration and preferences</p>
            </div>
          </div>

          <div className="header-right">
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
                    <LogOut size={16} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* SETTINGS CONTENT */}
        <div className="content">
          <div className="settings-container">
            <div className="settings-page-intro">
            </div>

            <div className="settings-sections">
              <div className="settings-content">
                <div className="settings-page">
                  <div className="settings-header">
                    <h2 className="settings-title">
                      <span className="settings-title-icon"><Building2 size={24} /></span>
                      <span>Company Information</span>
                    </h2>
                    <p className="settings-description">Basic information about your business</p>
                  </div>

                  <form className="settings-form" onSubmit={(e) => { e.preventDefault(); handleSave('company', companyForm); }}>
                    <div className="form-section">
                      <div className="form-grid">
                        <div className="form-field">
                          <label className="field-label">Business Name</label>
                          <input
                            type="text"
                            className="field-input"
                            value={companyForm.businessName}
                            onChange={handleCompanyChange('businessName')}
                            placeholder="Enter business name"
                            maxLength={100}
                            disabled={!isEditMode}
                          />
                          {companyErrors.businessName && <span className="field-error">{companyErrors.businessName}</span>}
                        </div>

                        <div className="form-field">
                          <label className="field-label">Business Type/Industry</label>
                          <input
                            type="text"
                            className="field-input"
                            value={companyForm.businessType}
                            onChange={handleCompanyChange('businessType')}
                            placeholder="e.g., Retail, Restaurant, Services"
                            maxLength={100}
                            disabled={!isEditMode}
                          />
                          {companyErrors.businessType && <span className="field-error">{companyErrors.businessType}</span>}
                        </div>
                      </div>

                      <div className="form-grid">
                        <div className="form-field">
                          <label className="field-label">
                            <Phone size={18} />
                            Business Contact Number
                          </label>
                          <input
                            type="tel"
                            className="field-input"
                            value={companyForm.contactNumber}
                            onChange={handleCompanyChange('contactNumber')}
                            placeholder="09123456789"
                            inputMode="numeric"
                            maxLength={15}
                            disabled={!isEditMode}
                          />
                          {companyErrors.contactNumber && <span className="field-error">{companyErrors.contactNumber}</span>}
                        </div>

                        <div className="form-field">
                          <label className="field-label">
                            <Mail size={18} />
                            Business Email
                          </label>
                          <input
                            type="email"
                            className="field-input"
                            value={companyForm.businessEmail}
                            onChange={handleCompanyChange('businessEmail')}
                            placeholder="business@example.com"
                            maxLength={64}
                            disabled={!isEditMode}
                          />
                          {companyErrors.businessEmail && <span className="field-error">{companyErrors.businessEmail}</span>}
                        </div>
                      </div>

                      <div className="form-field form-field-span-full">
                        <label className="field-label">Business Address</label>
                        <input
                          type="text"
                          className="field-input"
                          value={companyForm.businessAddress}
                          onChange={handleCompanyChange('businessAddress')}
                          placeholder="Enter your business address"
                          maxLength={100}
                          disabled={!isEditMode}
                        />
                        {companyErrors.businessAddress && <span className="field-error">{companyErrors.businessAddress}</span>}
                      </div>
                    </div>
                  </form>
                </div>
              </div>

              <div className="settings-content">
                <div className="settings-page">
                  <div className="settings-header">
                    <h2 className="settings-title">
                      <span className="settings-title-icon"><ImageIcon size={24} /></span>
                      <span>Appearance</span>
                    </h2>
                    <p className="settings-description">Your company logo used across the system and receipts</p>
                  </div>

                  <form className="settings-form" onSubmit={(e) => { e.preventDefault(); handleSave('branding', brandingForm); }}>
                    <div className="form-section">
                      <div className="form-field form-field-span-full">
                        <label className="field-label">Company Logo</label>
                        <div className="logo-upload-section">
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                            className="logo-upload-input"
                            onChange={handleLogoUpload}
                            disabled={!isEditMode}
                          />
                          <button
                            type="button"
                            className={`logo-upload-empty ${brandingForm.logoUrl ? 'has-image' : ''}`}
                            onClick={() => {
                              if (!isEditMode) return;
                              logoInputRef.current?.click();
                            }}
                            disabled={!isEditMode}
                          >
                            {brandingForm.logoUrl ? (
                              <>
                                <div className="logo-upload-preview">
                                  <img src={brandingForm.logoUrl} alt="Company logo preview" />
                                </div>
                                <p>Click to replace logo</p>
                                <span>PNG, JPG, SVG up to 5MB</span>
                              </>
                            ) : (
                              <>
                                <Store size={40} />
                                <p>Click to upload company logo</p>
                                <span>PNG, JPG, SVG up to 5MB</span>
                              </>
                            )}
                          </button>
                          {brandingForm.logoUrl && (
                            <button
                              type="button"
                              className="logo-remove-btn"
                              onClick={handleRemoveLogo}
                              disabled={!isEditMode}
                            >
                              Remove Logo
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </form>
                </div>
              </div>
            </div>

            <div className="settings-save-floating">
              <button
                type="button"
                className="settings-edit-btn"
                onClick={handleEnableEdit}
                disabled={isEditMode}
              >
                <Pencil size={18} />
                Edit
              </button>
              <button className="settings-save-btn" onClick={handleSaveAll} disabled={!isEditMode}>
                <Save size={18} />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Settings;
