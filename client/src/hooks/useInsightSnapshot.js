import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCacheScope, queryClient } from '../services/queryCache';

export const INSIGHT_TTL = 30 * 60_000;
const keyFor = (type, scope) => ['insight-snapshot', scope, type, 'all-history-v7'];

// Memory-only snapshots share the application's login/logout cache lifecycle.
export function useInsightSnapshot(type) {
  const scope = getCacheScope();
  const key = keyFor(type, scope);
  const selectValid = useCallback(value => value?.expiresAt > Date.now() ? value : null, []);
  const { data: snapshot } = useQuery({
    select: selectValid,
    queryKey: key,
    queryFn: () => null,
    enabled: false,
    gcTime: INSIGHT_TTL,
    staleTime: Infinity,
    refetchInterval: false,
  });
  const [horizon, setHorizon] = useState(() => {
    const saved = queryClient.getQueryData(key);
    return saved?.expiresAt > Date.now() ? String(saved.data.forecastDays || '7') : '7';
  });
  const expiresAt = snapshot?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return undefined;
    const timer = setTimeout(() => {
      queryClient.setQueryData(keyFor(type, scope), current => current?.expiresAt === expiresAt ? null : current);
    }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt, scope, type]);
  const setData = useCallback(data => {
    // Ignore a response finishing after logout or an account/permission change.
    if (!scope || getCacheScope() !== scope) return;
    queryClient.setQueryData(keyFor(type, scope), data ? {
      data: { ...data, forecastDays: data.forecastDays || Number(horizon) },
      expiresAt: Date.now() + INSIGHT_TTL,
    } : null);
  }, [scope, type, horizon]);
  return { data: scope ? snapshot?.data ?? null : null, setData, horizon, setHorizon };
}
