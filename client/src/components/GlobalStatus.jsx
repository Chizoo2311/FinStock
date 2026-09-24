import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useIsFetching } from '@tanstack/react-query';
import { InlineLoader } from './SystemState';
import { getCacheScope } from '../services/queryCache';

const GlobalStatus = () => {
  const { pathname } = useLocation();
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [restored, setRestored] = useState(false);
  const refreshing = useIsFetching({ predicate: (query) => query.queryKey[0] === 'business'
    && query.queryKey[1] === getCacheScope() && query.queryKey[2] !== 'notifications'
    && query.isActive() && query.state.data !== undefined });

  useEffect(() => {
    let restoredTimer;
    const handleOffline = () => {
      window.clearTimeout(restoredTimer);
      setRestored(false);
      setOnline(false);
    };
    const handleOnline = () => {
      setOnline(true);
      setRestored(true);
      restoredTimer = window.setTimeout(() => setRestored(false), 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.clearTimeout(restoredTimer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (pathname.replace(/\/+$/, '') === '/owner/sales/point-of-sale') return null;
  if (online && !restored) return refreshing ? (
    <aside className="global-status global-status--refreshing"><InlineLoader label="Refreshing data" /></aside>
  ) : null;

  const checkConnection = () => {
    const connected = navigator.onLine;
    setOnline(connected);
    if (connected) {
      setRestored(true);
      window.setTimeout(() => setRestored(false), 3000);
    }
  };

  return (
    <aside className={`global-status ${online ? 'global-status--online' : 'global-status--offline'}`} role="status" aria-live="assertive">
      {online ? <Wifi size={18} /> : <CloudOff size={18} />}
      <span>{online ? 'Connection restored. You can retry your last action.' : 'You’re offline. Check your connection, then retry.'}</span>
      {!online && <button type="button" onClick={checkConnection}><RefreshCw size={15} /> Check connection</button>}
    </aside>
  );
};

export default GlobalStatus;
