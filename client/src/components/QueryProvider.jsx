import { Fragment, useEffect, useSyncExternalStore } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient, handleCacheStorage, getCacheScope } from '../services/queryCache';

const subscribeToAccount = (listener) => {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
};

export default function QueryProvider({ children }) {
  const scope = useSyncExternalStore(subscribeToAccount, getCacheScope, () => null);
  useEffect(() => {
    window.addEventListener('storage', handleCacheStorage);
    return () => window.removeEventListener('storage', handleCacheStorage);
  }, []);
  return <QueryClientProvider client={queryClient}><Fragment key={scope}>{children}</Fragment></QueryClientProvider>;
}
