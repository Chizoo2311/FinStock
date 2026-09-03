import { useDeferredValue, useState } from 'react';
import { Archive, ArrowLeft, Bell, CheckCheck, ClipboardList, ExternalLink, Info, Package, Search, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../hooks/useNotifications';
import './CSS/Notifications.css';

const FILTERS = [
  ['all', 'All'], ['unread', 'Unread'], ['inventory', 'Inventory'], ['sales', 'Sales'], ['system', 'System'], ['archived', 'Archived']
];

const relativeTime = (value) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

const groupLabel = (value) => {
  const day = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return 'Today';
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return 'Earlier';
};

const NotificationIcon = ({ severity, category }) => {
  const iconProps = { size: 19, strokeWidth: 2 };
  if (severity === 'critical') return <Package {...iconProps} />;
  if (severity === 'warning') return <TriangleAlert {...iconProps} />;
  if (category === 'inventory') return <ClipboardList {...iconProps} />;
  return <Info {...iconProps} />;
};

export default function Notifications() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { notifications, unreadCount, loading, markAllRead, archive, openNotification } = useNotifications({
    category: ['inventory', 'sales', 'system'].includes(filter) ? filter : undefined,
    unread: filter === 'unread' ? 'true' : undefined,
    search: deferredSearch || undefined,
    archived: filter === 'archived' ? 'true' : undefined
  });

  const groups = notifications.reduce((result, notification) => {
    const label = groupLabel(notification.createdAt);
    (result[label] ||= []).push(notification);
    return result;
  }, {});

  return (
    <main className="notifications-page">
      <section className="notifications-shell">
        <button className="notifications-back" type="button" onClick={() => navigate('/owner/dashboard')}>
          <ArrowLeft size={17} /> Back to dashboard
        </button>
        <header className="notifications-heading">
          <div><h1>Notifications</h1><p>{filter === 'archived' ? 'Archived notifications' : unreadCount ? `${unreadCount} unread` : 'You are all caught up'}</p></div>
          <button className="notifications-mark-all" type="button" onClick={markAllRead} disabled={!unreadCount}>
            <CheckCheck size={17} /> Mark all read
          </button>
        </header>

        <div className="notifications-controls">
          <label className="notifications-search"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notifications" /></label>
          <div className="notifications-filters" role="tablist" aria-label="Notification filters">
            {FILTERS.map(([value, label]) => <button key={value} type="button" className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}{value === 'unread' && unreadCount ? ` · ${unreadCount}` : ''}</button>)}
          </div>
        </div>

        <section className="notifications-list" aria-live="polite">
          {Object.entries(groups).map(([label, items]) => <div className="notifications-group" key={label}>
            <h2>{label}</h2>
            {items.map((notification) => <article className={`notifications-item ${notification.severity} ${notification.unread ? 'unread' : ''}`} key={notification.id}>
              <span className="notifications-icon"><NotificationIcon severity={notification.severity} category={notification.category} /></span>
              <button className="notifications-body" type="button" onClick={() => openNotification(notification)}>
                <strong>{notification.title}</strong><span>{notification.description}</span>
              </button>
              <time dateTime={notification.createdAt}>{relativeTime(notification.createdAt)}</time>
              {notification.actionLabel && <button className="notifications-action" type="button" onClick={() => openNotification(notification, '/owner/dashboard', true)}>{notification.actionLabel}<ExternalLink size={14} /></button>}
              {filter !== 'archived' && <button className="notifications-archive" type="button" aria-label="Archive notification" onClick={() => archive(notification)}><Archive size={16} /></button>}
            </article>)}
          </div>)}
          {!loading && !notifications.length && <div className="notifications-empty"><Bell size={22} /><strong>No notifications found</strong><span>New operational updates will appear here when they need your attention.</span></div>}
        </section>
      </section>
    </main>
  );
}
