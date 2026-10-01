import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

// Keep navigation state and unrelated deep-link parameters when changing tabs.
export function useUrlTab(defaultTab, allowedTabs, parameter = 'tab') {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requested = params.get(parameter);
  const activeTab = allowedTabs.includes(requested) ? requested : defaultTab;
  const allowedKey = JSON.stringify(allowedTabs);
  const setActiveTab = useCallback((value) => {
    if (!JSON.parse(allowedKey).includes(value)) return;
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set(parameter, value);
      return next;
    }, { replace: true, state: location.state });
  }, [allowedKey, location.state, parameter, setParams]);
  return [activeTab, setActiveTab];
}
