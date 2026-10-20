import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { businessQueryOptions, getCacheScope, queryClient, readableQueryData } from '../services/queryCache';
import { getErrorMessage } from '../utils/errorMessages';

const EMPTY_LIST = Object.freeze([]);

// Server data only: form drafts, carts and mutation outcomes stay with their owner.
export const useCachedQuery = (resource, params, fetchData, options = {}) => {
  const { fallback, errorMessage, enabled = true, ...queryOptions } = options;
  const emptyData = Array.isArray(fallback) && fallback.length === 0 ? EMPTY_LIST : fallback;
  const config = businessQueryOptions(resource, params, async () => {
    const result = await fetchData();
    if (result == null) throw new Error('The response was incomplete. Try again.');
    return result;
  }, {
    ...queryOptions, enabled: enabled && getCacheScope() !== null
  });
  const serializedKey = JSON.stringify(config.queryKey);
  const queryKey = useMemo(() => JSON.parse(serializedKey), [serializedKey]);
  const query = useQuery({ ...config, queryKey });
  const data = readableQueryData(query);
  const setData = useCallback((update) => {
    queryClient.setQueryData(queryKey, (current) => typeof update === 'function' ? update(current ?? emptyData) : update);
    void queryClient.invalidateQueries({ queryKey, exact: true, refetchType: 'none' });
  }, [queryKey, emptyData]);
  const refetch = query.refetch;
  const reload = useCallback(() => refetch({ cancelRefetch: false }), [refetch]);
  return {
    data: data ?? emptyData,
    hasData: data !== undefined,
    loading: config.enabled && query.isPending && query.fetchStatus !== 'paused',
    refreshing: query.isFetching && data !== undefined,
    // True while `placeholderData` keeps the previous request's data on screen for a new request.
    placeholder: Boolean(query.isPlaceholderData),
    error: query.error ? getErrorMessage(query.error, errorMessage || 'Could not refresh this data. Previously loaded values may be out of date. Try again.')
      : config.enabled && query.fetchStatus === 'paused' ? 'You are offline. Reconnect to refresh this data.' : '',
    failure: query.error,
    reload,
    setData
  };
};
