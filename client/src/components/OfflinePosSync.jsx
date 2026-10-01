import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { canUseOfflinePos, offlineScope, pendingSales, preparePos, readPos, syncPos } from '../services/offlinePos';

const readUser = () => {
  try { return JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || 'null'); }
  catch { return null; }
};

// POS has its own interactive sync status. Keep the same durable queue moving
// on other authenticated pages, and prepare each permitted account on login.
export default function OfflinePosSync() {
  const { pathname } = useLocation();
  const enabled = pathname.startsWith('/owner/') && !pathname.includes('/point-of-sale');
  useEffect(() => {
    if (!enabled) return undefined;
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
        const initial = await readPos(scope);
        const needsCatalog = !initial.catalog || initial.catalog.validUntil - Date.now() < 60 * 60 * 1000;
        // No server probe is needed when there is nothing to upload or renew.
        if (!pendingSales(initial).length && !needsCatalog) return;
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
  }, [enabled]);
  return null;
}
