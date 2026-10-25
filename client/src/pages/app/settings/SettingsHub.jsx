import ViewIcon from '../../../components/ViewIcon';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { passwordPolicyError } from '../../../utils/passwordPolicy';
import ActiveSessions from '../../../components/ActiveSessions';
import TrustedDevices from '../../../components/TrustedDevices';
import BackupPanel from '../../../components/BackupPanel';
import ReceiptPrintSetup from '../../../components/ReceiptPrintSetup';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DatabaseBackup,
  Activity,
  Archive,
  ArrowRightLeft,
  Building2,
  CalendarDays,
  CircleDollarSign,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  KeyRound,
  LogIn,
  Lock,
  Mail,
  Package,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  Upload,
  UserRound,
  UserPlus,
  X
} from 'lucide-react';
import { archiveAPI, auditLogAPI, authAPI, procurementAPI, productAPI, supplierAPI, userAPI } from '../../../services/api';
import { confirmAction, notify } from '../../../services/notify';
import SystemState, { InlineLoader, LoadingSkeleton } from '../../../components/SystemState';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import { getErrorMessage } from '../../../utils/errorMessages';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { useErrorToast } from '../../../hooks/useErrorToast';

const SETTINGS_TABS = [
  { id: 'company', label: 'Company Information', hint: 'Business details', icon: Building2, permission: 'settingsCompanyInformation' },
  { id: 'branding', label: 'Branding', hint: 'Company logo', icon: ImageIcon, permission: 'settingsBranding' },
  { id: 'account', label: 'Account & Security', hint: 'Profile and password', icon: ShieldCheck, permission: 'settingsAccountsSecurity' },
  { id: 'activity', label: 'System Activity', hint: 'Audit history', icon: Activity, permission: 'settingsSystemActivity' },
  { id: 'archive', label: 'Archive', hint: 'Restore records', icon: Archive, permission: 'settingsArchive' },
  // No staff permission exists for this one, so only the owner sees it.
  { id: 'backups', label: 'Backups', hint: 'Database backups', icon: DatabaseBackup, permission: 'settingsBackups' }
];

const ACTIVITY_DATE_OPTIONS = [
  { value: '', label: 'Any date' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' }
];

const startCase = (value) => String(value || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, (char) => char.toUpperCase());

const parseDetails = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

// Archive table: short date and time on one line, e.g. 10/12/26, 11:16 PM.
const formatShortDateTime = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return 'Not available';
  const day = date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' });
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time}`;
};

const formatDateTime = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};

const formatActivityTimestamp = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    return { date: 'Not available', time: '' };
  }

  return {
    date: date.toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }),
    time: date.toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit'
    })
  };
};

const getActivitySummary = (entry) => {
  const details = parseDetails(entry?.details);
  if (details && typeof details === 'object') {
    const record = details.product || details.user || details.sale || details.category;
    const name = record?.name || record?.fullName || record?.sku;
    const normalizedAction = String(entry?.action || '').toLowerCase() === 'return' ? 'replacement' : String(entry?.action || '');
    if (name) return `${startCase(normalizedAction)} ${name}`;
    if (details.detail) return startCase(String(details.detail).replace(/return/gi, 'replacement'));
  }
  if (typeof details === 'string' && details.trim()) return details.replace(/return/gi, 'replacement');
  return `${startCase(String(entry?.action || '').replace(/return/gi, 'replacement'))} ${startCase(entry?.entity)}`.trim();
};

const ACTIVITY_MODULE_LABELS = {
  Auth: 'Account',
  Security: 'Account',
  User: 'Users',
  Sale: 'Sales',
  Product: 'Products',
  ProductCategory: 'Products',
  StockMovement: 'Inventory',
  CashBalance: 'Cash',
  CashAdjustment: 'Cash',
  CashReconciliation: 'Cash',
  Settings: 'Company Settings',
  Supplier: 'Procurement',
  PurchaseOrder: 'Procurement',
  Receiving: 'Procurement'
};

const getActivityModule = (entry) => ACTIVITY_MODULE_LABELS[entry?.entity] || startCase(entry?.entity || 'System');
const getActivityRecord = (entry) => {
  const details = parseDetails(entry?.details);
  if (!details || typeof details !== 'object') return entry?.actor || entry?.actorId || 'System record';
  if (details.deviceId && details.label) return details.label;
  const record = details.product || details.user || details.sale || details.category || details.movement || details.adjustment || details.balance || details.supplier || details.purchaseOrder || details.receiving || details.po;
  const linkedProduct = record?.product && typeof record.product === 'object' ? record.product : null;
  const label = record?.name || record?.fullName || record?.customerName || record?.sku || record?.poNumber || record?.reference || linkedProduct?.name || linkedProduct?.sku || details.meta?.name || details.meta?.sku || details.meta?.categoryName || details.meta?.poNumber;
  if (label) return label;
  if (entry.entity === 'Sale' && record?._id) return `TXN-${String(record._id).slice(-4).toUpperCase()}`;
  if (entry.entity === 'CashAdjustment' && record?._id) return `ADJ-${String(record._id).slice(-4).toUpperCase()}`;
  if (entry.entity === 'CashReconciliation' && record?.businessDate) return `Cash count ${record.businessDate}`;
  return entry?.actor || entry?.actorId || 'System record';
};
const getActivityTone = (entry) => {
  const details = parseDetails(entry?.details);
  const key = `${entry?.action || ''} ${details?.detail || ''}`;
  if (/deactiv|delete|reject|cancel/i.test(key)) return 'danger';
  if (/archive|remove|settings|return|replace/i.test(key)) return 'warning';
  if (/create|add|sale|receiv|restore/i.test(key)) return 'success';
  if (/update|stock|status/i.test(key)) return 'info';
  return 'neutral';
};
const getActivityInitials = (entry) => String(entry?.actor || entry?.actorId || 'U').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const getActivityDetailKey = (entry) => String(parseDetails(entry?.details)?.detail || '').toLowerCase();
const getActivityLabel = (entry) => {
  const detailKey = getActivityDetailKey(entry);
  if (detailKey) return startCase(detailKey.replace(/return/gi, 'replacement'));
  return startCase(String(entry?.action || 'activity').replace(/return/gi, 'replacement'));
};
const getActivityIcon = (entry) => {
  const key = `${String(entry?.entity || '').toLowerCase()} ${String(entry?.action || '').toLowerCase()} ${getActivityDetailKey(entry)}`;
  if (/login|logout|auth|otp|password/.test(key)) return LogIn;
  if (/sale|cash|payment/.test(key)) return CircleDollarSign;
  if (/stock|inventory|product/.test(key)) return Package;
  if (/supplier|purchase_order|receiving|procurement/.test(key)) return Truck;
  if (/return|replacement/.test(key)) return ArrowRightLeft;
  if (/user|register|invite/.test(key)) return UserPlus;
  if (/settings|branding|company/.test(key)) return Store;
  return Activity;
};
const getModuleIcon = (entry) => {
  const key = String(entry?.entity || '').toLowerCase();
  if (key === 'auth' || key === 'security') return ShieldCheck;
  if (key === 'sale' || key === 'cashbalance' || key === 'cashadjustment') return CircleDollarSign;
  if (key === 'product' || key === 'productcategory' || key === 'stockmovement') return Package;
  if (key === 'supplier' || key === 'purchaseorder' || key === 'receiving') return Truck;
  if (key === 'user') return UserRound;
  if (key === 'settings') return Building2;
  return Activity;
};
const getModuleSlug = (entry) => String(entry?.entity || '').toLowerCase() || 'system';

const SectionHeading = ({ icon, title, description, action }) => (
  <div className="settings-module-heading">
    <div>
      <div className="settings-module-title-row">
        <span className="settings-module-icon">{React.createElement(icon, { size: 20 })}</span>
        <h2>{title}</h2>
      </div>
      <p>{description}</p>
    </div>
    {action}
  </div>
);

const Field = ({ label, icon, error, hint, className = '', children }) => (
  <div className={`settings-hub-field ${className}`.trim()}>
    <label>
      {icon && React.createElement(icon, { size: 15 })}
      {label}
    </label>
    {children}
    {error && <span className="settings-hub-error">{error}</span>}
    {!error && hint && <span className="settings-hub-hint">{hint}</span>}
  </div>
);

const ActivityFilterDropdown = ({ id, icon: Icon, value, options, open, onToggle, onChange }) => {
  const selectedOption = options.find((option) => option.value === value) || options[0];

  return (
    <div className={`settings-activity-dropdown ${open ? 'open' : ''}`} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="settings-activity-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={onToggle}
      >
        {Icon && <Icon size={18} />}
        <span>{selectedOption?.label}</span>
        <ChevronDown size={17} />
      </button>
      {open && (
        <div className="settings-activity-dropdown-menu" role="listbox" aria-label={id}>
          {options.map((option) => {
            const selected = option.value === value;

            return (
              <button
                key={option.value || 'all'}
                type="button"
                className={selected ? 'selected' : ''}
                role="option"
                aria-selected={selected}
                onClick={() => onChange(option.value)}
              >
                <span>{option.label}</span>
                {selected && <Check size={16} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const SettingsHub = ({
  settingsRead,
  companyForm,
  brandingForm,
  companyErrors,
  isEditMode,
  currentLogo,
  storedUser,
  logoInputRef,
  savingSection,
  onCompanyChange,
  onLogoUpload,
  onRemoveLogo,
  onUnlockEdit,
  onCancelEdit,
  onSaveCompany,
  onSaveBranding
}) => {
  const [activeTab, setActiveTab] = useUrlTab('company', SETTINGS_TABS.map((tab) => tab.id));
  const profileRead = useCachedQuery('profile', {}, () => authAPI.getProfile());
  const profile = profileRead.data?.user || storedUser || {};
  const [profileNameDraft, setProfileName] = useState(null);
  const profileName = profileNameDraft ?? profile.fullName ?? profile.name ?? '';
  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [activityFilters, setActivityFilters] = useState({ q: '', entity: '', action: '', days: '' });
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [openActivityFilter, setOpenActivityFilter] = useState('');
  const [openArchiveFilter, setOpenArchiveFilter] = useState('');
  const [visibleActivityCount, setVisibleActivityCount] = useState(10);
  const [visibleArchiveCount, setVisibleArchiveCount] = useState(10);
  const archiveAction = useAsyncAction();
  useErrorToast(archiveAction.error, 'The archive action could not be confirmed. Refresh the archive before retrying.');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveType, setArchiveType] = useState('all');

  const normalizedRole = String(profile?.role || storedUser?.role || '').toLowerCase();
  const isOwner = normalizedRole === 'admin' || normalizedRole === 'owner';
  const userPermissions = useMemo(() => storedUser?.permissions || {}, [storedUser]);
  const hasSettingsPermission = useCallback((permissionKey) => (
    permissionKey === 'settingsAccountsSecurity'
    || isOwner
    || Boolean(userPermissions[permissionKey])
    || Boolean(userPermissions.settings)
  ), [isOwner, userPermissions]);
  const accessibleSettingsTabs = useMemo(() => (
    SETTINGS_TABS.filter((tab) => hasSettingsPermission(tab.permission))
  ), [hasSettingsPermission]);
  const visibleTab = accessibleSettingsTabs.some((tab) => tab.id === activeTab)
    ? activeTab : accessibleSettingsTabs[0]?.id;
  const canViewArchive = hasSettingsPermission('settingsArchive');
  const canRestoreProducts = isOwner || Boolean(userPermissions.productCatalog);
  const canRestoreUsers = isOwner || Boolean(userPermissions.userManagement);
  const canRestoreSuppliers = isOwner || Boolean(userPermissions.supplyProcurement);
  const canRestorePurchaseOrders = isOwner || Boolean(userPermissions.supplyProcurement);


  const debouncedActivitySearch = useDebouncedValue(activityFilters.q);
  const activityParams = {
    page: 1, limit: 100,
    ...(debouncedActivitySearch.trim() ? { q: debouncedActivitySearch.trim() } : {}),
    ...(activityFilters.entity ? { entity: activityFilters.entity } : {}),
    ...(activityFilters.action ? { action: activityFilters.action } : {}),
    ...(activityFilters.days ? { days: activityFilters.days } : {})
  };
  const activityEnabled = activeTab === 'activity' && hasSettingsPermission('settingsSystemActivity');
  const activityRead = useCachedQuery('audit-entries', activityParams, () => auditLogAPI.getEntries(activityParams), { enabled: activityEnabled });
  const activityOptionsRead = useCachedQuery('audit-options', {}, () => auditLogAPI.getFilterOptions(), { enabled: activityEnabled, fallback: { entities: [], actions: [] } });
  const activityEntries = activityRead.data?.entries || [];
  const activityTotal = activityRead.data?.total || 0;
  const activityOptions = activityOptionsRead.data;
  const activityLoading = activityRead.loading;
  const activityError = activityRead.error || activityOptionsRead.error;
  const reloadActivity = () => Promise.all([activityRead.reload(), activityOptionsRead.reload()]);

  useEffect(() => {
    if (!openActivityFilter && !openArchiveFilter) return undefined;

    const closeDropdown = () => {
      setOpenActivityFilter('');
      setOpenArchiveFilter('');
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeDropdown();
    };

    document.addEventListener('click', closeDropdown);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('click', closeDropdown);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openActivityFilter, openArchiveFilter]);

  const archiveRead = useCachedQuery('archive-view', { canRestoreProducts, canRestoreUsers, canRestoreSuppliers, canRestorePurchaseOrders }, async () => {
        const [products, users, suppliers, purchaseOrders] = await Promise.all([
          canRestoreProducts ? productAPI.getArchived() : Promise.resolve([]),
          canRestoreUsers ? userAPI.getArchived() : Promise.resolve([]),
          canRestoreSuppliers ? supplierAPI.getArchived() : Promise.resolve([]),
          canRestorePurchaseOrders ? procurementAPI.getArchivedPurchaseOrders() : Promise.resolve([])
        ]);
    return [
      ...(products || []).map((item) => ({ ...item, archiveType: 'product' })),
      ...(users || []).map((item) => ({ ...item, archiveType: 'user' })),
      ...(suppliers || []).map((item) => ({ ...item, archiveType: 'supplier' })),
      ...(purchaseOrders || []).map((item) => ({ ...item, archiveType: 'purchaseOrder' }))
    ];
  }, { enabled: activeTab === 'archive' && canViewArchive, fallback: [] });
  const archiveItems = archiveRead.data;
  const setArchiveItems = archiveRead.setData;
  const archiveLoading = archiveRead.loading;
  const archiveError = archiveRead.error;

  useEffect(() => {
    if (!accessibleSettingsTabs.length) return;
    if (!accessibleSettingsTabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(accessibleSettingsTabs[0].id);
    }
  }, [accessibleSettingsTabs, activeTab, setActiveTab]);

  const filteredArchiveItems = useMemo(() => {
    const query = archiveSearch.trim().toLowerCase();
    return archiveItems.filter((item) => {
      const searchable = item.archiveType === 'user'
        ? `${item.fullName || item.name} ${item.email || item.ownerEmailAddress} ${item.role} ${item.archivedBy}`
        : item.archiveType === 'supplier'
          ? `${item.company} ${item.contactPerson} ${item.email} ${item.phone} ${(item.categories || []).join(' ')} ${item.archivedBy}`
          : item.archiveType === 'purchaseOrder'
            ? `${item.poNumber} ${item.supplier} ${item.status} ${item.archivedBy}`
            : `${item.name} ${item.sku} ${item.category} ${item.archivedBy}`;
      const matchesQuery = !query || searchable.toLowerCase().includes(query);
      const module = item.archiveType === 'supplier' || item.archiveType === 'purchaseOrder'
        ? 'procurement'
        : item.archiveType === 'user'
          ? 'users'
          : 'products';
      const matchesModule = archiveType === 'all' || module === archiveType;
      return matchesQuery && matchesModule;
    })
      // Newest archived first, whatever module it came from.
      .sort((a, b) => (Date.parse(b.archivedAt || b.updatedAt) || 0) - (Date.parse(a.archivedAt || a.updatedAt) || 0));
  }, [archiveItems, archiveSearch, archiveType]);
  const activityFiltersActive = Object.values(activityFilters).some((value) => Boolean(String(value || '').trim()));
  const archiveFiltersActive = Boolean(archiveSearch.trim()) || archiveType !== 'all';
  const visibleActivityEntries = activityEntries.slice(0, visibleActivityCount);
  const visibleArchiveItems = filteredArchiveItems.slice(0, visibleArchiveCount);

  useEffect(() => {
    setVisibleActivityCount(10);
  }, [activityFilters]);

  useEffect(() => {
    setVisibleArchiveCount(10);
  }, [archiveSearch, archiveType]);

  const saveProfile = async () => {
    const name = profileName.trim();
    if (name.length < 2 || name.length > 100) {
      notify.error('Display name must be between 2 and 100 characters.');
      return;
    }
    try {
      setProfileLoading(true);
      const response = await authAPI.updateProfile({ fullName: name });
      const updated = response?.user || { ...profile, fullName: name };
      profileRead.setData({ user: updated });
      setProfileName(null);
      const storageKey = localStorage.getItem('user') ? 'local' : 'session';
      const mergedUser = { ...(storedUser || {}), ...updated, fullName: name };
      if (storageKey === 'local') localStorage.setItem('user', JSON.stringify(mergedUser));
      else sessionStorage.setItem('user', JSON.stringify(mergedUser));
      notify.success('Profile updated.');
    } catch (error) {
      notify.error(error.response?.data?.message || 'Failed to update profile.');
    } finally {
      setProfileLoading(false);
    }
  };

  const validatePassword = () => {
    const errors = {};
    if (!passwordForm.currentPassword) errors.currentPassword = 'Enter your current password.';
    const policyError = passwordPolicyError(passwordForm.newPassword);
    if (policyError) errors.newPassword = policyError;
    if (passwordForm.currentPassword && passwordForm.newPassword && passwordForm.currentPassword === passwordForm.newPassword) {
      errors.newPassword = 'New password must be different from your current password.';
    }
    if (passwordForm.confirmPassword !== passwordForm.newPassword) errors.confirmPassword = 'Passwords do not match.';
    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const changePassword = async () => {
    if (!validatePassword()) return;
    try {
      setPasswordLoading(true);
      const response = await authAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordErrors({});
      notify.success(response?.message || 'Password changed successfully.');
      if (response?.requiresLogin) {
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/login';
      }
    } catch (error) {
      notify.error(error.response?.data?.message || 'Failed to change password.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const mutateArchivedItem = async (item, deleting = false) => {
    try {
      await archiveAction.run(async () => {
        const name = item.fullName || item.name || item.company || item.poNumber || 'This record';
        const id = item.id || item._id;
        const confirmed = await confirmAction({
          title: deleting ? 'Delete this archived record?' : 'Restore this record?',
          text: deleting
            ? `${name} will be removed from Archive and cannot be restored. Historical transactions and audit references will be retained.`
            : `${name} will return to its active module.`,
          confirmText: deleting ? 'Delete Record' : 'Restore Record', cancelText: 'Cancel'
        });
        if (!confirmed) return;
        if (!navigator.onLine) throw new Error('Offline');
        if (deleting) await archiveAPI.delete(item.archiveType, id);
        else {
          const restore = { product: productAPI.restore, user: userAPI.restore,
            supplier: supplierAPI.restore, purchaseOrder: procurementAPI.restorePurchaseOrder };
          await restore[item.archiveType](id);
        }
        setArchiveItems(items => items.filter(current =>
          !(current.archiveType === item.archiveType && (current.id || current._id) === id)));
        notify.success(`${name} ${deleting ? 'deleted from Archive' : 'restored successfully'}.`);
      });
    } catch (error) {
      notify.error(getErrorMessage(error, 'The action could not be confirmed. Refresh the archive before retrying.'));
      if ([404, 409].includes(error.response?.status)) archiveRead.reload();
    }
  };

  const renderCompany = () => (
    <div className="settings-module-stack">
      <SectionHeading
        icon={Building2}
        title="Company Information"
        description="Basic information about your business. It appears on receipts and printed reports."
        action={!isEditMode ? (
          <button type="button" className="settings-hub-secondary-btn" onClick={onUnlockEdit}>
            <Pencil size={16} /> Edit
          </button>
        ) : null}
      />
      <section className="settings-hub-panel">
        <div className="settings-hub-grid">
          <Field label="Business Name" error={companyErrors.businessName}>
            <input value={companyForm.businessName} onChange={onCompanyChange('businessName')} disabled={!isEditMode} maxLength={100} />
          </Field>
          <Field label="Business Type / Industry" error={companyErrors.businessType}>
            <input value={companyForm.businessType} onChange={onCompanyChange('businessType')} disabled={!isEditMode} maxLength={100} />
          </Field>
          <Field label="Business Contact Number" icon={Phone} error={companyErrors.contactNumber}>
            <input value={companyForm.contactNumber} onChange={onCompanyChange('contactNumber')} disabled={!isEditMode} inputMode="numeric" maxLength={11} />
          </Field>
          <Field label="Business Email" icon={Mail} error={companyErrors.businessEmail}>
            <input type="email" value={companyForm.businessEmail} onChange={onCompanyChange('businessEmail')} disabled={!isEditMode} maxLength={64} />
          </Field>
          <Field label="TIN (printed on receipts)" error={companyErrors.tin}>
            <input value={companyForm.tin || ''} onChange={onCompanyChange('tin')} disabled={!isEditMode} inputMode="numeric" maxLength={17} placeholder="123-456-789-000" />
          </Field>
          <Field label="Business Address" error={companyErrors.businessAddress} className="settings-hub-span-full">
            <input value={companyForm.businessAddress} onChange={onCompanyChange('businessAddress')} disabled={!isEditMode} maxLength={100} />
          </Field>
        </div>
        {isEditMode && (
          <div className="settings-hub-actions">
            <span>Editing is unlocked for this session.</span>
            <button type="button" className="settings-hub-secondary-btn" onClick={onCancelEdit} disabled={Boolean(savingSection)}><X size={16} /> Cancel</button>
            <button type="button" className="settings-hub-primary-btn" onClick={onSaveCompany} disabled={Boolean(savingSection)}><Save size={16} /> {savingSection === 'company' ? 'Saving...' : 'Save Changes'}</button>
          </div>
        )}
      </section>
    </div>
  );

  const renderBranding = () => (
    <div className="settings-module-stack">
      <SectionHeading
        icon={ImageIcon}
        title="Branding"
        description="Your company logo appears in the sidebar, on printed receipts and on reports."
        action={!isEditMode ? (
          <button type="button" className="settings-hub-secondary-btn" onClick={onUnlockEdit}>
            <Pencil size={16} /> Edit
          </button>
        ) : null}
      />
      <section className="settings-hub-panel settings-branding-layout">
        <div className="settings-current-logo">
          <span>Current Logo</span>
          <div className="settings-current-logo-frame">
            <img src={currentLogo} alt="Current company logo" />
          </div>
        </div>
        <div className="settings-branding-controls">
          <input
            ref={logoInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
            className="logo-upload-input"
            onChange={onLogoUpload}
            disabled={!isEditMode}
          />
          <button type="button" className="settings-logo-dropzone" onClick={() => isEditMode && logoInputRef.current?.click()} disabled={!isEditMode}>
            <span><Upload size={20} /></span>
            <strong>Click to upload company logo</strong>
            <small>PNG, JPG, or SVG up to 5MB</small>
          </button>
          <div className="settings-branding-buttons">
            <button type="button" className="settings-hub-secondary-btn" onClick={() => logoInputRef.current?.click()} disabled={!isEditMode}>
              <Upload size={16} /> {brandingForm.logoUrl ? 'Replace Logo' : 'Upload Logo'}
            </button>
            <button type="button" className="settings-hub-danger-btn" onClick={onRemoveLogo} disabled={!isEditMode || !brandingForm.logoUrl}>
              <Trash2 size={16} /> Remove Logo
            </button>
          </div>
          <p>For best results, use a square image at least 256 x 256 pixels with a transparent or white background.</p>
        </div>
        {isEditMode && (
          <div className="settings-hub-actions settings-hub-span-full">
            <span>Preview your changes before saving.</span>
            <button type="button" className="settings-hub-secondary-btn" onClick={onCancelEdit} disabled={Boolean(savingSection)}><X size={16} /> Cancel</button>
            <button type="button" className="settings-hub-primary-btn" onClick={onSaveBranding} disabled={Boolean(savingSection)}><Save size={16} /> {savingSection === 'branding' ? 'Saving...' : 'Save Branding'}</button>
          </div>
        )}
      </section>
      <ReceiptPrintSetup />
    </div>
  );

  const renderAccount = () => (
    <div className="settings-module-stack settings-module-stack-spacious">
      <div>
        <SectionHeading icon={UserRound} title="My Profile" description="These details identify you inside FinStock and in the audit log." />
        <section className="settings-hub-panel">
          <div className="settings-hub-grid">
            <Field label="Display Name">
              <input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={100} />
              {profileRead.error && <SystemState state="error" compact message={profileRead.error} actionLabel="Retry" onAction={profileRead.reload} />}
            </Field>
            <Field label="Role" hint="Roles are managed by the owner in User Management.">
              <input value={startCase(profile?.customRoleName || profile?.role || 'User')} disabled />
            </Field>
            <Field label="Account Email" hint="This email is used to sign in and recover your account." className="settings-hub-span-full">
              <input value={profile?.ownerEmailAddress || profile?.businessEmail || storedUser?.email || ''} disabled />
            </Field>
          </div>
          <div className="settings-hub-actions">
            <span />
            <button type="button" className="settings-hub-primary-btn" onClick={saveProfile} disabled={profileLoading || profileName.trim() === (profile?.fullName || '')}>
              <Save size={16} /> {profileLoading ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </section>
      </div>
      <div>
        <SectionHeading icon={KeyRound} title="Password" description="Change your own password anytime - no need to ask the owner." />
        <section className="settings-hub-panel">
          <div className="settings-hub-grid">
            <Field label="Current Password" icon={KeyRound} error={passwordErrors.currentPassword} className="settings-hub-span-full">
              <input type={showPasswords ? 'text' : 'password'} value={passwordForm.currentPassword} onChange={(event) => setPasswordForm((form) => ({ ...form, currentPassword: event.target.value }))} autoComplete="current-password" />
            </Field>
            <Field label="New Password" error={passwordErrors.newPassword} hint="8+ characters with uppercase, lowercase, number and symbol; maximum 72 UTF-8 bytes.">
              <input type={showPasswords ? 'text' : 'password'} value={passwordForm.newPassword} onChange={(event) => setPasswordForm((form) => ({ ...form, newPassword: event.target.value }))} autoComplete="new-password" />
            </Field>
            <Field label="Confirm New Password" error={passwordErrors.confirmPassword}>
              <input type={showPasswords ? 'text' : 'password'} value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm((form) => ({ ...form, confirmPassword: event.target.value }))} autoComplete="new-password" />
            </Field>
          </div>
          <div className="settings-password-strength" aria-label="Password requirements">
            {[8, 10, 12, 14].map((length) => <span key={length} className={passwordForm.newPassword.length >= length ? 'active' : ''} />)}
          </div>
          <div className="settings-hub-actions">
            <button type="button" className="settings-password-toggle" onClick={() => setShowPasswords((visible) => !visible)}>
              {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
              {showPasswords ? 'Hide passwords' : 'Show passwords'}
            </button>
            <button type="button" className="settings-hub-primary-btn" onClick={changePassword} disabled={passwordLoading}>
              <KeyRound size={16} /> {passwordLoading ? 'Changing...' : 'Change Password'}
            </button>
          </div>
        </section>
        <p className="settings-security-note"><Info size={16} /> Use a password that you do not reuse on another account.</p>
      </div>
      <ActiveSessions />
      <TrustedDevices />
    </div>
  );

  const renderActivity = () => (
    <div className="settings-module-stack">
      <SectionHeading icon={Activity} title="System Activity" description="A readable history of what happened in FinStock - who did it, what they did and when." />
      <section className="settings-table-panel settings-activity-panel">
        <div className="settings-activity-toolbar">
          <div className="settings-activity-heading">
            <h3>Activity history</h3>
            <span>{activityTotal}</span>
          </div>
          <div className="settings-activity-filters">
            <div className="settings-search-control">
              <Search size={17} />
              <input placeholder="Search activity, user, or record" value={activityFilters.q} onChange={(event) => setActivityFilters((filters) => ({ ...filters, q: event.target.value }))} />
            </div>
            <ActivityFilterDropdown
              id="Filter by entity"
              value={activityFilters.entity}
              options={[{ value: '', label: 'All Entities' }, ...activityOptions.entities.map((entity) => ({ value: entity, label: startCase(entity) }))]}
              open={openActivityFilter === 'entity'}
              onToggle={() => setOpenActivityFilter((current) => (current === 'entity' ? '' : 'entity'))}
              onChange={(value) => {
                setActivityFilters((filters) => ({ ...filters, entity: value }));
                setOpenActivityFilter('');
              }}
            />
            <ActivityFilterDropdown
              id="Filter by action"
              value={activityFilters.action}
              options={[{ value: '', label: 'All Actions' }, ...activityOptions.actions.map((action) => ({ value: action, label: startCase(action) }))]}
              open={openActivityFilter === 'action'}
              onToggle={() => setOpenActivityFilter((current) => (current === 'action' ? '' : 'action'))}
              onChange={(value) => {
                setActivityFilters((filters) => ({ ...filters, action: value }));
                setOpenActivityFilter('');
              }}
            />
            <ActivityFilterDropdown
              id="Filter by date"
              icon={CalendarDays}
              value={activityFilters.days}
              options={ACTIVITY_DATE_OPTIONS.map((option) => ({ ...option, label: option.value ? option.label : 'All Time' }))}
              open={openActivityFilter === 'days'}
              onToggle={() => setOpenActivityFilter((current) => (current === 'days' ? '' : 'days'))}
              onChange={(value) => {
                setActivityFilters((filters) => ({ ...filters, days: value }));
                setOpenActivityFilter('');
              }}
            />
            <button type="button" className="settings-hub-secondary-btn" onClick={() => setActivityFilters({ q: '', entity: '', action: '', days: '' })}>
              <X size={16} /> Clear
            </button>
          </div>
        </div>
        {activityError && <div className="settings-state-message error"><span>{activityError}</span><button type="button" onClick={() => reloadActivity()}>Retry</button></div>}
        {activityLoading ? (
          <LoadingSkeleton rows={5} compact label="Loading system activity" />
        ) : activityEntries.length === 0 ? (
          <SystemState
            state="empty"
            compact
            icon={Activity}
            title={activityFiltersActive ? 'No activity matches these filters' : 'No system activity yet'}
            message={activityFiltersActive ? 'Try another keyword or reset the filters.' : 'Audited actions will appear here after users make changes.'}
            actionLabel={activityFiltersActive ? 'Clear filters' : undefined}
            onAction={activityFiltersActive ? () => setActivityFilters({ q: '', entity: '', action: '', days: '' }) : undefined}
            actionIcon={RotateCcw}
          />
        ) : (
          <div className="settings-table-scroll">
            <table className="settings-hub-table settings-activity-table">
              <colgroup><col className="activity-col-date" /><col className="activity-col-user" /><col className="activity-col-action" /><col className="activity-col-module" /><col className="activity-col-record" /><col className="activity-col-details" /></colgroup>
              <thead><tr><th>Date &amp; Time</th><th>User</th><th>Activity</th><th>Module</th><th>Affected Record</th><th>Details</th></tr></thead>
              <tbody>
                {visibleActivityEntries.map((entry) => {
                  const timestamp = formatActivityTimestamp(entry.timestamp);
                  const ActivityChipIcon = getActivityIcon(entry);
                  const ModuleIcon = getModuleIcon(entry);
                  const activityLabel = getActivityLabel(entry);
                  const moduleLabel = getActivityModule(entry);

                  return (
                    <tr key={entry.id}>
                      <td className="settings-activity-date"><strong>{timestamp.date}</strong><small>{timestamp.time}</small></td>
                      <td><div className="settings-activity-user"><span>{getActivityInitials(entry)}</span><div><strong>{entry.actor || entry.actorId || 'Unknown user'}</strong>{entry.actorId && entry.actorId !== entry.actor && <small>{entry.actorId}</small>}</div></div></td>
                      <td>
                        <div className="settings-activity-main">
                          <span className={`settings-activity-pill ${getActivityTone(entry)}`}><ActivityChipIcon size={13} />{activityLabel}</span>
                          <small>{getActivitySummary(entry)}</small>
                        </div>
                      </td>
                      <td><span className={`settings-module-pill module-${getModuleSlug(entry)}`}><ModuleIcon size={13} />{moduleLabel}</span></td>
                      <td className="settings-activity-record">{getActivityRecord(entry)}</td>
                      <td><button data-view-icon-only="true" type="button" className="settings-icon-action settings-activity-view-btn" onClick={() => setSelectedActivity(entry)} title="View activity details" aria-label="View activity details"><ViewIcon /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!activityLoading && activityEntries.length > 0 && (
          <div className="st-pagination">
            <span className="st-pagination-info">
              Showing {visibleActivityEntries.length} of {activityEntries.length} activity records
            </span>
            {visibleActivityEntries.length < activityEntries.length && (
              <div className="st-pagination-controls">
                <button type="button" className="st-page-btn" onClick={() => setVisibleActivityCount((count) => count + 10)}>
                  See More
                </button>
                <button type="button" className="st-page-btn" onClick={() => setVisibleActivityCount(activityEntries.length)}>
                  Show All
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );

  const renderArchive = () => (
    <div className="settings-module-stack">
      <SectionHeading icon={Archive} title="Archive" description="Restore archived records or delete them from Archive." />
      {archiveAction.processing && <InlineLoader label="Processing archive action…" />}
      {!canViewArchive ? (
        <SystemState state="restricted" compact icon={Lock} title="Archive access required" message="Ask the owner to grant Product Catalog or User Management permission before viewing archived records." />
      ) : (
        <>
          <section className="settings-table-panel settings-archive-panel">
            <div className="settings-archive-toolbar">
              <div className="settings-archive-heading">
                <h3>Archived records</h3>
                <span>{filteredArchiveItems.length}</span>
              </div>
              <div className="settings-archive-actions">
              <div className="settings-search-control settings-archive-search">
                <Search size={17} />
                <input placeholder="Search records, purchase orders, SKU, category, or email" value={archiveSearch} onChange={(event) => setArchiveSearch(event.target.value)} />
              </div>
            <ActivityFilterDropdown
              id="Filter archived records by module"
              value={archiveType}
              options={[
                { value: 'all', label: 'All Modules' },
                { value: 'products', label: 'Product Catalog' },
                { value: 'users', label: 'User Management' },
                { value: 'procurement', label: 'Supply & Procurement' }
              ]}
              open={openArchiveFilter === 'type'}
              onToggle={() => setOpenArchiveFilter((current) => (current === 'type' ? '' : 'type'))}
              onChange={(value) => {
                setArchiveType(value);
                setOpenArchiveFilter('');
              }}
            />
              </div>
            </div>
            {archiveError && <SystemState state="error" compact title="Archive could not be loaded" message={archiveError}
              actionLabel="Retry" onAction={() => archiveRead.reload()} />}
            {archiveLoading ? (
              <LoadingSkeleton rows={5} compact label="Loading archived records" />
            ) : archiveError && archiveItems.length === 0 ? null : filteredArchiveItems.length === 0 ? (
              <SystemState
                state="empty"
                compact
                icon={Archive}
                title={archiveItems.length ? 'No archived records match these filters' : 'Nothing archived yet'}
                message={archiveItems.length ? 'Clear the search and module filter to see all archived records.' : 'Archived products, suppliers, users, and purchase orders can be restored here.'}
                actionLabel={archiveFiltersActive ? 'Clear filters' : undefined}
                onAction={archiveFiltersActive ? () => { setArchiveSearch(''); setArchiveType('all'); } : undefined}
                actionIcon={RotateCcw}
              />
            ) : (
              <div className="settings-table-scroll">
                <table className="settings-hub-table settings-archive-table">
                  <thead><tr><th>Record</th><th>Module</th><th>Type</th><th>Archived By</th><th>Date Archived</th><th className="settings-archive-actions-head">Status</th></tr></thead>
                  <tbody>
                    {visibleArchiveItems.map((item) => {
                      const isUserRecord = item.archiveType === 'user';
                      const isSupplierRecord = item.archiveType === 'supplier';
                      const isPurchaseOrder = item.archiveType === 'purchaseOrder';
                      const recordId = item.id || item._id;
                      const name = isUserRecord
                        ? (item.fullName || item.name || 'Unnamed user')
                        : isSupplierRecord
                          ? (item.company || 'Unnamed supplier')
                          : isPurchaseOrder
                            ? (item.poNumber || 'Purchase order')
                            : item.name;
                      const subtext = isUserRecord
                        ? (item.email || item.ownerEmailAddress || 'No email')
                        : isSupplierRecord
                          ? (item.email || item.phone || 'No contact details')
                          : isPurchaseOrder
                            ? (item.supplier || 'No supplier')
                            : item.sku;
                      const moduleLabel = isUserRecord ? 'User Management' : isPurchaseOrder || isSupplierRecord ? 'Supply & Procurement' : 'Product Catalog';
                      const moduleClass = isUserRecord ? 'module-user' : isPurchaseOrder ? 'module-purchaseorder' : isSupplierRecord ? 'module-supplier' : 'module-product';
                      const ModuleIcon = isUserRecord ? UserRound : isPurchaseOrder ? Archive : isSupplierRecord ? Truck : Package;
                      const typeLabel = isPurchaseOrder
                        ? (String(item.status).toLowerCase() === 'cancelled' ? 'Cancelled Purchase Order' : 'Archived Purchase Order')
                        : isUserRecord ? 'Archived User' : isSupplierRecord ? 'Archived Supplier' : 'Archived Product';

                      return (
                        <tr key={`${item.archiveType}-${recordId}`}>
                          <td><strong>{name}</strong><small title={subtext}>{subtext}</small></td>
                          <td><span className={`settings-module-pill ${moduleClass}`}><ModuleIcon size={13} />{moduleLabel}</span></td>
                          <td><span className="settings-activity-pill neutral"><Archive size={13} />{typeLabel}</span></td>
                          <td>{item.archivedBy || 'Unknown user'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatShortDateTime(item.archivedAt || item.updatedAt)}</td>
                          <td><div className="settings-archive-row-actions"><span className="settings-archive-action-pill archived"><Archive size={14} /> Archived</span>
                            <button type="button" className="settings-archive-action-pill restore" disabled={archiveAction.processing} onClick={() => mutateArchivedItem(item)}><RotateCcw size={14} /> Restore</button>
                            <button type="button" className="settings-archive-action-pill delete" disabled={archiveAction.processing}
                              aria-label={`Delete ${item.fullName || item.name || item.company || item.poNumber || 'archived record'}`} title="Delete archived record"
                              onClick={() => mutateArchivedItem(item, true)}><Trash2 size={16} /></button>
                          </div></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!archiveLoading && filteredArchiveItems.length > 0 && (
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing {visibleArchiveItems.length} of {filteredArchiveItems.length} archived records
                </span>
                {visibleArchiveItems.length < filteredArchiveItems.length && (
                  <div className="st-pagination-controls">
                    <button type="button" className="st-page-btn" onClick={() => setVisibleArchiveCount((count) => count + 10)}>
                      See More
                    </button>
                    <button type="button" className="st-page-btn" onClick={() => setVisibleArchiveCount(filteredArchiveItems.length)}>
                      Show All
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );

  const renderActiveTab = () => {
    if (visibleTab === 'account') return renderAccount();
    if (visibleTab === 'activity') return renderActivity();
    if (visibleTab === 'archive') return renderArchive();
    if (visibleTab === 'backups') {
      return (
        <div className="settings-module-stack">
          <SectionHeading icon={DatabaseBackup} title="Backups" description="Daily encrypted backups of the database, and a safe way to check one by restoring it to a copy." />
          <BackupPanel enabled={isOwner} />
        </div>
      );
    }
    if (settingsRead.loading) return <LoadingSkeleton rows={7} label="Loading settings" />;
    if (settingsRead.error && !settingsRead.hasData) {
      return <SystemState state="error" title="Settings could not be loaded" message={settingsRead.error} actionLabel="Retry" onAction={settingsRead.reload} />;
    }
    return <>
      {settingsRead.error && <SystemState state="error" compact title="Settings may be out of date" message={settingsRead.error} actionLabel="Retry" onAction={settingsRead.reload} />}
      {visibleTab === 'branding' ? renderBranding() : renderCompany()}
    </>;
  };

  return (
    <div className="settings-hub">
      <nav className="settings-hub-tabs" aria-label="Settings sections">
        {accessibleSettingsTabs.map((tab) => {
          const Icon = tab.icon;
          const active = visibleTab === tab.id;
          return (
            <button key={tab.id} type="button" className={active ? 'active' : ''} onClick={() => setActiveTab(tab.id)} title={tab.hint} aria-current={active ? 'page' : undefined}>
              <Icon size={17} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
      <div className={`settings-hub-body settings-hub-body-${visibleTab}`}>
        {accessibleSettingsTabs.length ? renderActiveTab() : (
          <SystemState state="restricted" icon={Lock} title="No settings access" message="Ask the owner to grant access to at least one settings module." />
        )}
      </div>

      {selectedActivity && (
        <div className="settings-details-backdrop" onClick={() => setSelectedActivity(null)}>
          <div className="settings-details-modal" role="dialog" aria-modal="true" aria-labelledby="activity-details-title" onClick={(event) => event.stopPropagation()}>
            <div className="settings-details-header">
              <div><h3 id="activity-details-title">Activity Details</h3><p>A complete accountability record for this action.</p></div>
              <button type="button" className="settings-details-close" onClick={() => setSelectedActivity(null)} title="Close" aria-label="Close activity details"><X size={18} strokeWidth={1.8} /></button>
            </div>
            <dl>
              <div><dt>Date & Time</dt><dd>{formatDateTime(selectedActivity.timestamp)}</dd></div>
              <div><dt>User</dt><dd>{selectedActivity.actor || selectedActivity.actorId || 'Unknown user'}</dd></div>
              <div><dt>Module</dt><dd>{startCase(selectedActivity.entity)}</dd></div>
              <div><dt>Activity</dt><dd>{startCase(selectedActivity.action)}</dd></div>
              <div><dt>Summary</dt><dd>{getActivitySummary(selectedActivity)}</dd></div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsHub;
