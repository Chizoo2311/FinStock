import { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Bell,
  Boxes,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  RotateCcw,
  Settings,
  ShoppingCart,
  TriangleAlert,
  Truck,
  UserRound
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications';
import './NotificationBell.css';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'sales', label: 'Sales' },
  { value: 'system', label: 'System' },
  { value: 'unread', label: 'Unread' }
];

const getIcon = (notification) => {
  const eventType = String(notification.eventType || '');
  if (eventType.includes('replacement') || eventType.includes('exchange')) return RotateCcw;
  if (eventType.includes('purchase_order') || eventType.includes('receiv')) return Truck;
  if (eventType.includes('inventory') || notification.category === 'inventory') return Boxes;
  if (eventType.includes('sale')) return ShoppingCart;
  if (eventType.includes('cash') || eventType.includes('reconciliation')) return Banknote;
  if (eventType.includes('user')) return UserRound;
  if (eventType.includes('settings')) return Settings;
  if (notification.severity === 'success') return CircleCheck;
  if (notification.severity === 'warning' || notification.severity === 'critical') return TriangleAlert;
  return ClipboardList;
};

const localDay = (value) => {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

const formatWhen = (value) => {
  const date = new Date(value);
  const today = localDay(new Date());
  const day = localDay(date);
  if (day === today) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (day === today - (24 * 60 * 60 * 1000)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(4);
  const {
    notifications,
    unreadCount,
    counts,
    loading,
    markAllRead,
    openNotification
  } = useNotifications({
    category: ['inventory', 'sales', 'system'].includes(filter) ? filter : undefined,
    unread: filter === 'unread' ? 'true' : undefined,
    page: 1,
    limit: 20
  });

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const filterCount = (value) => {
    if (value === 'unread') return unreadCount;
    return counts[value] || 0;
  };

  useEffect(() => {
    setVisibleCount(4);
  }, [filter, open]);

  return (
    <div className="live-notification-root" ref={rootRef}>
      <button
        type="button"
        className="live-notification-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="live-notification-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section className="live-notification-panel" aria-label="Notifications">
          <header className="live-notification-header">
            <div>
              <h3>Notifications</h3>
              <p>{unreadCount ? `${unreadCount} new` : 'You are all caught up'}</p>
            </div>
            <button
              className="live-notification-mark-all"
              type="button"
              onClick={markAllRead}
              disabled={!unreadCount}
            >
              <CheckCheck size={15} /> Mark all read
            </button>
          </header>

          <nav className="live-notification-tabs" aria-label="Notification filters">
            {FILTERS.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                className={`live-notification-tab ${filter === value ? 'active' : ''}`}
                onClick={() => setFilter(value)}
              >
                {label} ({filterCount(value)})
              </button>
            ))}
          </nav>

          <div className="live-notification-list">
            {!loading && notifications.slice(0, visibleCount).map((notification) => {
              const Icon = getIcon(notification);
              return (
                <article
                  key={notification.id}
                  className={`live-notification-item ${notification.unread ? 'unread' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => openNotification(notification).finally(() => setOpen(false))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openNotification(notification).finally(() => setOpen(false));
                    }
                  }}
                >
                  <span className={`live-notification-icon ${notification.category} ${notification.severity}`}>
                    <Icon size={20} />
                  </span>
                  <span className="live-notification-copy">
                    <span className="live-notification-title-line">
                      {notification.unread && <span className="live-notification-dot" aria-label="Unread" />}
                      <strong>{notification.title}</strong>
                    </span>
                    {(notification.reference || notification.context) && (
                      <span className="live-notification-context">
                        {[notification.reference, notification.context].filter(Boolean).join(' • ')}
                      </span>
                    )}
                    {notification.description && (
                      <span className="live-notification-description">{notification.description}</span>
                    )}
                  </span>
                  <time className="live-notification-time" dateTime={notification.createdAt}>
                    {formatWhen(notification.createdAt)}
                  </time>
                </article>
              );
            })}
            {!loading && !notifications.length && (
              <div className="live-notification-empty">No notifications in this view.</div>
            )}
            {loading && <div className="live-notification-empty">Loading notifications…</div>}
          </div>

          {!loading && notifications.length > visibleCount && (
            <button
              type="button"
              className="live-notification-see-more"
              onClick={() => setVisibleCount((count) => Math.min(count + 4, notifications.length))}
            >
              See More
            </button>
          )}

          <button
            type="button"
            className="live-notification-footer"
            onClick={() => {
              setOpen(false);
              navigate('/owner/notifications');
            }}
          >
            View all notifications <ChevronRight size={15} />
          </button>
        </section>
      )}
    </div>
  );
}
