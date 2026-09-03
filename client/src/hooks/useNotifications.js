import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationAPI } from '../services/api';

export const useNotifications = (filters = {}) => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const result = await notificationAPI.list(filters);
      const items = result.notifications || [];
      setNotifications(items.map((item) => ({ ...item, unread: !item.read })));
      setUnreadCount(result.unreadCount || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 30000);
    return () => window.clearInterval(interval);
  }, [filters.archived, filters.category, filters.search, filters.unread]);

  const markRead = async (ids) => {
    const unreadIds = ids.filter(Boolean);
    if (!unreadIds.length) return;
    await notificationAPI.markRead(unreadIds);
    setNotifications((items) => items.map((item) => (
      unreadIds.includes(item.id) ? { ...item, read: true, unread: false } : item
    )));
    setUnreadCount((count) => Math.max(0, count - unreadIds.length));
  };

  const markAllRead = async () => {
    await notificationAPI.markAllRead();
    setNotifications((items) => items.map((item) => ({ ...item, read: true, unread: false })));
    setUnreadCount(0);
  };

  const archive = async (notification) => {
    await notificationAPI.archive(notification.id);
    setNotifications((items) => items.filter((item) => item.id !== notification.id));
    if (!notification.read) setUnreadCount((count) => Math.max(0, count - 1));
  };

  const openNotification = async (notification, fallbackRoute = '/owner/dashboard', useActionRoute = false) => {
    if (!notification.read) await markRead([notification.id]);
    navigate((useActionRoute ? notification.actionRoute : notification.route) || fallbackRoute);
  };

  return { notifications, unreadCount, loading, reload: load, markRead, markAllRead, archive, openNotification };
};
