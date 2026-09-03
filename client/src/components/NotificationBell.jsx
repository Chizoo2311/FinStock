import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ClipboardList, Package, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications';

const FILTERS = ['all', 'unread', 'inventory', 'sales', 'system'];

const notificationLabel = (filter, unreadCount) => {
  if (filter === 'all') return 'All';
  if (filter === 'unread') return `Unread · ${unreadCount}`;
  return `${filter.charAt(0).toUpperCase()}${filter.slice(1)}`;
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const { notifications, unreadCount, markAllRead, openNotification } = useNotifications();
  const visible = notifications.filter((notification) => (
    filter === 'all' || (filter === 'unread' && notification.unread) || notification.category === filter
  ));

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  return (
    <div className="notification-wrapper" ref={ref}>
      <button type="button" className="notification-btn" onClick={() => setOpen((value) => !value)} aria-label="Open notifications">
        <Bell size={18} />
        {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
      </button>
      {open && <div className="notification-panel">
        <div className="notification-panel-header">
          <div><h3>Notifications</h3>{unreadCount > 0 && <span>{unreadCount} new</span>}</div>
          {unreadCount > 0 && <button type="button" onClick={markAllRead}><CheckCheck size={14} />Mark all read</button>}
        </div>
        <div className="notification-panel-tabs">
          <SlidersHorizontal size={14} />
          {FILTERS.map((value) => <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{notificationLabel(value, unreadCount)}</button>)}
        </div>
        <div className="notification-list">
          {visible.slice(0, 5).map((notification) => <div key={notification.id} className={`notification-item ${notification.severity} ${notification.unread ? 'unread' : ''}`} onClick={() => openNotification(notification).finally(() => setOpen(false))}>
            <span className="notification-item-icon">{notification.severity === 'critical' ? <Package size={17} /> : notification.severity === 'warning' ? <TriangleAlert size={17} /> : <ClipboardList size={17} />}</span>
            <div className="notification-content"><div className="notification-title">{notification.title}</div><div className="notification-description">{notification.description}</div>{notification.actionLabel && <button className="notification-quick-action" type="button" onClick={(event) => { event.stopPropagation(); openNotification(notification, '/owner/dashboard', true).finally(() => setOpen(false)); }}>{notification.actionLabel}</button>}</div>
            <div className="notification-time">{new Date(notification.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
          </div>)}
          {!visible.length && <div className="notification-panel-empty">No notifications found.</div>}
        </div>
        <button type="button" className="view-all-notifications" onClick={() => { setOpen(false); navigate('/owner/notifications'); }}>View all notifications</button>
      </div>}
    </div>
  );
}
