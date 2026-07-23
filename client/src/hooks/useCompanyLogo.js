import { useEffect, useState } from 'react';
import { settingsAPI } from '../services/api';
import fallbackLogo from '../assets/david.svg';

const COMPANY_LOGO_EVENT = 'company-logo-updated';

export const emitCompanyLogoUpdated = (logoUrl) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(COMPANY_LOGO_EVENT, {
    detail: { logoUrl: logoUrl || '' }
  }));
};

export const useCompanyLogo = () => {
  const [companyLogo, setCompanyLogo] = useState(fallbackLogo);

  useEffect(() => {
    let mounted = true;

    const loadCompanyLogo = async () => {
      try {
        const settings = await settingsAPI.get();
        if (!mounted) return;
        setCompanyLogo(settings?.branding?.logoUrl || fallbackLogo);
      } catch {
        if (!mounted) return;
        setCompanyLogo(fallbackLogo);
      }
    };

    const handleLogoUpdated = (event) => {
      const nextLogo = event?.detail?.logoUrl || fallbackLogo;
      setCompanyLogo(nextLogo);
    };

    loadCompanyLogo();
    window.addEventListener(COMPANY_LOGO_EVENT, handleLogoUpdated);

    return () => {
      mounted = false;
      window.removeEventListener(COMPANY_LOGO_EVENT, handleLogoUpdated);
    };
  }, []);

  return companyLogo;
};

export default useCompanyLogo;
