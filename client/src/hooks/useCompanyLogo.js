import { useEffect, useState } from 'react';
import { settingsAPI } from '../services/api';
import fallbackLogo from '../assets/david.svg';
import { useCachedQuery } from './useCachedQuery';

const COMPANY_LOGO_EVENT = 'company-logo-updated';

export const emitCompanyLogoUpdated = (logoUrl) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(COMPANY_LOGO_EVENT, {
    detail: { logoUrl: logoUrl || '' }
  }));
};

export const useCompanyLogo = () => {
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}') || {};
  } catch { /* An unavailable session uses the default logo. */ }
  const role = String(user.role || '').toLowerCase();
  const permissions = user.permissions || {};
  const canReadSettings = role === 'admin' || role === 'owner'
    || Boolean(permissions.settings || permissions.settingsCompanyInformation || permissions.settingsBranding);
  const settingsRead = useCachedQuery('settings', {}, () => settingsAPI.get(), { enabled: canReadSettings });
  const [previewLogo, setPreviewLogo] = useState(null);

  useEffect(() => {
    const handleLogoUpdated = (event) => {
      const nextLogo = event?.detail?.logoUrl || fallbackLogo;
      setPreviewLogo(nextLogo);
    };

    window.addEventListener(COMPANY_LOGO_EVENT, handleLogoUpdated);

    return () => {
      window.removeEventListener(COMPANY_LOGO_EVENT, handleLogoUpdated);
    };
  }, []);

  return previewLogo ?? (settingsRead.data?.branding?.logoUrl || fallbackLogo);
};

export default useCompanyLogo;
