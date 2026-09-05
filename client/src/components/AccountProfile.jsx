import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut } from 'lucide-react';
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

const getIdentity = (user = {}) => {
  const fullName = String(user.fullName || user.name || user.email || 'User').trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const displayName = nameParts.length > 1
    ? `${nameParts[0]} ${nameParts[nameParts.length - 1]}`
    : nameParts[0] || 'User';
  const initials = nameParts.length > 1
    ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
    : (nameParts[0]?.[0] || 'U').toUpperCase();
  const savedRole = user.customRoleName
    || (user.accountType === 'owner' ? 'Owner' : user.role)
    || 'User';

  return { displayName, fullName, initials, roleLabel: startCase(savedRole) };
};

export default function AccountProfile({
  containerRef,
  onSignOut,
  onToggle,
  open: controlledOpen,
  user
}) {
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
            <span className="account-profile-avatar small">{identity.initials}</span>
            <span>
              <strong>{identity.fullName}</strong>
              <small>{identity.roleLabel}</small>
            </span>
          </div>
          <div className="account-profile-divider" />
          <button className="account-profile-signout" type="button" role="menuitem" onClick={signOut}>
            <LogOut size={17} aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
}
