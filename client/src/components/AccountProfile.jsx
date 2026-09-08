import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Crown, LogOut, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { authAPI } from '../services/api';
import { confirmAction } from '../services/notify';
import './AccountProfile.css';

const readStoredUser = () => {
  const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
  if (!raw || raw === 'undefined') return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const startCase = (value) => String(value || '')
  .replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, (character) => character.toUpperCase());

const inferStaffRole = (permissions = {}) => {
  const hasSalesAccess = Boolean(
    permissions.pointOfSale
    || permissions.transactions
    || permissions.returnsRefunds
    || permissions.paymentsCash
    || permissions.salesReports
  );
  const hasInventoryAccess = Boolean(
    permissions.productCatalog
    || permissions.stockManagement
    || permissions.inventoryStatus
    || permissions.supplyProcurement
    || permissions.inventoryReports
  );
  const hasManagementAccess = Boolean(
    permissions.userManagement
    || permissions.settings
    || permissions.settingsCompanyInformation
    || permissions.settingsBranding
    || permissions.settingsSystemActivity
    || permissions.settingsArchive
  );

  if (hasManagementAccess) return 'Manager';
  if (hasSalesAccess && hasInventoryAccess) return 'Supervisor';
  if (hasSalesAccess) return 'Cashier';
  if (hasInventoryAccess) return 'Inventory Staff';
  return 'Employee';
};

const getIdentity = (user = {}) => {
  const fullName = String(user.fullName || user.name || user.email || 'User').trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const displayName = nameParts.length > 1
    ? `${nameParts[0]} ${nameParts[nameParts.length - 1]}`
    : nameParts[0] || 'User';
  const initials = nameParts.length > 1
    ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
    : (nameParts[0]?.[0] || 'U').toUpperCase();
  const normalizedRole = String(user.role || '').toLowerCase();
  const isOwner = user.accountType === 'owner' || normalizedRole === 'owner';
  const savedRole = String(user.customRoleName || '').trim()
    || (isOwner || normalizedRole === 'admin' ? 'Administrator' : '')
    || (normalizedRole === 'employee' || normalizedRole === 'staff'
      ? inferStaffRole(user.permissions)
      : user.role)
    || 'User';

  return {
    displayName,
    fullName,
    initials,
    accountTypeLabel: isOwner ? 'Owner' : 'Staff Account',
    roleLabel: startCase(savedRole)
  };
};

export default function AccountProfile({
  containerRef,
  onSignOut,
  onToggle,
  open: controlledOpen,
  user
}) {
  const navigate = useNavigate();
  const internalRef = useRef(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const [account, setAccount] = useState(() => user || readStoredUser());
  const controlled = typeof controlledOpen === 'boolean' && typeof onToggle === 'function';
  const open = controlled ? controlledOpen : internalOpen;
  const rootRef = containerRef || internalRef;
  const identity = getIdentity(account);

  useEffect(() => {
    setAccount(user || readStoredUser());
  }, [user]);

  useEffect(() => {
    let active = true;
    authAPI.getProfile()
      .then((response) => {
        const profile = response?.user;
        if (!active || !profile) return;
        setAccount((current) => ({ ...current, ...profile }));

        const localUser = localStorage.getItem('user');
        const sessionUser = sessionStorage.getItem('user');
        const merged = { ...readStoredUser(), ...profile };
        if (localUser) localStorage.setItem('user', JSON.stringify(merged));
        else if (sessionUser) sessionStorage.setItem('user', JSON.stringify(merged));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [user?.id, user?._id]);

  useEffect(() => {
    if (controlled) return undefined;
    const closeOnOutsideClick = (event) => {
      if (internalRef.current && !internalRef.current.contains(event.target)) setInternalOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setInternalOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [controlled]);

  const toggle = () => {
    if (controlled) onToggle();
    else setInternalOpen((current) => !current);
  };

  const openMyAccount = () => {
    if (controlled) onToggle();
    else setInternalOpen(false);
    navigate('/owner/settings?tab=account');
  };

  const signOut = async () => {
    if (onSignOut) {
      await onSignOut();
      return;
    }

    const confirmed = await confirmAction({
      title: 'Logout?',
      text: 'Are you sure you want to logout?',
      confirmText: 'Logout',
      cancelText: 'Stay'
    });
    if (!confirmed) return;

    try {
      await authAPI.logout();
    } catch {
      // Local credentials must still be cleared if the session already expired.
    } finally {
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = '/';
    }
  };

  return (
    <div className="account-profile" ref={rootRef}>
      <button
        className="account-profile-trigger"
        type="button"
        aria-label={`${identity.displayName}, ${identity.roleLabel}, account menu`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${identity.fullName} — ${identity.roleLabel}`}
        onClick={toggle}
      >
        <span className="account-profile-avatar">{identity.initials}</span>
        <strong className="account-profile-name">{identity.displayName}</strong>
        <ChevronDown className="account-profile-chevron" size={17} aria-hidden="true" />
      </button>

      {open && (
        <div className="account-profile-menu" role="menu">
          <div className="account-profile-summary">
            <span className="account-profile-avatar account-profile-avatar-large">{identity.initials}</span>
            <span className="account-profile-summary-copy">
              <strong>{identity.fullName}</strong>
              <small>{identity.accountTypeLabel}</small>
              <span className="account-profile-role-badge">
                <Crown size={12} aria-hidden="true" />
                {identity.roleLabel}
              </span>
            </span>
          </div>

          <button className="account-profile-account-link" type="button" role="menuitem" onClick={openMyAccount}>
            <span className="account-profile-action-icon">
              <UserRound size={21} aria-hidden="true" />
            </span>
            <span className="account-profile-action-copy">
              <strong>My Account</strong>
              <small>View your profile and account details</small>
            </span>
            <ChevronRight className="account-profile-action-chevron" size={19} aria-hidden="true" />
          </button>

          <div className="account-profile-divider" />
          <button className="account-profile-signout" type="button" role="menuitem" onClick={signOut}>
            <LogOut size={20} aria-hidden="true" />
            <span className="account-profile-action-copy">
              <strong>Sign Out</strong>
              <small>End your session</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
