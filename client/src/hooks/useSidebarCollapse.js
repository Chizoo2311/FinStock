import { useCallback, useState } from 'react';

const SIDEBAR_COLLAPSED_KEY = 'finstock.sidebarCollapsed';

const getInitialSidebarState = () => {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
};

export function useSidebarCollapse() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getInitialSidebarState);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((currentState) => {
      const nextState = !currentState;

      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(nextState));
      } catch {
        // The layout still works when browser storage is unavailable.
      }

      return nextState;
    });
  }, []);

  return { sidebarCollapsed, toggleSidebarCollapsed };
}
