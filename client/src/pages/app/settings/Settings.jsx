import ScrollRevealHeader from '../../../components/ScrollRevealHeader';
import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  Package,
  ShoppingCart,
  Users,
  Grid,
  Settings as SettingsIcon,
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
import { useNavigate, useLocation } from 'react-router-dom';
import '../../../styles/pages/AppLayout.css';
import '../../../styles/pages/Settings.css';
import { settingsAPI } from '../../../services/api';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { notify, promptInput } from '../../../services/notify';
import NotificationBell from '../../../components/NotificationBell';
import AccountProfile from '../../../components/AccountProfile';
import { emitCompanyLogoUpdated, useCompanyLogo } from '../../../hooks/useCompanyLogo';
import { useSidebarCollapse } from '../../../hooks/useSidebarCollapse';
import logoImage from '../../../assets/david.svg';
import SettingsHub from './SettingsHub';
import { getErrorMessage } from '../../../utils/errorMessages';

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
const LETTERS_AND_SPACES_REGEX = /^[A-Za-z\s]*$/;
const DIGITS_ONLY_REGEX = /^\d*$/;
const NO_WHITESPACE_REGEX = /^\S*$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const companyValues = (data) => ({
    businessName: data?.company?.businessName || '',
    businessType: data?.company?.businessType || '',
    businessAddress: data?.company?.businessAddress || data?.company?.address || '',
    contactNumber: data?.company?.contactNumber || data?.company?.phone || '',
    businessEmail: data?.company?.businessEmail || data?.company?.email || '',
    tin: data?.company?.tin || ''
  });

const Settings = () => {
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
  const canLoadBusinessSettings = isAdminUser || Boolean(userPermissions.settings || userPermissions.settingsCompanyInformation || userPermissions.settingsBranding);
  const settingsRead = useCachedQuery('settings', {}, () => settingsAPI.get(), { enabled: canLoadBusinessSettings });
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
  const [companyForm, setCompanyForm] = useState(() => companyValues(settingsRead.data));
  const [brandingForm, setBrandingForm] = useState(() => ({ logoUrl: settingsRead.data?.branding?.logoUrl || '' }));
  const [saveMessage, setSaveMessage] = useState('');
  const [saveTone, setSaveTone] = useState('success');
  const [savingSection, setSavingSection] = useState('');
  const [companyErrors, setCompanyErrors] = useState({});
  const [isEditMode, setIsEditMode] = useState(false);
  const [settingsEditToken, setSettingsEditToken] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const logoInputRef = useRef(null);
  const saveInFlightRef = useRef(false);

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

  useEffect(() => {
    if (!settingsRead.data || isEditMode || savingSection) return;
    setCompanyForm(companyValues(settingsRead.data));
    setBrandingForm({ logoUrl: settingsRead.data.branding?.logoUrl || '' });
    emitCompanyLogoUpdated(settingsRead.data.branding?.logoUrl || '');
  }, [settingsRead.data, isEditMode, savingSection]);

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

    if (contactNumber && contactNumber.length !== 11) {
      errors.contactNumber = 'Business Contact Number must be 11 digits.';
    } else if (contactNumber && /\s/.test(contactNumber)) {
      errors.contactNumber = 'Business Contact Number must not contain spaces.';
    } else if (contactNumber && !DIGITS_ONLY_REGEX.test(contactNumber)) {
      errors.contactNumber = 'Business Contact Number must contain numbers only.';
    }

    if (values.tin && !/^\d{3}-\d{3}-\d{3}(-\d{3,5})?$/.test(values.tin)) {
      errors.tin = 'TIN must look like 123-456-789-000 (9 digits, then the branch code).';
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
    settingsRead.setData(updated);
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
    setSaveTone('success');
    setSaveMessage('Settings saved successfully.');
    setTimeout(() => setSaveMessage(''), 2500);
  };

  const handleSave = async (section, values) => {
    if (saveInFlightRef.current) return;
    if (section === 'company') {
      const validationErrors = validateCompanyForm(values);
      setCompanyErrors(validationErrors);
      if (Object.keys(validationErrors).length > 0) {
        flashMessage('Please fix the company information errors.');
        return;
      }
    }

    try {
      saveInFlightRef.current = true;
      setSavingSection(section);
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
      setSaveTone('error');
      setSaveMessage(getErrorMessage(error, 'Settings could not be saved. Your changes are still available to retry.'));
      setTimeout(() => setSaveMessage(''), 2500);
    } finally {
      saveInFlightRef.current = false;
      setSavingSection('');
    }
  };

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
    { id: 'settings', icon: SettingsIcon, label: 'Settings', route: '/settings' },
  ];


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

  const handleCompanyChange = (field) => (e) => {
    let nextValue = e.target.value;

    if (field === 'businessName' || field === 'businessType') {
      if (!LETTERS_AND_SPACES_REGEX.test(nextValue)) return;
      nextValue = nextValue.slice(0, 100);
    }

    if (field === 'contactNumber') {
      if (/\s/.test(nextValue) || !DIGITS_ONLY_REGEX.test(nextValue)) return;
      nextValue = nextValue.slice(0, 11);
    }

    if (field === 'tin') {
      // Typed as digits; dashes are added as 123-456-789-000.
      const digits = nextValue.replace(/\D/g, '').slice(0, 14);
      nextValue = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9), digits.slice(9)].filter(Boolean).join('-');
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

  const flashMessage = (message, tone = 'error') => {
    setSaveTone(tone);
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

  const handleCancelEdit = async () => {
    try {
      const data = await settingsAPI.get();
      setCompanyForm({
        businessName: data?.company?.businessName || '',
        businessType: data?.company?.businessType || '',
        businessAddress: data?.company?.businessAddress || data?.company?.address || '',
        contactNumber: data?.company?.contactNumber || data?.company?.phone || '',
        businessEmail: data?.company?.businessEmail || data?.company?.email || '',
        tin: data?.company?.tin || ''
      });
      setBrandingForm({ logoUrl: data?.branding?.logoUrl || '' });
      emitCompanyLogoUpdated(data?.branding?.logoUrl || '');
    } catch (error) {
      console.error('Failed to restore saved settings', error);
      notify.error(getErrorMessage(error, 'Saved settings could not be restored. Your current edits were not submitted.'));
    } finally {
      setCompanyErrors({});
      setIsEditMode(false);
      setSettingsEditToken('');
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
      notify.error(getErrorMessage(error, 'Owner/admin verification could not be completed.'));
    }
  };

  const currentLogo = brandingForm.logoUrl || companyLogo || logoImage;

  return (
    <div className={`dashboard-container ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {sidebarOpen && <div className="overlay" onClick={toggleSidebar} />}

      {saveMessage && <div className={`success-message-banner ${saveTone === 'error' ? 'error' : ''}`} role="status">{saveMessage}</div>}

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
          <div className="copyright">© 2026 David Home Finishing Center<br />All rights reserved</div>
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
              <h1 className="header-title">Settings</h1>
              <p className="header-subtitle">Manage your store configuration and preferences</p>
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

        {/* SETTINGS CONTENT */}
        <div className="content">
          <div className="settings-container">
              <SettingsHub
                settingsRead={settingsRead}
                companyForm={companyForm}
                brandingForm={brandingForm}
                companyErrors={companyErrors}
                isEditMode={isEditMode}
                currentLogo={currentLogo}
                storedUser={storedUser}
                logoInputRef={logoInputRef}
                savingSection={savingSection}
                onCompanyChange={handleCompanyChange}
                onLogoUpload={handleLogoUpload}
                onRemoveLogo={handleRemoveLogo}
                onUnlockEdit={handleEnableEdit}
                onCancelEdit={handleCancelEdit}
                onSaveCompany={() => handleSave('company', companyForm)}
                onSaveBranding={() => handleSave('branding', brandingForm)}
              />
          </div>
        </div>
      </main>
    </div>
  );
};

export default Settings;
