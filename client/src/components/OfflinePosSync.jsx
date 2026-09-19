import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { canUseOfflinePos, offlineScope, preparePos, readPos, syncPos } from '../services/offlinePos';

const readUser = () => {
  try { return JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || 'null'); }
  catch { return null; }
};

// POS has its own interactive sync status. Keep the same durable queue moving
// on other authenticated pages, and prepare each permitted account on login.
export default function OfflinePosSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/owner/') || pathname.includes('/point-of-sale')) return undefined;
    let stopped = false;
    let busy = false;
    const synchronize = async (force = false) => {
      if (stopped || busy || !navigator.onLine || !navigator.locks) return;
      const user = readUser();
      if (!canUseOfflinePos(user)) return;
      const scope = offlineScope(user);
      if (!scope) return;
      busy = true;
      try {
        const { report } = await syncPos(scope, { force });
        if (stopped || report.auth || !report.serverReachable || offlineScope(readUser()) !== scope) return;
        const state = await readPos(scope);
        // Refresh before expiry without downloading the catalog on every poll.
        if (!state.catalog || state.catalog.validUntil - Date.now() < 60 * 60 * 1000) {
          await preparePos(scope);
        }
      } catch {
        // Never discard a paid sale after a network/storage failure. The POS
        // exposes per-sale errors and retry actions; subsequent ticks retry.
      } finally { busy = false; }
    };
    const online = () => synchronize(true);
    const visible = () => { if (document.visibilityState === 'visible') synchronize(); };
    window.addEventListener('online', online);
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    const timer = window.setInterval(() => synchronize(), 30000);
    synchronize(true);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('online', online);
      window.removeEventListener('focus', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [pathname]);
  return null;
}
