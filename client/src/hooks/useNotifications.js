import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationAPI } from '../services/api';
import {
  NOTIFICATION_SYNC_EVENT,
  NOTIFICATION_SYNC_STORAGE_KEY
} from '../utils/notificationSync';

const EMPTY_COUNTS = { all: 0, inventory: 0, sales: 0, system: 0, archived: 0 };
// Any action this tab takes already triggers an immediate refresh via
// NOTIFICATION_SYNC_EVENT (see services/api.js), and returning to the tab
// refreshes on focus/visibilitychange below. This interval only needs to
// catch changes made elsewhere (another tab, another user, a server-side
// event like a delivery becoming due) while this tab sits idle, so it does
// not need to be this frequent — 5s meant every open owner page (this hook
// runs inside NotificationBell, mounted on every one of them) was polling
// 12x/minute continuously, including while backgrounded.
const LIVE_REFRESH_MS = 20000;

export const useNotifications = (filters = {}) => {
  const navigate = useNavigate();
  const {
    archived,
    category,
    search,
    unread,
    range,
    actor,
    page = 1,
    limit = 20
  } = filters;
  const requestSequence = useRef(0);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [actors, setActors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const sequence = ++requestSequence.current;
    if (!quiet) setLoading(true);
    try {
      const result = await notificationAPI.list({
        archived,
        category,
        search,
        unread,
        range,
        actor,
        page,
        limit
      });
      if (sequence !== requestSequence.current) return;
      const items = result.notifications || [];
      setNotifications(items.map((item) => ({ ...item, unread: !item.read })));
      setUnreadCount(result.unreadCount || 0);
      setCounts(result.counts || EMPTY_COUNTS);
      setTotal(result.total || 0);
      setActors(result.actors || []);
      setError(null);
    } catch (loadError) {
      if (sequence === requestSequence.current) setError(loadError);
    } finally {
      // Not gated on sequence being current: this is the only call that ever
      // set loading true (every other trigger passes quiet: true), so it must
      // be the one to clear it even if a quiet call — the 5s/20s poll, a
      // focus event, another tab's storage event — resolves first and
      // becomes current. Gating this on sequence would risk `loading` getting
      // stuck true forever whenever that happens, most noticeably right after
      // login when a focus/visibilitychange event tends to fire moments after
      // this hook's own initial load starts.
      if (!quiet) setLoading(false);
    }
  }, [actor, archived, category, limit, page, range, search, unread]);

  useEffect(() => {
    load();
    const refresh = () => load({ quiet: true });
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const onStorage = (event) => {
      if (event.key === NOTIFICATION_SYNC_STORAGE_KEY) refresh();
    };
    // Skip the tick while the tab is hidden — there's nothing to show the
    // user right now, and it would just be a wasted request; focus/
    // visibilitychange below already refreshes the moment it becomes visible.
    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = window.setInterval(pollIfVisible, LIVE_REFRESH_MS);
    window.addEventListener(NOTIFICATION_SYNC_EVENT, refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(NOTIFICATION_SYNC_EVENT, refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load]);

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
    await load({ quiet: true });
  };

  const unarchive = async (notification) => {
    await notificationAPI.unarchive(notification.id);
    await load({ quiet: true });
  };

  const remove = async (notification) => {
    await notificationAPI.remove(notification.id);
    await load({ quiet: true });
  };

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
