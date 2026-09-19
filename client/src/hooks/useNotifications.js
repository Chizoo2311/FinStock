import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { notificationAPI } from '../services/api';
import { businessQueryOptions, readableQueryData } from '../services/queryCache';

const EMPTY_COUNTS = { all: 0, inventory: 0, sales: 0, system: 0, archived: 0 };

export const useNotifications = (filters = {}) => {
  const navigate = useNavigate();
  const { archived, category, search, unread, range, actor, page = 1, limit = 20 } = filters;
  const params = { archived, category, search, unread, range, actor, page, limit };
  const query = useQuery(businessQueryOptions('notifications', params,
    () => notificationAPI.list(params), { staleTime: 20_000, refetchInterval: 60_000 }));
  const result = readableQueryData(query);
  const notifications = (result?.notifications || []).map((item) => ({ ...item, unread: !item.read }));
  const unreadCount = result?.unreadCount || 0;
  const counts = result?.counts || EMPTY_COUNTS;
  const total = result?.total || 0;
  const actors = result?.actors || [];
  const loading = query.isPending;
  const error = query.error;
  const load = () => query.refetch({ cancelRefetch: false });

  // The API interceptor invalidates all notification views after a committed write.
  const markRead = async (ids) => {
    const unreadIds = ids.filter(Boolean);
    if (unreadIds.length) await notificationAPI.markRead(unreadIds);
  };
  const markAllRead = () => notificationAPI.markAllRead();
  const archive = (notification) => notificationAPI.archive(notification.id);
  const unarchive = (notification) => notificationAPI.unarchive(notification.id);
  const remove = (notification) => notificationAPI.remove(notification.id);

  const openNotification = async (notification, fallbackRoute = '/owner/dashboard', useActionRoute = false) => {
    if (!notification.read) await markRead([notification.id]);
    navigate((useActionRoute ? notification.actionRoute : notification.route) || fallbackRoute);
  };

  return {
    notifications,
    unreadCount,
    counts,
    total,
    actors,
    loading,
    refreshing: query.isFetching && !loading,
    error,
    reload: load,
    markRead,
    markAllRead,
    archive,
    unarchive,
    remove,
    openNotification
  };
};
