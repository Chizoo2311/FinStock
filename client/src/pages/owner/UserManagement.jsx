import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  ShieldCheck,
  Search,
  UserPlus,
  Mail,
  Shield,
  MoreHorizontal,
  Phone,
  Plus,
  Power,
  Edit,
  Trash2,
  Check,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { authAPI, userAPI } from '../../services/api';
import { notify, confirmAction } from '../../services/notify';
import { useOwnerNotifications } from '../../hooks/useOwnerNotifications';
import { useCompanyLogo } from '../../hooks/useCompanyLogo';
import './CSS/CSS.css';
import './CSS/UserManagement.css';
import './CSS/ProductCatalog.css';
import './CSS/StockManagement.css';
import { SEARCH_MAX_LENGTH, normalizeSearchQuery, sanitizeSearchInput } from '../../utils/searchValidation';

const UserManagement = () => {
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
    const pick = (set) => set[Math.floor(Math.random() * set.length)];
    const passwordChars = [
      pick(upper),
      pick(lower),
      pick(digits),
      pick(symbols),
    ];
    while (passwordChars.length < length) {
      passwordChars.push(pick(all));
    }
    return passwordChars.sort(() => Math.random() - 0.5).join('');
  };

  const permissionModules = useMemo(() => [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'productCatalog', label: 'Product Catalog' },
    { key: 'stockManagement', label: 'Stock Management' },
    { key: 'inventoryStatus', label: 'Inventory Status' },
    { key: 'supplyProcurement', label: 'Supply & Procurement' },
    { key: 'inventoryReports', label: 'Inventory Reports' },
    { key: 'pointOfSale', label: 'Point of Sale' },
    { key: 'transactions', label: 'Transactions' },
    { key: 'returnsRefunds', label: 'Item Replacements' },
    { key: 'paymentsCash', label: 'Payments & Cash' },
    { key: 'salesReports', label: 'Sales Reports' },
    { key: 'userManagement', label: 'User Management' },
    { key: 'settings', label: 'Settings' },
  ], []);

  const buildDefaultPermissions = useCallback(() =>
    permissionModules.reduce((acc, module) => {
      acc[module.key] = false;
      return acc;
    }, {}), [permissionModules]);

  const buildPermissionsFromList = (permissionList) => {
    const base = buildDefaultPermissions();
    (permissionList || []).forEach((key) => {
      if (key in base) {
        base[key] = true;
      }
    });
    return base;
  };

  // Helper: convert a date to relative time string (e.g., "5 min ago", "2 hours ago")
  const getRelativeTime = (dateValue) => {
    if (!dateValue) return 'Never';
    const date = new Date(dateValue);
    if (isNaN(date.getTime())) return 'Never';
    const now = new Date();
    const diffMs = now - date;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 2) return '1 min ago';
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffHr < 2) return '1 hour ago';
    if (diffHr < 24) return `${diffHr} hours ago`;
    if (diffDay < 2) return '1 day ago';
    if (diffDay < 30) return `${diffDay} days ago`;
    return date.toLocaleDateString();
  };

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
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(() => (
    sessionStorage.getItem('sidebar.inventoryOpen') === 'true'
  ));
  const [salesOpen, setSalesOpen] = useState(() => (
    sessionStorage.getItem('sidebar.salesOpen') === 'true'
  ));
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const roleFilterRef = useRef(null);
  const statusFilterRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [_showAddRoleModal] = useState(false);
  const [activeUserMenu, setActiveUserMenu] = useState(null);  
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

  const [users, setUsers] = useState([]);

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
  const userMenuRefs = useRef({});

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
        window.location.href = '/';
      }
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let nextVal = value;
    if (name === 'phone') {
      nextVal = String(value).replace(/\D+/g, '');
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
      nextVal = String(value).replace(/\D+/g, '');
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
    setNewUser(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [permission]: !prev.permissions[permission]
      }
    }));
  };

  const toggleSelectAllPermissions = () => {
    const allSelected = permissionModules.every(m => newUser.permissions[m.key]);
    const next = permissionModules.reduce((acc, m) => {
      acc[m.key] = !allSelected;
      return acc;
    }, {});
    setNewUser(prev => ({ ...prev, permissions: next }));
  };

  const toggleSelectAllEditPermissions = () => {
    const allSelected = permissionModules.every(m => editUser.permissions[m.key]);
    const next = permissionModules.reduce((acc, m) => {
      acc[m.key] = !allSelected;
      return acc;
    }, {});
    setEditUser(prev => ({ ...prev, permissions: next }));
  };

  const handleEditPermissionChange = (permission) => {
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
      'Custom': '#7c3aed',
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
    if (role === 'custom') return user?.customRoleName || 'Custom';
    const permissions = user?.permissions || {};
    const hasSalesAccess = Boolean(
      permissions.pointOfSale || permissions.transactions || permissions.paymentsCash || permissions.salesReports
    );
    const hasInventoryAccess = Boolean(
      permissions.productCatalog || permissions.stockManagement || permissions.inventoryStatus ||
      permissions.supplyProcurement || permissions.inventoryReports
    );
    const hasManagementAccess = Boolean(
      permissions.userManagement || permissions.settings
    );
    if (hasManagementAccess && (hasSalesAccess || hasInventoryAccess)) return 'Manager';
    if (hasSalesAccess && hasInventoryAccess) return 'Supervisor';
    if (hasSalesAccess && !hasInventoryAccess) return 'Cashier';
    if (hasInventoryAccess && !hasSalesAccess) return 'Inventory Staff';
    if (hasSalesAccess || hasInventoryAccess) return 'Custom';
    return 'Custom';
  }, []);
  const getRoleValue = (label) => {
    const normalized = String(label || '').toLowerCase();
    return normalized === 'admin' ? 'admin' : 'employee';
  };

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
      lastActive: getRelativeTime(user.lastActive || user.lastLogin),
      lastActiveRaw: user.lastActive || user.lastLogin || null,
      created: user.createdAt ? String(user.createdAt).slice(0, 10) : '',
      avatar: firstName && lastName ? getInitials(firstName, lastName) : 'US',
      roleColor: getRoleColor(roleLabel),
      permissions: user.permissions || buildDefaultPermissions()
    };
  }, [buildDefaultPermissions, getRoleLabel, getRoleColor, getInitials]);

  // CREATE - Add new user
  const handleCreateUser = async (e) => {
    e.preventDefault();
    
    // Validate required fields
    if (!newUser.firstName || !newUser.email || !newUser.role) {
      notify.warning('Please fill in all required fields');
      return;
    }

    const trimmedFirstName = (newUser.firstName || '').trim();
    const trimmedLastName = (newUser.lastName || '').trim();
    const trimmedEmail = (newUser.email || '').trim();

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

    const trimmedCustomRoleName = (newUser.customRoleName || '').trim();
    if (newUser.role === 'Custom' && !trimmedCustomRoleName) {
      notify.warning('Please enter a custom role name');
      return;
    }
    if (newUser.role === 'Custom' && (!NAME_REGEX.test(trimmedCustomRoleName) || trimmedCustomRoleName.length > NAME_MAX_LENGTH)) {
      notify.warning('Custom role name must contain letters and spaces only and be 64 characters or less');
      return;
    }

    const hasSelectedPermission = permissionModules.some((module) => Boolean(newUser.permissions[module.key]));
    if (!hasSelectedPermission) {
      notify.warning('Please select at least one permission module');
      return;
    }

    // Validate phone if provided: numbers only, at least 11 digits
    const rawPhone = (newUser.phone || '').trim();
    if (rawPhone) {
      const digitsOnly = rawPhone.replace(/\s+/g, '');
      if (!/^\d{11,}$/.test(digitsOnly)) {
        notify.warning('Phone number must contain only digits and be at least 11 digits long');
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
      customRoleName: newUser.role === 'Custom' ? trimmedCustomRoleName : '',
      password: newUser.password,
      permissions: newUser.permissions
    };

    try {
      const created = await userAPI.create(payload);
      const mapped = mapApiUser({
        ...created,
        customRoleName: created?.customRoleName || (newUser.role === 'Custom' ? trimmedCustomRoleName : '')
      });
      // If API didn't return phone, use the form value as fallback
      if ((!mapped.phone || mapped.phone === '') && newUser.phone) mapped.phone = newUser.phone;
      setUsers((prev) => [mapped, ...prev]);
      notify.success('User account created successfully. Login credentials have been sent to the user\'s email.');
      setShowAddUserModal(false);
      setNewUser(buildDefaultNewUser());
    } catch (err) {
      console.error('Failed to create user', err);
      notify.error(err.response?.data?.message || 'Failed to create user');
    }
  };

  const isPhoneValid = (phone) => {
    if (!phone) return true; // optional
    const digitsOnly = String(phone).replace(/\D+/g, '');
    return /^\d{11,}$/.test(digitsOnly);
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
        role: roleMatch ? user.role : 'Custom',
        customRoleName: roleMatch ? '' : (user.customRoleName || user.role || ''),
        status: user.status,
        permissions: user.permissions || buildPermissionsFromList(roleMatch?.permissions)
      });
      setShowEditUserModal(true);
    }
    setActiveUserMenu(null);
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    
    // Validate required fields
    if (!editUser.firstName || !editUser.email || !editUser.role) {
      notify.warning('Please fill in all required fields');
      return;
    }

    const trimmedFirstName = (editUser.firstName || '').trim();
    const trimmedLastName = (editUser.lastName || '').trim();
    const trimmedEmail = (editUser.email || '').trim();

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

    const trimmedEditCustomRoleName = (editUser.customRoleName || '').trim();
    if (editUser.role === 'Custom' && !trimmedEditCustomRoleName) {
      notify.warning('Please enter a custom role name');
      return;
    }
    if (editUser.role === 'Custom' && (!NAME_REGEX.test(trimmedEditCustomRoleName) || trimmedEditCustomRoleName.length > NAME_MAX_LENGTH)) {
      notify.warning('Custom role name must contain letters and spaces only and be 64 characters or less');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      notify.warning('Please enter a valid email address');
      return;
    }

    // Validate phone if provided: numbers only, at least 11 digits
    const rawEditPhone = (editUser.phone || '').trim();
    if (rawEditPhone) {
      const digitsOnly = rawEditPhone.replace(/\s+/g, '');
      if (!/^\d{11,}$/.test(digitsOnly)) {
        notify.warning('Phone number must contain only digits and be at least 11 digits long');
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

    const payload = {
      fullName: `${trimmedFirstName} ${trimmedLastName}`.trim(),
      email: trimmedEmail,
      phone: editUser.phone,
      role: getRoleValue(editUser.role),
      customRoleName: editUser.role === 'Custom' ? trimmedEditCustomRoleName : '',
      permissions: editUser.permissions,
      isActive: editUser.status === 'Active'
    };

    try {
      const updated = await userAPI.update(editUser.id, payload);
      const mapped = mapApiUser({
        ...updated,
        customRoleName: updated?.customRoleName || (editUser.role === 'Custom' ? trimmedEditCustomRoleName : '')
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
      notify.error(err.response?.data?.message || 'Failed to update user');
    }
  };

  const toggleUserMenu = (userId) => {
    setActiveUserMenu(activeUserMenu === userId ? null : userId);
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
    setActiveUserMenu(null);
  };

  // DELETE - Delete user
  const handleDeleteUser = async (userId) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;
    const confirmDelete = await confirmAction({
      title: 'Delete user?',
      text: `Delete ${user.name} (${user.email})? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel'
    });
    
    if (confirmDelete) {
      const doubleConfirm = await confirmAction({
        title: 'Final confirmation',
        text: `Permanently delete "${user.name}"?`,
        confirmText: 'Yes, delete',
        cancelText: 'Cancel'
      });
      
      if (doubleConfirm) {
        try {
          await userAPI.delete(userId);
          setUsers((prev) => prev.filter((u) => u.id !== userId));
          notify.success(`User "${user.name}" has been permanently deleted.`);
        } catch (err) {
          console.error('Failed to delete user', err);
          notify.error(err.response?.data?.message || 'Failed to delete user');
        }
      }
    }
    setActiveUserMenu(null);
  };

  useEffect(() => {
    let mounted = true;
    const loadUsers = async () => {
      try {
        const data = await userAPI.getAll();
        if (!mounted) return;
        setUsers((data || []).map(mapApiUser));
      } catch (err) {
        console.error('Failed to load users', err);
      }
    };
    loadUsers();
    return () => {
      mounted = false;
    };
  }, [mapApiUser]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setNotificationOpen(false);
      }
      // Close user menus when clicking outside
      const clickedOutsideUserMenus = Object.keys(userMenuRefs.current).every(
        key => !userMenuRefs.current[key]?.contains(event.target)
      );
      if (clickedOutsideUserMenus) {
        setActiveUserMenu(null);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setNotificationOpen(false);
        setSidebarOpen(false);
        setShowAddUserModal(false);
        setShowEditUserModal(false);
        setActiveUserMenu(null);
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

  const [roles, _setRoles] = useState([
    {
      id: 1,
      name: 'Cashier',
      description: 'Access to POS and sales',
      color: '#16a34a',
      icon: Users,
      permissions: ['pointOfSale', 'transactions', 'returnsRefunds', 'paymentsCash', 'salesReports']
    },
    {
      id: 2,
      name: 'Inventory Staff',
      description: 'Access to inventory modules',
      color: '#2563eb',
      icon: Boxes,
      permissions: ['productCatalog', 'stockManagement', 'inventoryStatus', 'supplyProcurement', 'inventoryReports']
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
        'transactions',
        'returnsRefunds',
        'paymentsCash',
        'salesReports',
        'userManagement',
        'settings'
      ]
    },
    {
      id: 5,
      name: 'Custom',
      description: 'Custom permissions',
      color: '#7c3aed',
      icon: ShieldCheck,
      permissions: []
    }
  ]);

  const activeUsers = users.filter(u => u.status === 'Active').length;
  const totalRoles = roles.length;
  const permissionGroups = permissionModules.length;
  const roleFilterOptions = ['All Roles', ...roles.map((r) => r.name)];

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
      || (roleFilter === 'Custom' && Boolean(String(user.customRoleName || '').trim()));
    const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, users.length]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedUsers = filteredUsers.slice(startIndex, endIndex);
  const selectedNewUserPermissionsCount = permissionModules.filter((module) => Boolean(newUser.permissions[module.key])).length;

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

      <main className="main-content">
        <header className="header">
          <div className="header-left">
            <button className="menu-toggle" onClick={toggleSidebar}>
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <div>
              <h1 className="header-title">User Management</h1>
              <p className="header-subtitle">Manage staff accounts, roles, and permissions</p>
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
          <div className="um-stats-grid">
            <div className="um-stat-card">
              <div className="um-stat-icon gray">
                <User size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-value">{users.length}</div>
                <div className="um-stat-label">Total Users</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon green">
                <Power size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-value">{activeUsers}</div>
                <div className="um-stat-label">Active Users</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon blue">
                <Shield size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-value">{totalRoles}</div>
                <div className="um-stat-label">Roles Defined</div>
              </div>
            </div>

            <div className="um-stat-card">
              <div className="um-stat-icon yellow">
                <ShieldCheck size={20} />
              </div>
              <div className="um-stat-content">
                <div className="um-stat-value">{permissionGroups}</div>
                <div className="um-stat-label">Permission Groups</div>
              </div>
            </div>
          </div>

          <div className="um-section">
            <div className="um-section-header">
              <div className="um-section-title-group">
                <h2 className="um-section-title">Staff Accounts</h2>
                <span className="um-section-count">{users.length}</span>
              </div>
              <div className="um-staff-controls" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                <div className="search-wrapper">
                  <Search className="search-icon" size={18} />
                  <input
                    type="text"
                    placeholder="Search users..."
                    className="search-input"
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
                <div className="filter-dropdowns" style={{ display: 'flex', gap: '0.5rem' }} ref={roleFilterRef}>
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
                <button
                  className="um-add-btn"
                  onClick={() => {
                    setNewUser(buildDefaultNewUser());
                    setShowAddUserModal(true);
                  }}
                >
                  <Plus size={18} />
                  <span>Add User</span>
                </button>
              </div>
            </div>

            <div className="um-table-container">
              <table className="um-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Phone</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Last Active</th>
                    <th>Created</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.map((user) => (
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
                      <td className="um-text-muted">{user.lastActive}</td>
                      <td className="um-text-muted">{user.created}</td>
                      <td>
                        <div
                          style={{ position: 'relative' }}
                          ref={el => userMenuRefs.current[user.id] = el}
                        >
                          <button 
                            className="um-more-btn"
                            onClick={() => toggleUserMenu(user.id)}
                          >
                            <MoreHorizontal size={18} />
                          </button>
                          {activeUserMenu === user.id && (
                            <div className="um-user-menu">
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
                                onClick={() => handleDeleteUser(user.id)}
                              >
                                <span className="um-user-menu-icon danger"><Trash2 size={16} /></span>
                                <span className="um-user-menu-text">
                                  <strong>Delete User</strong>
                                  <small>Permanently remove this account</small>
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredUsers.length > 0 && (
              <div className="st-pagination">
                <span className="st-pagination-info">
                  Showing <strong>{startIndex + 1}-{Math.min(endIndex, filteredUsers.length)}</strong> of <strong>{filteredUsers.length}</strong>
                </span>
                <div className="st-pagination-controls">
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronDown size={16} className="st-chevron-left" />
                    Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
                    Math.max(0, currentPage - 3),
                    Math.min(totalPages, currentPage + 2)
                  ).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`st-page-num ${p === currentPage ? 'active' : ''}`}
                      onClick={() => setCurrentPage(p)}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="st-page-btn"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                    <ChevronDown size={16} className="st-chevron-right" />
                  </button>
                </div>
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
      {showAddUserModal && (
        <div className="user-mgmt-modal-overlay">
          <div className="user-mgmt-modal user-mgmt-modal-wide" onClick={(e) => e.stopPropagation()}>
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
                      maxLength={15}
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
                        {roles.map(role => (
                          <button
                            type="button"
                            key={role.id}
                            className={`filter-dropdown-item ${newUser.role === role.name ? 'active' : ''}`}
                            onClick={() => {
                            const roleMatch = roles.find((r) => r.name === role.name);
                            const permissions = roleMatch
                              ? buildPermissionsFromList(roleMatch.permissions)
                              : buildDefaultPermissions();
                            setNewUser((prev) => ({
                              ...prev,
                              role: role.name,
                              customRoleName: role.name === 'Custom' ? prev.customRoleName : '',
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
                {newUser.role === 'Custom' && (
                  <div className="um-form-group">
                    <label className="um-form-label">
                      Custom Role Name <span className="um-required">*</span>
                    </label>
                    <input
                      type="text"
                      name="customRoleName"
                      className={`um-form-input ${newUser.customRoleName && !NAME_REGEX.test((newUser.customRoleName || '').trim()) ? 'invalid' : ''}`}
                      placeholder="Enter custom role name"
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
                  <div className="um-permissions-grid">
                    {permissionModules.map((module) => (
                      <label key={module.key} className="um-permission-chip">
                        <input
                          type="checkbox"
                          className="um-checkbox"
                          checked={Boolean(newUser.permissions[module.key])}
                          onChange={() => handlePermissionChange(module.key)}
                        />
                        {Boolean(newUser.permissions[module.key]) && <Check size={12} className="um-permission-chip-check" />}
                        <span>{module.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              </div>
              <div className="um-modal-footer">
                <button 
                  type="button"
                  className="um-btn-secondary"
                  onClick={() => setShowAddUserModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="um-btn-primary">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditUserModal && (
        <div className="user-mgmt-modal-overlay">
          <div className="user-mgmt-modal" onClick={(e) => e.stopPropagation()}>
            <div className="um-modal-header">
              <div>
                <h2 className="um-modal-title">Edit User</h2>
                <p className="um-modal-subtitle">Update user information and permissions</p>
              </div>
              <button 
                className="um-modal-close"
                onClick={() => setShowEditUserModal(false)}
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
                    maxLength={15}
                    name="phone"
                    className={`um-form-input ${editUser.phone && !isPhoneValid(editUser.phone) ? 'invalid' : ''}`}
                    placeholder="e.g. 09171234567"
                    value={editUser.phone}
                    onChange={handleEditInputChange}
                  />
                  <div className="um-form-help">Only digits allowed. Minimum 11 digits.</div>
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
                      {roles.filter(r => r.name !== 'Admin').map(role => (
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
                              customRoleName: role.name === 'Custom' ? prev.customRoleName : '',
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
              {editUser.role === 'Custom' && (
                <div className="um-form-group">
                  <label className="um-form-label">
                    Custom Role Name <span className="um-required">*</span>
                  </label>
                  <input
                    type="text"
                    name="customRoleName"
                    className={`um-form-input ${editUser.customRoleName && !NAME_REGEX.test((editUser.customRoleName || '').trim()) ? 'invalid' : ''}`}
                    placeholder="Enter custom role name"
                    value={editUser.customRoleName}
                    onChange={handleEditInputChange}
                    maxLength={NAME_MAX_LENGTH}
                    required
                  />
                  <div className={`um-form-help ${editUser.customRoleName && !NAME_REGEX.test((editUser.customRoleName || '').trim()) ? 'invalid' : ''}`}>
                    Letters and spaces only. Maximum 64 characters.
                  </div>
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
                <div className="um-permissions-grid">
                  {permissionModules.map((module) => (
                    <label key={module.key} className="um-checkbox-label">
                      <input
                        type="checkbox"
                        className="um-checkbox"
                        checked={Boolean(editUser.permissions[module.key])}
                        onChange={() => handleEditPermissionChange(module.key)}
                      />
                      <span>{module.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="um-modal-footer">
                <button 
                  type="button"
                  className="um-btn-secondary"
                  onClick={() => setShowEditUserModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="um-btn-primary">
                  Update User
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
