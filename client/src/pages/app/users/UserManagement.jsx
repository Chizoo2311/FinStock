import ScrollRevealHeader from '../../../components/ScrollRevealHeader';
import ReportPermissionsModal from '../../../components/ReportPermissionsModal';
import { reports, reportSections, withReportSections } from '../../../utils/reportPermissions';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Menu,
  X,
  Package,
  ShoppingCart,
  Users,
  Grid,
  Settings,
  User,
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
  ShieldCheck,
  Search,
  UserPlus,
  Mail,
  Shield,
  MoreHorizontal,
  Power,
  Edit,
  Archive,
  Check
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { userAPI } from '../../../services/api';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { latestUserActivity, relativeUserActivity } from '../../../utils/userActivity.mjs';
import { notify, confirmAction } from '../../../services/notify';
import NotificationBell from '../../../components/NotificationBell';
import AccountProfile from '../../../components/AccountProfile';
import { useCompanyLogo } from '../../../hooks/useCompanyLogo';
import { useSidebarCollapse } from '../../../hooks/useSidebarCollapse';
import '../../../styles/pages/AppLayout.css';
import '../../../styles/pages/ProductCatalog.css';
import '../../../styles/pages/StockManagement.css';
import '../../../styles/pages/UserManagement.css';
import { SEARCH_MAX_LENGTH, normalizeSearchQuery, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { InlineLoader, TableStateRow } from '../../../components/SystemState';
import { getErrorMessage } from '../../../utils/errorMessages';

const REQUIRED_ACCOUNT_PERMISSION = 'settingsAccountsSecurity';

const UserManagement = () => {
  const [reportPermissionEditor, setReportPermissionEditor] = useState(null);
  const companyLogo = useCompanyLogo();
  const NAME_MAX_LENGTH = 64;
  const EMAIL_MAX_LENGTH = 64;
  const NAME_REGEX = /^[A-Za-z]+$/;

  const generateTempPassword = (length = 10) => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%';
    const all = `${upper}${lower}${digits}${symbols}`;
    const randomIndex = (max) => {
      const values = new Uint32Array(1);
      const ceiling = Math.floor(0x100000000 / max) * max;
      do { crypto.getRandomValues(values); } while (values[0] >= ceiling);
      return values[0] % max;
    };
    const pick = (set) => set[randomIndex(set.length)];
    const passwordChars = [
      pick(upper),
      pick(lower),
      pick(digits),
      pick(symbols),
    ];
    while (passwordChars.length < length) {
      passwordChars.push(pick(all));
    }
    for (let i = passwordChars.length - 1; i > 0; i -= 1) {
      const j = randomIndex(i + 1);
      [passwordChars[i], passwordChars[j]] = [passwordChars[j], passwordChars[i]];
    }
    return passwordChars.join('');
  };

  const permissionGroupsConfig = useMemo(() => [
    {
      id: 'general',
      label: 'General',
      permissions: [
        { key: 'dashboard', label: 'Dashboard' }
      ]
    },
    {
      id: 'inventory',
      label: 'Inventory',
      permissions: [
        { key: 'productCatalog', label: 'Product Catalog' },
        { key: 'stockManagement', label: 'Stock Management' },
        { key: 'inventoryStatus', label: 'Inventory Status' },
        { key: 'supplyProcurement', label: 'Supply & Procurement' },
        { key: 'inventoryReports', label: 'Inventory Reports' }
      ]
    },
    {
      id: 'sales',
      label: 'Sales',
      permissions: [
        { key: 'pointOfSale', label: 'Point of Sale' },
        { key: 'applySaleDiscount', label: 'Apply Sale Discount' },
        { key: 'transactions', label: 'Transactions' },
        { key: 'returnsRefunds', label: 'Item Replacements' },
        { key: 'paymentsCash', label: 'Payments & Cash' },
        { key: 'salesReports', label: 'Sales Reports' }
      ]
    },
    {
      id: 'administration',
      label: 'Administration',
      permissions: [
        { key: 'userManagement', label: 'User Management' }
      ]
    },
    {
      id: 'settings',
      label: 'Settings',
      permissions: [
        { key: 'settingsCompanyInformation', label: 'Company Information' },
        { key: 'settingsBranding', label: 'Branding' },
        { key: REQUIRED_ACCOUNT_PERMISSION, label: 'Account & Security', required: true },
        { key: 'settingsSystemActivity', label: 'System Activity' },
        { key: 'settingsArchive', label: 'Archive' }
      ]
    }
  ], []);
  const permissionModules = useMemo(() => (
    permissionGroupsConfig.flatMap((group) => group.permissions)
  ), [permissionGroupsConfig]);

  const settingsPermissionKeys = useMemo(() => (
    permissionGroupsConfig.find((group) => group.id === 'settings')?.permissions.map((permission) => permission.key) || []
  ), [permissionGroupsConfig]);

  const ensureRequiredPermissions = useCallback((permissions = {}) => ({
    ...permissions,
    [REQUIRED_ACCOUNT_PERMISSION]: true
  }), []);

  const expandLegacyPermissions = useCallback((permissions = {}) => {
    const requiredPermissions = ensureRequiredPermissions(permissions);
    if (!permissions.settings) return requiredPermissions;
    return settingsPermissionKeys.reduce((nextPermissions, key) => {
      nextPermissions[key] = true;
      return nextPermissions;
    }, requiredPermissions);
  }, [ensureRequiredPermissions, settingsPermissionKeys]);

  const buildDefaultPermissions = useCallback(() =>
    permissionModules.reduce((acc, module) => {
      acc[module.key] = Boolean(module.required);
      return acc;
    }, {}), [permissionModules]);

  const buildPermissionsFromList = (permissionList) => {
    const base = buildDefaultPermissions();
    (permissionList || []).forEach((key) => {
      if (key === 'settings') {
        settingsPermissionKeys.forEach((settingsKey) => {
          base[settingsKey] = true;
        });
      } else if (key in base) {
        base[key] = true;
      }
    });
    return ensureRequiredPermissions(base);
  };

  const [activityNow, setActivityNow] = useState(Date.now);
  useEffect(() => {
    const updateClock = () => setActivityNow(Date.now());
    const timer = window.setInterval(updateClock, 15_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  const buildDefaultNewUser = () => ({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: '',
    customRoleName: '',
    password: generateTempPassword(),
    permissions: buildDefaultPermissions(),
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { sidebarCollapsed, toggleSidebarCollapsed } = useSidebarCollapse();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') !== 'false'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') !== 'false'
  ));
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibleUserCount, setVisibleUserCount] = useState(10);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const roleFilterRef = useRef(null);
  const statusFilterRef = useRef(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [_showAddRoleModal] = useState(false);
  const [activeUserMenu, setActiveUserMenu] = useState(null);
  const [userActionMenuPosition, setUserActionMenuPosition] = useState(null);
  // Dropdown states for custom filter-dropdown
  const [showAddRoleDD, setShowAddRoleDD] = useState(false);
  const [showEditRoleDD, setShowEditRoleDD] = useState(false);
  const [showEditStatusDD, setShowEditStatusDD] = useState(false);
  const addRoleDDRef = useRef(null);
  const editRoleDDRef = useRef(null);
  const editStatusDDRef = useRef(null);
  // Form state for Add User modal
  const [newUser, setNewUser] = useState(buildDefaultNewUser);

  // Form state for Edit User modal
  const [editUser, setEditUser] = useState({
    id: null,
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: '',
    customRoleName: '',
    status: '',
    permissions: buildDefaultPermissions()
  });

  const [savingUser, setSavingUser] = useState('');
  const userSubmissionInFlightRef = useRef(false);

  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const userMenuRefs = useRef({});
  const userActionMenuRef = useRef(null);
  const userActionTriggerRef = useRef(null);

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



  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let nextVal = value;
    if (name === 'phone') {
      nextVal = String(value).replace(/\D+/g, '').slice(0, 11);
    } else if (name === 'firstName' || name === 'lastName') {
      nextVal = String(value).replace(/[^A-Za-z]/g, '').slice(0, NAME_MAX_LENGTH);
    } else if (name === 'email') {
      nextVal = String(value).replace(/\s+/g, '').slice(0, EMAIL_MAX_LENGTH);
    } else if (name === 'customRoleName') {
      nextVal = String(value).replace(/[^A-Za-z\s]/g, '').slice(0, NAME_MAX_LENGTH);
    }
    setNewUser(prev => ({
      ...prev,
      [name]: nextVal
    }));
  };

  const handleEditInputChange = (e) => {
    const { name, value } = e.target;
    let nextVal = value;
    if (name === 'phone') {
      nextVal = String(value).replace(/\D+/g, '').slice(0, 11);
    } else if (name === 'firstName' || name === 'lastName') {
      nextVal = String(value).replace(/[^A-Za-z]/g, '').slice(0, NAME_MAX_LENGTH);
    } else if (name === 'email') {
      nextVal = String(value).replace(/\s+/g, '').slice(0, EMAIL_MAX_LENGTH);
    } else if (name === 'customRoleName') {
      nextVal = String(value).replace(/[^A-Za-z\s]/g, '').slice(0, NAME_MAX_LENGTH);
    }
    setEditUser(prev => ({
      ...prev,
      [name]: nextVal
    }));
  };

  const handlePermissionChange = (permission) => {
    if (reports[permission]) { setReportPermissionEditor({ report: permission, target: 'add' }); return; }
    if (permission === REQUIRED_ACCOUNT_PERMISSION) return;
    setNewUser(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [permission]: !prev.permissions[permission]
      }
    }));
  };

  const toggleSelectAllPermissions = () => {
    const optionalModules = permissionModules.filter((module) => !module.required);
    const allSelected = optionalModules.every((module) => newUser.permissions[module.key]);
    const next = permissionModules.reduce((acc, m) => {
      acc[m.key] = m.required ? true : !allSelected;
      return acc;
    }, {});
    setNewUser(prev => ({ ...prev, permissions: next }));
  };

  const toggleSelectAllEditPermissions = () => {
    const optionalModules = permissionModules.filter((module) => !module.required);
    const allSelected = optionalModules.every((module) => editUser.permissions[module.key]);
    const next = permissionModules.reduce((acc, m) => {
      acc[m.key] = m.required ? true : !allSelected;
      return acc;
    }, {});
    setEditUser(prev => ({ ...prev, permissions: next }));
  };

  const handleEditPermissionChange = (permission) => {
    if (reports[permission]) { setReportPermissionEditor({ report: permission, target: 'edit' }); return; }
    if (permission === REQUIRED_ACCOUNT_PERMISSION) return;
    setEditUser(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [permission]: !prev.permissions[permission]
      }
    }));
  };

  // Function to get role color based on role name
  const getRoleColor = useCallback((roleName) => {
    const roleColors = {
      'Cashier': '#16a34a',
      'Inventory Staff': '#2563eb',
      'Manager': '#7c3aed',
      'Supervisor': '#ea580c',
      'Employee': '#16a34a'
    };
    return roleColors[roleName] || '#6b7280';
  }, []);

  const getRoleLabel = useCallback((user) => {
    const role = String(user?.role || '').toLowerCase();
    const customRoleName = String(user?.customRoleName || '').trim();
    if (customRoleName) return customRoleName;
    if (role === 'admin') return 'Admin';
    if (role === 'cashier') return 'Cashier';
    if (role === 'inventory' || role === 'inventory_staff' || role === 'inventory-staff') {
      return 'Inventory Staff';
    }
    if (role === 'manager') return 'Manager';
    if (role === 'supervisor') return 'Supervisor';
    if (role === 'custom') return user?.customRoleName || 'Employee';
    const permissions = user?.permissions || {};
    const hasSalesAccess = Boolean(
      permissions.pointOfSale || permissions.transactions || permissions.paymentsCash || permissions.salesReports
    );
    const hasInventoryAccess = Boolean(
      permissions.productCatalog || permissions.stockManagement || permissions.inventoryStatus ||
      permissions.supplyProcurement || permissions.inventoryReports
    );
    const hasManagementAccess = Boolean(
      permissions.userManagement
      || permissions.settings
      || settingsPermissionKeys.some((key) => Boolean(permissions[key]))
    );
    if (hasManagementAccess && (hasSalesAccess || hasInventoryAccess)) return 'Manager';
    if (hasSalesAccess && hasInventoryAccess) return 'Supervisor';
    if (hasSalesAccess && !hasInventoryAccess) return 'Cashier';
    if (hasInventoryAccess && !hasSalesAccess) return 'Inventory Staff';
    if (hasSalesAccess || hasInventoryAccess) return 'Employee';
    return 'Employee';
  }, [settingsPermissionKeys]);
  const getRoleValue = () => 'employee';

  // Function to create initials from name
  const getInitials = useCallback((firstName, lastName) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  }, []);

  const mapApiUser = useCallback((user) => {
    const name = user.fullName || user.name || '';
    const nameParts = name.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';
    const roleLabel = getRoleLabel(user);
    return {
      id: user._id || user.id,
      name,
      email: user.email || user.ownerEmailAddress || '',
      phone: user.phone || user.phoneNumber || user.ownerContactNumber || '',
      role: roleLabel,
      customRoleName: user.customRoleName || '',
      status: user.isActive === false ? 'Inactive' : 'Active',
      lastActiveRaw: latestUserActivity(user),
      created: user.createdAt ? String(user.createdAt).slice(0, 10) : '',
      avatar: firstName && lastName ? getInitials(firstName, lastName) : 'US',
      roleColor: getRoleColor(roleLabel),
      permissions: expandLegacyPermissions(user.permissions || buildDefaultPermissions())
    };
  }, [buildDefaultPermissions, expandLegacyPermissions, getRoleLabel, getRoleColor, getInitials]);

  // CREATE - Add new user
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (userSubmissionInFlightRef.current) return;
    
    // Validate required fields
    if (!newUser.firstName || !newUser.email || !newUser.role) {
      notify.warning('Please fill in all required fields');
      return;
    }

    const trimmedFirstName = (newUser.firstName || '').trim();
    const trimmedLastName = (newUser.lastName || '').trim();
    const trimmedEmail = (newUser.email || '').trim();
    const trimmedCustomRoleName = (newUser.customRoleName || '').trim();

    if (!trimmedFirstName) {
      notify.warning('First name is required');
      return;
    }
    if (!trimmedLastName) {
      notify.warning('Last name is required');
      return;
    }
    if (trimmedFirstName.length > NAME_MAX_LENGTH || trimmedLastName.length > NAME_MAX_LENGTH) {
      notify.warning('First name and last name must be 64 characters or less');
      return;
    }
    if (!NAME_REGEX.test(trimmedFirstName) || !NAME_REGEX.test(trimmedLastName)) {
      notify.warning('First name and last name must contain letters only, with no spaces');
      return;
    }
    if (trimmedEmail.length > EMAIL_MAX_LENGTH) {
      notify.warning('Email must be 64 characters or less');
      return;
    }
    if (newUser.role === 'Other' && !trimmedCustomRoleName) {
      notify.warning('Role name is required when Other is selected');
      return;
    }
    if (newUser.role === 'Other' && !/^[A-Za-z\s]+$/.test(trimmedCustomRoleName)) {
      notify.warning('Role name must contain letters only');
      return;
    }

    const hasSelectedPermission = permissionModules.some((module) => Boolean(newUser.permissions[module.key]));
    if (!hasSelectedPermission) {
      notify.warning('Please select at least one permission module');
      return;
    }

    // Validate phone if provided: numbers only, exactly 11 digits
    const rawPhone = (newUser.phone || '').trim();
    if (rawPhone) {
      const digitsOnly = rawPhone.replace(/\s+/g, '');
      if (!/^\d{11}$/.test(digitsOnly)) {
        notify.warning('Phone number must contain only digits and be 11 digits long');
        return;
      }
      // normalize phone to digits-only before sending
      newUser.phone = digitsOnly;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      notify.warning('Please enter a valid email address');
      return;
    }

    // Check if email already exists
    const emailExists = users.some(u => u.email.toLowerCase() === trimmedEmail.toLowerCase());
    if (emailExists) {
      notify.error('A user with this email already exists');
      return;
    }
    if (newUser.phone && users.some(u => String(u.phone || '') === String(newUser.phone))) {
      notify.error('Another user already uses this phone number');
      return;
    }

    const fullName = `${trimmedFirstName} ${trimmedLastName}`.trim();
    const confirmed = await confirmAction({
      title: 'Create this user?',
      text: `Are you sure you want to create ${fullName || newUser.email}?`,
      confirmText: 'Create User',
      cancelText: 'Cancel'
    });

    if (!confirmed) {
      return;
    }

    const payload = {
      fullName,
      email: trimmedEmail,
      phone: newUser.phone,
      role: getRoleValue(newUser.role),
      customRoleName: newUser.role === 'Other' ? trimmedCustomRoleName : newUser.role,
      password: newUser.password,
      permissions: ensureRequiredPermissions(newUser.permissions)
    };

    try {
      userSubmissionInFlightRef.current = true;
      setSavingUser('create');
      const created = await userAPI.create(payload);
      const mapped = mapApiUser({
        ...created,
        customRoleName: created?.customRoleName || payload.customRoleName
      });
      // If API didn't return phone, use the form value as fallback
      if ((!mapped.phone || mapped.phone === '') && newUser.phone) mapped.phone = newUser.phone;
      setUsers((prev) => [mapped, ...prev]);
      notify.success('User account created successfully.');
      setShowAddUserModal(false);
      setNewUser(buildDefaultNewUser());
    } catch (err) {
      console.error('Failed to create user', err);
      notify.error(getErrorMessage(err, 'The user account could not be created. Your entries are still here; correct them or try again.'));
    } finally {
      userSubmissionInFlightRef.current = false;
      setSavingUser('');
    }
  };

  const isPhoneValid = (phone) => {
    if (!phone) return true; // optional
    const digitsOnly = String(phone).replace(/\D+/g, '');
    return /^\d{11}$/.test(digitsOnly);
  };

  // READ - handled by filteredUsers

  // UPDATE - Edit user
  const handleEditUser = (userId) => {
    const user = users.find(u => u.id === userId);
    if (user) {
      // Split name into first and last name
      const nameParts = user.name.split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ');

      const roleMatch = roles.find((r) => r.name === user.role);
      setEditUser({
        id: user.id,
        firstName: firstName,
        lastName: lastName,
        email: user.email,
        phone: user.phone || user.ownerContactNumber || '',
        role: roleMatch ? user.role : 'Other',
        customRoleName: roleMatch ? '' : user.role,
        status: user.status,
        permissions: user.permissions || buildPermissionsFromList(roleMatch?.permissions)
      });
      setShowEditUserModal(true);
    }
    closeUserActionMenu();
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (userSubmissionInFlightRef.current) return;
    
    // Validate required fields
    if (!editUser.firstName || !editUser.email || !editUser.role) {
      notify.warning('Please fill in all required fields');
      return;
    }

    const trimmedFirstName = (editUser.firstName || '').trim();
    const trimmedLastName = (editUser.lastName || '').trim();
    const trimmedEmail = (editUser.email || '').trim();
    const trimmedCustomRoleName = (editUser.customRoleName || '').trim();

    if (!trimmedFirstName) {
      notify.warning('First name is required');
      return;
    }
    if (!trimmedLastName) {
      notify.warning('Last name is required');
      return;
    }
    if (trimmedFirstName.length > NAME_MAX_LENGTH || trimmedLastName.length > NAME_MAX_LENGTH) {
      notify.warning('First name and last name must be 64 characters or less');
      return;
    }
    if (!NAME_REGEX.test(trimmedFirstName) || !NAME_REGEX.test(trimmedLastName)) {
      notify.warning('First name and last name must contain letters only, with no spaces');
      return;
    }
    if (trimmedEmail.length > EMAIL_MAX_LENGTH) {
      notify.warning('Email must be 64 characters or less');
      return;
    }
    if (editUser.role === 'Other' && !trimmedCustomRoleName) {
      notify.warning('Role name is required when Other is selected');
      return;
    }
    if (editUser.role === 'Other' && !/^[A-Za-z\s]+$/.test(trimmedCustomRoleName)) {
      notify.warning('Role name must contain letters only');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      notify.warning('Please enter a valid email address');
      return;
    }

    // Validate phone if provided: numbers only, exactly 11 digits
    const rawEditPhone = (editUser.phone || '').trim();
    if (rawEditPhone) {
      const digitsOnly = rawEditPhone.replace(/\s+/g, '');
      if (!/^\d{11}$/.test(digitsOnly)) {
        notify.warning('Phone number must contain only digits and be 11 digits long');
        return;
      }
      // normalize phone to digits-only before sending
      editUser.phone = digitsOnly;
    }

    // Check if email already exists (excluding current user)
    const emailExists = users.some(u => 
      u.email.toLowerCase() === trimmedEmail.toLowerCase() && u.id !== editUser.id
    );
    if (emailExists) {
      notify.error('A user with this email already exists');
      return;
    }
    if (editUser.phone && users.some(u => String(u.phone || '') === String(editUser.phone) && u.id !== editUser.id)) {
      notify.error('Another user already uses this phone number');
      return;
    }

    const payload = {
      fullName: `${trimmedFirstName} ${trimmedLastName}`.trim(),
      email: trimmedEmail,
      phone: editUser.phone,
      role: getRoleValue(editUser.role),
      customRoleName: editUser.role === 'Other' ? trimmedCustomRoleName : editUser.role,
      permissions: ensureRequiredPermissions(editUser.permissions),
      isActive: editUser.status === 'Active'
    };

    try {
      userSubmissionInFlightRef.current = true;
      setSavingUser('update');
      const updated = await userAPI.update(editUser.id, payload);
      const mapped = mapApiUser({
        ...updated,
        customRoleName: updated?.customRoleName || ''
      });
      // If API didn't return phone, use the edit form value as fallback
      if ((!mapped.phone || mapped.phone === '') && editUser.phone) mapped.phone = editUser.phone;
      setUsers((prev) => prev.map((u) => (u.id === mapped.id ? mapped : u)));
      notify.success(`User "${mapped.name}" has been updated successfully!`);
      setShowEditUserModal(false);
      setEditUser({
        id: null,
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        role: '',
        customRoleName: '',
        status: '',
        permissions: buildDefaultPermissions()
      });
    } catch (err) {
      console.error('Failed to update user', err);
      notify.error(getErrorMessage(err, 'The user could not be updated. Your entries are still here; refresh the user and try again.'));
    } finally {
      userSubmissionInFlightRef.current = false;
      setSavingUser('');
    }
  };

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

  const closeUserActionMenu = () => {
    setActiveUserMenu(null);
    setUserActionMenuPosition(null);
    userActionTriggerRef.current = null;
  };

  const toggleUserMenu = (userId, trigger) => {
    if (activeUserMenu === userId) {
      closeUserActionMenu();
      return;
    }

    if (trigger) {
      userActionTriggerRef.current = trigger;
      setUserActionMenuPosition(getFloatingActionMenuPosition(trigger));
    }
    setActiveUserMenu(userId);
  };

  // Function to handle Deactivate/Activate User
  const handleDeactivateUser = async (userId) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;
    const action = user.status === 'Active' ? 'deactivate' : 'activate';
    const confirmed = await confirmAction({
      title: `${action === 'deactivate' ? 'Deactivate' : 'Activate'} user?`,
      text: `Are you sure you want to ${action} ${user.name}?`,
      confirmText: action === 'deactivate' ? 'Deactivate' : 'Activate',
      cancelText: 'Cancel'
    });
    
    if (confirmed) {
      try {
        const updated = await userAPI.updateStatus(userId, user.status !== 'Active');
        const mapped = mapApiUser(updated);
        setUsers((prev) => prev.map((u) => (u.id === mapped.id ? mapped : u)));
        notify.success(`User ${action}d successfully!`);
      } catch (err) {
        console.error('Failed to update status', err);
        notify.error(err.response?.data?.message || 'Failed to update user status');
      }
    }
    closeUserActionMenu();
  };

  const renderUserActionMenu = (user) => {
    if (!userActionMenuPosition || typeof document === 'undefined') return null;

    return createPortal(
      <div
        ref={userActionMenuRef}
        className="um-user-menu um-user-menu-portal"
        style={{
          top: `${userActionMenuPosition.top}px`,
          left: `${userActionMenuPosition.left}px`
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="um-user-menu-header">
          <span className="um-user-menu-label">Quick Actions</span>
        </div>
        <button
          className="um-user-menu-item"
          onClick={() => handleEditUser(user.id)}
        >
          <span className="um-user-menu-icon edit"><Edit size={16} /></span>
          <span className="um-user-menu-text">
            <strong>Edit User</strong>
            <small>Update details and permissions</small>
          </span>
        </button>
        <button
          className="um-user-menu-item"
          onClick={() => handleDeactivateUser(user.id)}
        >
          <span className={`um-user-menu-icon ${user.status === 'Active' ? 'danger' : 'success'}`}><Power size={16} /></span>
          <span className="um-user-menu-text">
            <strong>{user.status === 'Active' ? 'Deactivate' : 'Activate'}</strong>
            <small>{user.status === 'Active' ? 'Disable account access' : 'Restore account access'}</small>
          </span>
        </button>
        <div className="um-user-menu-divider"></div>
        <button
          className="um-user-menu-item danger"
          onClick={() => handleArchiveUser(user.id)}
        >
          <span className="um-user-menu-icon danger"><Archive size={16} /></span>
          <span className="um-user-menu-text">
            <strong>Archive User</strong>
            <small>Move this account to archive</small>
          </span>
        </button>
      </div>,
      document.body
    );
  };

  const handleArchiveUser = async (userId) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;
    const confirmArchive = await confirmAction({
      title: 'Archive user?',
      text: `${user.name} (${user.email}) will move to Settings > Archive. You can restore the account later.`,
      confirmText: 'Archive',
      cancelText: 'Cancel'
    });
    
    if (confirmArchive) {
      try {
        await userAPI.archive(userId);
        setUsers((prev) => prev.filter((u) => u.id !== userId));
        notify.success(`User "${user.name}" has been archived.`);
      } catch (err) {
        console.error('Failed to archive user', err);
        notify.error(err.response?.data?.message || 'Failed to archive user');
      }
    }
    setActiveUserMenu(null);
  };

  const usersRead = useCachedQuery('users-view', {}, async () => (await userAPI.getAll()).map(mapApiUser), { fallback: [] });
  const users = usersRead.data;
  const setUsers = usersRead.setData;
  const usersLoading = usersRead.loading;
  const usersLoadError = usersRead.error;
  const loadUsers = usersRead.reload;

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
      // Close user menus when clicking outside
      const menuEl = userActionMenuRef.current;
      const triggerEl = userActionTriggerRef.current || userMenuRefs.current[activeUserMenu];
      const clickedOutsideUserMenus = (
        (!triggerEl || !triggerEl.contains(event.target))
        && (!menuEl || !menuEl.contains(event.target))
      );
      if (clickedOutsideUserMenus) {
        closeUserActionMenu();
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setSidebarOpen(false);
        setShowAddUserModal(false);
        setShowEditUserModal(false);
        closeUserActionMenu();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [activeUserMenu]);

  useLayoutEffect(() => {
    if (!activeUserMenu || !userActionTriggerRef.current || !userActionMenuRef.current) return;

    setUserActionMenuPosition(getFloatingActionMenuPosition(
      userActionTriggerRef.current,
      userActionMenuRef.current
    ));
  }, [activeUserMenu]);

  useEffect(() => {
    if (!activeUserMenu) return undefined;

    let frameId = null;
    const repositionUserActionMenu = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        if (!userActionTriggerRef.current) {
          closeUserActionMenu();
          return;
        }

        setUserActionMenuPosition(getFloatingActionMenuPosition(
          userActionTriggerRef.current,
          userActionMenuRef.current
        ));
      });
    };

    window.addEventListener('scroll', repositionUserActionMenu, true);
    window.addEventListener('resize', repositionUserActionMenu);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', repositionUserActionMenu, true);
      window.removeEventListener('resize', repositionUserActionMenu);
    };
  }, [activeUserMenu]);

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
        { id: 'inventory-reports', label: 'Inventory Reports', icon: FileText, route: '/inventory/inventory-reports' }
      ]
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
        { id: 'sales-reports', label: 'Sales Reports', icon: BarChart, route: '/sales/sales-reports' }
      ]
    },
    { id: 'user-management', icon: Users, label: 'User Management', route: '/user-management' },
    { id: 'settings', icon: Settings, label: 'Settings', route: '/settings' }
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

  const [roles, _setRoles] = useState([
    {
      id: 1,
      name: 'Cashier',
      description: 'Access to POS and sales',
      color: '#16a34a',
      icon: Users,
      // Reports show revenue and stock value, so they are not part of this preset; the owner adds them by choice.
      permissions: ['pointOfSale', 'applySaleDiscount', 'transactions', 'returnsRefunds', 'paymentsCash']
    },
    {
      id: 2,
      name: 'Inventory Staff',
      description: 'Access to inventory modules',
      color: '#2563eb',
      icon: Boxes,
      permissions: ['productCatalog', 'stockManagement', 'inventoryStatus', 'supplyProcurement']
    },
    {
      id: 3,
      name: 'Supervisor',
      description: 'Oversee inventory and sales operations',
      color: '#ea580c',
      icon: ShieldCheck,
      permissions: [
        'dashboard',
        'productCatalog',
        'stockManagement',
        'inventoryStatus',
        'supplyProcurement',
        'inventoryReports',
        'pointOfSale',
        'applySaleDiscount',
        'transactions',
        'returnsRefunds',
        'paymentsCash',
        'salesReports'
      ]
    },
    {
      id: 4,
      name: 'Manager',
      description: 'Manage operations, reports, and staff access',
      color: '#7c3aed',
      icon: Shield,
      permissions: [
        'dashboard',
        'productCatalog',
        'stockManagement',
        'inventoryStatus',
        'supplyProcurement',
        'inventoryReports',
        'pointOfSale',
        'applySaleDiscount',
        'transactions',
        'returnsRefunds',
        'paymentsCash',
        'salesReports',
        'userManagement',
        'settingsCompanyInformation',
        'settingsBranding',
        'settingsAccountsSecurity',
        'settingsSystemActivity',
        'settingsArchive'
      ]
    }
  ]);

  useEffect(() => {
    const userId = new URLSearchParams(location.search).get('user');
    if (!userId || !users.length) return;
    const requestedUser = users.find((user) => user.id === userId);
    if (!requestedUser) return;
    setSearchInput(requestedUser.name || requestedUser.email || '');
    handleEditUser(requestedUser.id);
    // Open a deep-linked user once the user list and role definitions are available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, users]);

  const activeUsers = users.filter(u => u.status === 'Active').length;
  const totalRoles = roles.length;
  const permissionGroups = permissionGroupsConfig.length;
  const predefinedRoleNames = roles.map((r) => r.name);
  const roleFilterOptions = ['All Roles', ...predefinedRoleNames, 'Other'];

  // Auto-refresh relative times every 60 seconds
  const [, setTimeTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTimeTick(t => t + 1), 60000);
    return () => clearInterval(interval);
  }, []);

  // Close modal dropdowns on click outside
  useEffect(() => {
    const handleModalDDClick = (e) => {
      if (addRoleDDRef.current && !addRoleDDRef.current.contains(e.target)) setShowAddRoleDD(false);
      if (editRoleDDRef.current && !editRoleDDRef.current.contains(e.target)) setShowEditRoleDD(false);
      if (editStatusDDRef.current && !editStatusDDRef.current.contains(e.target)) setShowEditStatusDD(false);
      if (roleFilterRef.current && !roleFilterRef.current.contains(e.target)) setShowRoleDropdown(false);
      if (statusFilterRef.current && !statusFilterRef.current.contains(e.target)) setShowStatusDropdown(false);
    };
    document.addEventListener('mousedown', handleModalDDClick);
    return () => document.removeEventListener('mousedown', handleModalDDClick);
  }, []);

  // debounce search input -> updates searchQuery after delay
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(normalizeSearchQuery(searchInput));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filteredUsers = users.filter(user => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (user.phone || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'all'
      || user.role === roleFilter
      || (
        roleFilter === 'Other'
        && !predefinedRoleNames.includes(user.role)
        && String(user.role || '').toLowerCase() !== 'admin'
      );
    const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });
  const visibleUsers = filteredUsers.slice(0, visibleUserCount);

  useEffect(() => {
    setVisibleUserCount(10);
  }, [searchQuery, roleFilter, statusFilter]);
  const selectedNewUserPermissionsCount = permissionModules.filter((module) => Boolean(newUser.permissions[module.key])).length;
  // Staff who manage users can only give access they have themselves (the server enforces the same rule);
  // access the account already has stays visible and can still be removed.
  const cannotGrant = (key, permissions) => !isAdminUser && userPermissions[key] !== true && !permissions[key];
  const renderPermissionGroups = (permissions, onChange) => (
    <div className="um-permission-groups">
      {!isAdminUser && <p className="um-permission-limit-note">You can only give access that you have yourself. Options you cannot give are greyed out.</p>}
      {permissionGroupsConfig.map((group) => {
        const selectedCount = group.permissions.filter((permission) => Boolean(permissions[permission.key])).length;

        return (
          <section key={group.id} className="um-permission-group-card">
            <div className="um-permission-group-header">
              <strong>{group.label}</strong>
              <span>{selectedCount} / {group.permissions.length}</span>
            </div>
            <div className="um-permissions-grid">
              {group.permissions.map((module) => reports[module.key] ? (
                <button type="button" key={module.key} className="um-permission-chip" onClick={() => onChange(module.key)} aria-haspopup="dialog" disabled={cannotGrant(module.key, permissions)} title={cannotGrant(module.key, permissions) ? 'You do not have this access, so you cannot give it.' : undefined}>
                  {permissions[module.key] ? <Check size={15} /> : <BarChart size={15} />}
                  <span>{module.label}</span><small>{Object.values(reportSections(permissions, module.key)).filter(Boolean).length} selected</small>
                </button>
              ) : (
                <label
                  key={module.key}
                  className={`um-permission-chip ${module.required ? 'um-permission-chip-required' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="um-checkbox"
                    checked={Boolean(permissions[module.key])}
                    onChange={() => onChange(module.key)}
                    disabled={module.required || cannotGrant(module.key, permissions)}
                    title={cannotGrant(module.key, permissions) ? 'You do not have this access, so you cannot give it.' : undefined}
                  />
                  {Boolean(permissions[module.key]) && <Check size={12} className="um-permission-chip-check" />}
                  <span>{module.label}</span>
                  {module.required && <small>Always included</small>}
                </label>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );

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
              <h1 className="header-title">User Management</h1>
              <p className="header-subtitle">Manage staff accounts, roles, and permissions</p>
            </div>
          </div>
          <div className="header-right">
            <button
              type="button"
              className="um-add-btn um-header-add-btn owner-header-primary"
              onClick={() => {
                setNewUser(buildDefaultNewUser());
                setShowAddUserModal(true);
              }}
            >
              <span className="owner-header-primary__icon" aria-hidden="true"><UserPlus size={18} /></span>
              <span className="owner-header-primary__label">Add User</span>
            </button>

            <NotificationBell />
            
            <AccountProfile
              containerRef={dropdownRef}
              user={storedUser}
              open={dropdownOpen}
              onToggle={toggleDropdown}
            />
          </div>
        </ScrollRevealHeader>

        <div className="content">
          <div className="um-stats-grid">
            <div className="um-stat-card">
              <div className="um-stat-icon gray">
                <User size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-label">Total Users</div>
                <div className="um-stat-value">{users.length}</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon green">
                <Power size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-label">Active Users</div>
                <div className="um-stat-value">{activeUsers}</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon blue">
                <Shield size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-label">Roles Defined</div>
                <div className="um-stat-value">{totalRoles}</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon yellow">
                <ShieldCheck size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-label">Permission Groups</div>
                <div className="um-stat-value">{permissionGroups}</div>
              </div>
            </div>
          </div>

          <div className="um-section">
            <div className="um-section-header">
              <div className="um-section-title-group">
                <h2 className="um-section-title">Staff Accounts</h2>
                <span className="um-section-count">{users.length}</span>
              </div>
              <div className="um-staff-controls">
                <div className="search-wrapper um-search-wrapper">
                  <Search className="search-icon um-search-icon" size={18} />
                  <input
                    type="text"
                    placeholder="Search users..."
                    className="search-input um-search-input"
                    value={searchInput}
                    onChange={(e) => setSearchInput(sanitizeSearchInput(e.target.value))}
                    maxLength={SEARCH_MAX_LENGTH}
                  />
                  {searchInput && (
                    <button
                      className="clear-btn"
                      onClick={() => { setSearchInput(''); setSearchQuery(''); }}
                      aria-label="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                <div className="filter-dropdowns" ref={roleFilterRef}>
                  <div className="filter-dropdown-container">
                    <button
                      className={`filter-dropdown-btn ${(roleFilter !== 'all' || showRoleDropdown) ? 'active' : ''}`}
                      onClick={() => {
                        setShowRoleDropdown(!showRoleDropdown);
                        setShowStatusDropdown(false);
                      }}
                    >
                      <span>{roleFilter === 'all' ? 'All Roles' : roleFilter}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showRoleDropdown && (
                      <div className="filter-dropdown-menu">
                        {roleFilterOptions.map((rName, idx) => (
                          <button
                            key={idx}
                            className={`filter-dropdown-item ${
                              (rName === 'All Roles' && roleFilter === 'all') || rName === roleFilter ? 'active' : ''
                            }`}
                            onClick={() => {
                              setRoleFilter(rName === 'All Roles' ? 'all' : rName);
                              setShowRoleDropdown(false);
                            }}
                          >
                            {((rName === 'All Roles' && roleFilter === 'all') || rName === roleFilter) ? (
                              <span className="checkmark">✓</span>
                            ) : null}
                            <span>{rName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="filter-dropdown-container" ref={statusFilterRef}>
                    <button
                      className={`filter-dropdown-btn ${(statusFilter !== 'all' || showStatusDropdown) ? 'active' : ''}`}
                      onClick={() => {
                        setShowStatusDropdown(!showStatusDropdown);
                        setShowRoleDropdown(false);
                      }}
                    >
                      <span>{statusFilter === 'all' ? 'All Status' : statusFilter}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showStatusDropdown && (
                      <div className="filter-dropdown-menu">
                        {['All Status', 'Active', 'Inactive'].map((sName, idx) => (
                          <button
                            key={idx}
                            className={`filter-dropdown-item ${
                              (sName === 'All Status' && statusFilter === 'all') || sName === statusFilter ? 'active' : ''
                            }`}
                            onClick={() => {
                              setStatusFilter(sName === 'All Status' ? 'all' : sName);
                              setShowStatusDropdown(false);
                            }}
                          >
                            {((sName === 'All Status' && statusFilter === 'all') || sName === statusFilter) ? (
                              <span className="checkmark">✓</span>
                            ) : null}
                            <span>{sName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="um-table-container">
              {usersRead.refreshing && <InlineLoader label="Refreshing user activity…" />}
              {usersLoadError && users.length > 0 && (
                <SystemState state="error" compact title="User list may be out of date" message={usersLoadError} actionLabel="Retry" onAction={loadUsers} />
              )}
              <table className="um-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Phone</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th title="Latest recorded login or authenticated server request. Updates approximately every minute; not an online indicator.">Last Active</th>
                    <th>Created</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {usersLoading ? (
                    <TableStateRow colSpan={7} state="processing" title="Loading user accounts" message="Checking current roles, permissions, and account status…" />
                  ) : usersLoadError && users.length === 0 ? (
                    <TableStateRow colSpan={7} state="error" title="User accounts could not be loaded" message={usersLoadError} actionLabel="Retry" onAction={loadUsers} />
                  ) : visibleUsers.length ? visibleUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="um-user-cell">
                          <div className="um-avatar">{user.avatar}</div>
                          <div className="um-user-info">
                            <div className="um-user-name">{user.name}</div>
                            <div className="um-user-email">
                              <Mail size={12} />
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="um-user-phone">{user.phone || '-'}</td>
                      <td>
                        <span 
                          className="um-role-badge"
                          style={{ 
                            backgroundColor: `${user.roleColor}15`,
                            color: user.roleColor 
                          }}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td>
                        <span className={`um-status-badge ${user.status.toLowerCase()}`}>
                          {user.status}
                        </span>
                      </td>
                      <td className="um-text-muted" title={user.lastActiveRaw ? new Date(user.lastActiveRaw).toLocaleString() : 'No recorded login or activity'}>
                        {relativeUserActivity(user.lastActiveRaw, activityNow)}
                      </td>
                      <td className="um-text-muted">{user.created}</td>
                      <td>
                        <div
                          style={{ position: 'relative' }}
                          ref={el => userMenuRefs.current[user.id] = el}
                        >
                          <button 
                            className="um-more-btn"
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleUserMenu(user.id, event.currentTarget);
                            }}
                          >
                            <MoreHorizontal size={18} />
                          </button>
                          {activeUserMenu === user.id && renderUserActionMenu(user)}
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <TableStateRow
                      colSpan={7}
                      state="empty"
                      icon={Users}
                      title={users.length ? 'No users match these filters' : 'No staff accounts yet'}
                      message={users.length ? 'Clear the search and filters to see every user.' : 'Create a staff account and assign only the permissions that person needs.'}
                      actionLabel={users.length ? 'Clear filters' : 'Add User'}
                      onAction={users.length ? () => { setSearchInput(''); setSearchQuery(''); setRoleFilter('all'); setStatusFilter('all'); } : () => { setNewUser(buildDefaultNewUser()); setShowAddUserModal(true); }}
                      actionIcon={users.length ? X : UserPlus}
                    />
                  )}
                </tbody>
              </table>
            </div>

            {filteredUsers.length > 0 && (
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing {visibleUsers.length} of {filteredUsers.length} users
                </span>
                {visibleUsers.length < filteredUsers.length && (
                  <div className="st-pagination-controls">
                    <button type="button" className="st-page-btn" onClick={() => setVisibleUserCount((count) => count + 10)}>
                      See More
                    </button>
                    <button type="button" className="st-page-btn" onClick={() => setVisibleUserCount(filteredUsers.length)}>
                      Show All
                    </button>
                  </div>
                )}
              </div>
            )}

          </div>

          <div className="um-section">
            <div className="um-section-header">
              <div className="um-section-title-group">
                <Shield size={20} />
                <h2 className="um-section-title">Roles & Permissions</h2>
              </div>
            </div>

            <div className="um-roles-grid">
              {roles.map((role) => {
                const RoleIcon = role.icon;
                return (
                  <div key={role.id} className="um-role-card">
                    <div className="um-role-header">
                      <div 
                        className="um-role-icon"
                        style={{ backgroundColor: `${role.color}15`, color: role.color }}
                      >
                        <RoleIcon size={20} />
                      </div>
                      <h3 
                        className="um-role-name"
                        style={{ color: role.color }}
                      >
                        {role.name}
                      </h3>
                    </div>
                    <p className="um-role-description">{role.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Add User Modal */}
      {reportPermissionEditor && <ReportPermissionsModal
        report={reportPermissionEditor.report}
        permissions={(reportPermissionEditor.target === 'add' ? newUser : editUser).permissions}
        onClose={() => setReportPermissionEditor(null)}
        onApply={(sections) => {
          const setter = reportPermissionEditor.target === 'add' ? setNewUser : setEditUser;
          setter(current => ({ ...current, permissions: withReportSections(current.permissions, reportPermissionEditor.report, sections) }));
          setReportPermissionEditor(null);
        }}
      />}
      {showAddUserModal && (
        <div className="user-mgmt-modal-overlay">
          <div className="user-mgmt-modal user-mgmt-modal-wide add-user-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-add-user-header">
              <div className="um-add-user-header-left">
                <div className="um-add-user-icon">
                  <UserPlus size={22} />
                </div>
                <div>
                  <h2 className="um-modal-title">Add New Staff Account</h2>
                  <p className="um-modal-subtitle">Create a new user account with assigned roles and permissions</p>
                </div>
              </div>
              <button 
                className="um-modal-close"
                onClick={() => setShowAddUserModal(false)}
                disabled={savingUser === 'create'}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="user-mgmt-form">
              <div className="um-modal-body">
              <div className="um-add-user-section">
                <div className="um-add-user-section-label">
                  <User size={14} />
                  <span>Basic Information</span>
                </div>
                <div className="um-form-row">
                  <div className="um-form-group">
                    <label className="um-form-label">
                      First Name <span className="um-required">*</span>
                    </label>
                    <input
                      type="text"
                      name="firstName"
                      className="um-form-input"
                      placeholder="Enter first name"
                      value={newUser.firstName}
                      onChange={handleInputChange}
                      maxLength={NAME_MAX_LENGTH}
                      required
                    />
                  </div>

                  <div className="um-form-group">
                    <label className="um-form-label">
                      Last Name <span className="um-required">*</span>
                    </label>
                    <input
                      type="text"
                      name="lastName"
                      className="um-form-input"
                      placeholder="Enter last name"
                      value={newUser.lastName}
                      onChange={handleInputChange}
                      maxLength={NAME_MAX_LENGTH}
                      required
                    />
                  </div>
                </div>

                <div className="um-form-group">
                  <label className="um-form-label">
                    Email <span className="um-required">*</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    className="um-form-input"
                    placeholder="email@finstock.ph"
                    value={newUser.email}
                    onChange={handleInputChange}
                    maxLength={EMAIL_MAX_LENGTH}
                    required
                  />
                </div>

                <div className="um-form-group">
                  <label className="um-form-label">Phone Number</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={11}
                      name="phone"
                      className={`um-form-input ${newUser.phone && !isPhoneValid(newUser.phone) ? 'invalid' : ''}`}
                      placeholder="e.g. 09171234567"
                      value={newUser.phone}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>
              </div>

              <div className="um-add-user-section">
                <div className="um-add-user-section-label">
                  <Shield size={14} />
                  <span>Access Role</span>
                </div>
                <div className="um-form-group">
                  <label className="um-form-label">
                    Role <span className="um-required">*</span>
                  </label>
                  <div className="filter-dropdown-container" ref={addRoleDDRef}>
                    <button
                      type="button"
                      className={`filter-dropdown-btn ${newUser.role || showAddRoleDD ? 'active' : ''}`}
                      onClick={() => setShowAddRoleDD(!showAddRoleDD)}
                    >
                      <span>{newUser.role || 'Select role'}</span>
                      <ChevronDown size={16} className="chevron-icon" />
                    </button>
                    {showAddRoleDD && (
                      <div className="filter-dropdown-menu">
                        {[...roles.filter(r => isAdminUser || !['Manager', 'Supervisor'].includes(r.name)), { id: 'other', name: 'Other', permissions: [] }].map(role => (
                          <button
                            type="button"
                            key={role.id}
                            className={`filter-dropdown-item ${newUser.role === role.name ? 'active' : ''}`}
                            onClick={() => {
                            const roleMatch = roles.find((r) => r.name === role.name);
                            const permissions = roleMatch
                              ? buildPermissionsFromList(roleMatch.permissions)
                              : newUser.permissions;
                            setNewUser((prev) => ({
                              ...prev,
                              role: role.name,
                              customRoleName: role.name === 'Other' ? prev.customRoleName : '',
                              permissions
                            }));
                            setShowAddRoleDD(false);
                          }}
                        >
                            <span>{role.name}</span>
                            {newUser.role === role.name && <span className="checkmark">✓</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {newUser.role === 'Other' && (
                  <div className="um-form-group">
                    <label className="um-form-label">
                      Role Name <span className="um-required">*</span>
                    </label>
                    <input
                      type="text"
                      name="customRoleName"
                      className="um-form-input"
                      placeholder="Enter role name"
                      value={newUser.customRoleName}
                      onChange={handleInputChange}
                      maxLength={NAME_MAX_LENGTH}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="um-add-user-section">
                <div className="um-add-user-section-label">
                  <ShieldCheck size={14} />
                  <span>Permissions</span>
                </div>
                <div className="um-form-group um-permissions-group">
                  <label className="um-form-label">Permissions</label>
                  <div className="um-permissions-toolbar">
                    <label className="um-permissions-select-all">
                      <input
                        type="checkbox"
                        className="um-checkbox um-select-all-checkbox"
                        checked={permissionModules.every(m => Boolean(newUser.permissions[m.key]))}
                        onChange={toggleSelectAllPermissions}
                      />
                      <span className="um-permissions-check-box">
                        {permissionModules.every(m => Boolean(newUser.permissions[m.key])) && <Check size={14} />}
                      </span>
                      <span>Select All</span>
                    </label>
                    <span className="um-permissions-count">
                      {selectedNewUserPermissionsCount} / {permissionModules.length} selected
                    </span>
                  </div>
                  {renderPermissionGroups(newUser.permissions, handlePermissionChange)}
                </div>
              </div>
              </div>
              <div className="um-modal-footer">
                <button 
                  type="button"
                  className="um-btn-secondary"
                  onClick={() => setShowAddUserModal(false)}
                  disabled={savingUser === 'create'}
                >
                  Cancel
                </button>
                <button type="submit" className="um-btn-primary" disabled={savingUser === 'create'} aria-busy={savingUser === 'create'}>
                  {savingUser === 'create' ? <InlineLoader label="Creating account…" /> : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditUserModal && (
        <div className="user-mgmt-modal-overlay">
          <div className="user-mgmt-modal user-mgmt-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Edit User</h2>
                <p className="um-modal-subtitle">Update user information and permissions</p>
              </div>
              <button 
                className="um-modal-close"
                onClick={() => setShowEditUserModal(false)}
                disabled={savingUser === 'update'}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="um-modal-body">
              <div className="um-form-row">
                <div className="um-form-group">
                  <label className="um-form-label">
                    First Name <span className="um-required">*</span>
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    className="um-form-input"
                    placeholder="Enter first name"
                    value={editUser.firstName}
                    onChange={handleEditInputChange}
                    maxLength={NAME_MAX_LENGTH}
                    required
                  />
                </div>

                <div className="um-form-group">
                  <label className="um-form-label">
                    Last Name <span className="um-required">*</span>
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    className="um-form-input"
                    placeholder="Enter last name"
                    value={editUser.lastName}
                    onChange={handleEditInputChange}
                    maxLength={NAME_MAX_LENGTH}
                    required
                  />
                </div>
              </div>

              <div className="um-form-group">
                <label className="um-form-label">
                  Email <span className="um-required">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  className="um-form-input"
                  placeholder="email@finstock.ph"
                  value={editUser.email}
                  onChange={handleEditInputChange}
                  maxLength={EMAIL_MAX_LENGTH}
                  required
                />
              </div>

              <div className="um-form-group">
                <label className="um-form-label">Phone Number</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={11}
                    name="phone"
                    className={`um-form-input ${editUser.phone && !isPhoneValid(editUser.phone) ? 'invalid' : ''}`}
                    placeholder="e.g. 09171234567"
                    value={editUser.phone}
                    onChange={handleEditInputChange}
                  />
                  <div className="um-form-help">Only digits allowed. 11 digits.</div>
                </div>
              </div>

              <div className="um-form-group">
                <label className="um-form-label">
                  Role <span className="um-required">*</span>
                </label>
                <div className="filter-dropdown-container" ref={editRoleDDRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${editUser.role || showEditRoleDD ? 'active' : ''}`}
                    onClick={() => { setShowEditRoleDD(!showEditRoleDD); setShowEditStatusDD(false); }}
                  >
                    <span>{editUser.role || 'Select role'}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showEditRoleDD && (
                    <div className="filter-dropdown-menu">
                      {[...roles.filter(r => r.name !== 'Admin' && (isAdminUser || !['Manager', 'Supervisor'].includes(r.name) || editUser.role === r.name)), { id: 'other', name: 'Other', permissions: [] }].map(role => (
                        <button
                          type="button"
                          key={role.id}
                          className={`filter-dropdown-item ${editUser.role === role.name ? 'active' : ''}`}
                          onClick={() => {
                            const roleMatch = roles.find((r) => r.name === role.name);
                            const permissions = roleMatch
                              ? buildPermissionsFromList(roleMatch.permissions)
                              : buildDefaultPermissions();
                            setEditUser((prev) => ({
                              ...prev,
                              role: role.name,
                              customRoleName: role.name === 'Other' ? prev.customRoleName : '',
                              permissions
                            }));
                            setShowEditRoleDD(false);
                          }}
                        >
                          <span>{role.name}</span>
                          {editUser.role === role.name && <span className="checkmark">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {editUser.role === 'Other' && (
                <div className="um-form-group">
                  <label className="um-form-label">
                    Role Name <span className="um-required">*</span>
                  </label>
                  <input
                    type="text"
                    name="customRoleName"
                    className="um-form-input"
                    placeholder="Enter role name"
                    value={editUser.customRoleName}
                    onChange={handleEditInputChange}
                    maxLength={NAME_MAX_LENGTH}
                    required
                  />
                </div>
              )}
              <div className="um-form-group">
                <label className="um-form-label">
                  Status <span className="um-required">*</span>
                </label>
                <div className="filter-dropdown-container" ref={editStatusDDRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${showEditStatusDD ? 'active' : ''}`}
                    onClick={() => { setShowEditStatusDD(!showEditStatusDD); setShowEditRoleDD(false); }}
                  >
                    <span>{editUser.status || 'Active'}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showEditStatusDD && (
                    <div className="filter-dropdown-menu">
                      {['Active', 'Inactive'].map(s => (
                        <button
                          type="button"
                          key={s}
                          className={`filter-dropdown-item ${editUser.status === s ? 'active' : ''}`}
                          onClick={() => {
                            setEditUser((prev) => ({ ...prev, status: s }));
                            setShowEditStatusDD(false);
                          }}
                        >
                          <span>{s}</span>
                          {editUser.status === s && <span className="checkmark">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="um-form-group um-permissions-group">
                <label className="um-form-label">Permissions</label>
                <label className="um-permissions-select-all um-checkbox-label" style={{ marginBottom: '8px' }}>
                  <input
                    type="checkbox"
                    className="um-checkbox"
                    checked={permissionModules.every(m => Boolean(editUser.permissions[m.key]))}
                    onChange={toggleSelectAllEditPermissions}
                  />
                  <span>Select All</span>
                </label>
                {renderPermissionGroups(editUser.permissions, handleEditPermissionChange)}
              </div>

              <div className="um-modal-footer">
                <button 
                  type="button"
                  className="um-btn-secondary"
                  onClick={() => setShowEditUserModal(false)}
                  disabled={savingUser === 'update'}
                >
                  Cancel
                </button>
                <button type="submit" className="um-btn-primary" disabled={savingUser === 'update'} aria-busy={savingUser === 'update'}>
                  {savingUser === 'update' ? <InlineLoader label="Updating user…" /> : 'Update User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
