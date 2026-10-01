import { QueryClient } from '@tanstack/react-query';

// Memory only: a reload or a new sign-in must obtain a fresh server response.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 30 * 60_000,
      retry: false, // Axios already retries transient GET failures.
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      refetchInterval: 60_000,
    },
  },
});

export const CACHE_SYNC_KEY = 'finstock:data-changed';

export const getCacheScope = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || 'null');
    if (!user) return null;
    return JSON.stringify([user._id || user.id, user.email, user.role, user.permissions, user.ownerId, user.effectiveUserId]);
  } catch {
    return null;
  }
};

export const businessQueryOptions = (resource, params, queryFn, options = {}) => ({
  queryKey: ['business', getCacheScope(), resource, params || {}],
  queryFn: async ({ signal }) => {
    const result = await queryFn();
    // Consuming the signal lets Query cancel/ignore reads from old sessions,
    // unmounted screens and pre-mutation requests, even with legacy API methods.
    signal.throwIfAborted();
    return result;
  },
  enabled: getCacheScope() !== null,
  ...options,
});

export const readableQueryData = (query) => (
  [401, 403].includes(query.error?.response?.status) ? undefined : query.data
);

export const clearBusinessCache = () => queryClient.clear();

export const invalidateBusinessCache = (url = '') => {
  // Reading a notification does not change inventory, sales, cash or reports.
  const notificationsOnly = url.startsWith('/notifications');
  const filters = {
    predicate: (query) => query.queryKey[0] === 'business'
      && (!notificationsOnly || query.queryKey[2] === 'notifications'),
  };
  // Cancel old reads before refreshing so a pre-mutation response cannot win.
  void queryClient.cancelQueries(filters);
  void queryClient.invalidateQueries(filters);
};

export const publishBusinessChange = (url) => {
  invalidateBusinessCache(url);
  try {
    localStorage.setItem(CACHE_SYNC_KEY, JSON.stringify({ url, nonce: `${Date.now()}-${Math.random()}` }));
  } catch {
    // In-memory invalidation still works with browser storage disabled.
  }
};

export const handleCacheStorage = (event) => {
  if (event.key === 'user' || event.key === null) clearBusinessCache();
  if (event.key === CACHE_SYNC_KEY && event.newValue) {
    try { invalidateBusinessCache(JSON.parse(event.newValue).url); } catch { invalidateBusinessCache(); }
  }
};
