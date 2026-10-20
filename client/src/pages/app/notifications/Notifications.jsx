import ScrollRevealHeader from '../../../components/ScrollRevealHeader';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { Fragment, useDeferredValue, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Banknote,
  Bell,
  Boxes,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  ExternalLink,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
  TriangleAlert,
  Truck,
  UserRound
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { confirmAction, notify } from '../../../services/notify';
import AccountProfile from '../../../components/AccountProfile';
import SystemState, { InlineLoader } from '../../../components/SystemState';
import { getErrorMessage } from '../../../utils/errorMessages';
import '../../../styles/pages/Notifications.css';

const PAGE_SIZE = 6;

const CATEGORY_TABS = [
  { value: 'all', label: 'All' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'sales', label: 'Sales' },
  { value: 'system', label: 'System' },
  { value: 'archived', label: 'Archived' }
];

const TIME_RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last-7', label: 'Last 7 days' },
  { value: 'last-30', label: 'Last 30 days' }
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' }
];

const NotificationFilterMenu = ({ ariaLabel, className = '', icon: Icon, onChange, options, value }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selectedOption = options.find((option) => option.value === value) || options[0];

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

  return (
    <div className={`notifications-filter-menu ${className}`.trim()} ref={rootRef}>
      <button
        className="notifications-filter-menu-trigger"
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {Icon && <Icon size={18} aria-hidden="true" />}
        <span>{selectedOption.label}</span>
        <ChevronDown className="notifications-filter-chevron" size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="notifications-filter-menu-options" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => (
            <button
              className={`notifications-filter-option ${option.value === value ? 'selected' : ''}`}
              type="button"
              role="option"
              aria-selected={option.value === value}
              key={option.value}
              onClick={() => {
                if (option.value !== value) onChange(option.value);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const parseStoredUser = () => {
  const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
  if (!raw || raw === 'undefined') return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const validDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (value) => {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date) : String(value || '');
};

const formatTime = (value) => {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date) : '';
};

const formatDateTime = (value) => {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
  }).format(date) : String(value || '');
};

const formatMoney = (value) => new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', minimumFractionDigits: 2
}).format(Number(value || 0));

const localDateOnly = (value) => {
  const date = new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

const getGroup = (value) => {
  const date = localDateOnly(value);
  const today = localDateOnly(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.getTime() === today.getTime()) return { key: 'today', label: 'Today', date: formatDate(value) };
  if (date.getTime() === yesterday.getTime()) return { key: 'yesterday', label: 'Yesterday', date: formatDate(value) };
  return { key: date.toISOString(), label: formatDate(value), date: '' };
};

const humanize = (value, fallback = 'General') => String(value || fallback)
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[-_]/g, ' ')
  .replace(/\b\w/g, (character) => character.toUpperCase());

const NotificationIcon = ({ notification, size = 21 }) => {
  const props = { size, strokeWidth: 2 };
  const eventType = String(notification.eventType || '');
  if (eventType.includes('replacement') || eventType.includes('exchange')) return <RotateCcw {...props} />;
  if (eventType.includes('purchase_order') || eventType.includes('receiv')) return <Truck {...props} />;
  if (eventType.includes('cash') || eventType.includes('reconciliation')) return <Banknote {...props} />;
  if (eventType.includes('user')) return <UserRound {...props} />;
  if (eventType.includes('settings')) return <Settings {...props} />;
  if (notification.severity === 'warning' || notification.severity === 'critical') return <TriangleAlert {...props} />;
  if (notification.severity === 'success') return <CircleCheck {...props} />;
  if (notification.category === 'inventory') return <Boxes {...props} />;
  if (eventType.includes('sale')) return <ShoppingCart {...props} />;
  return <ClipboardList {...props} />;
};

const METADATA_FIELDS = [
  ['customer', 'Customer'],
  ['originalTransaction', 'Original Transaction'],
  ['productName', 'Product'],
  ['sku', 'SKU'],
  ['supplier', 'Supplier'],
  ['stock', 'Current Stock'],
  ['reorderLevel', 'Minimum Stock'],
  ['itemCount', 'Items'],
  ['receivedQuantity', 'Received Quantity'],
  ['amount', 'Amount', 'money'],
  ['expectedCash', 'Expected Cash', 'money'],
  ['actualCash', 'Actual Count', 'money'],
  ['difference', 'Difference', 'money'],
  ['paymentMethod', 'Payment Method'],
  ['adjustmentType', 'Adjustment Type'],
  ['direction', 'Direction'],
  ['reason', 'Reason'],
  ['remarks', 'Remarks'],
  ['notes', 'Notes'],
  ['status', 'Status'],
  ['role', 'Role'],
  ['userName', 'User'],
  ['linkedTransaction', 'Linked Transaction'],
  ['referenceNo', 'Reference No.'],
  ['replacementCode', 'Replacement'],
  ['fulfillmentMethod', 'Fulfillment Method'],
  ['businessDate', 'Business Date', 'date'],
  ['expectedDelivery', 'Expected Delivery', 'date'],
  ['receivedAt', 'Received At', 'datetime'],
  ['scheduledDeliveryDate', 'Scheduled Delivery', 'date'],
  ['receivedBy', 'Received By'],
  ['updatedBy', 'Updated By'],
  ['changedSections', 'Updated Sections', 'list']
];

const metadataRows = (metadata = {}) => METADATA_FIELDS.flatMap(([key, label, type]) => {
  const value = metadata[key];
  if (value === undefined || value === null || value === '') return [];
  let display = value;
  if (type === 'money') display = formatMoney(value);
  if (type === 'date') display = formatDate(value);
  if (type === 'datetime') display = formatDateTime(value);
  if (type === 'list') display = Array.isArray(value) ? value.map(humanize).join(', ') : humanize(value);
  return [{ key, label, value: String(display) }];
});

const pageNumbers = (current, count) => {
  if (count <= 5) return Array.from({ length: count }, (_, index) => index + 1);
  const start = Math.min(Math.max(1, current - 2), count - 4);
  return Array.from({ length: 5 }, (_, index) => start + index);
};

export default function Notifications() {
  const navigate = useNavigate();
  const [category, setCategory] = useUrlTab('all', CATEGORY_TABS.map((tab) => tab.value));
  const [search, setSearch] = useState('');
  const [timeRange, setTimeRange] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const deferredSearch = useDeferredValue(search.trim());
  const archivedView = category === 'archived';
  const {
    notifications,
    unreadCount,
    counts,
    total,
    loading,
    refreshing,
    error,
    reload,
    markRead,
    markAllRead,
    archive,
    unarchive,
    remove,
    openNotification
  } = useNotifications({
    archived: archivedView ? 'true' : undefined,
    category: !archivedView && category !== 'all' ? category : undefined,
    search: deferredSearch || undefined,
    unread: status === 'unread' ? 'true' : status === 'read' ? 'false' : undefined,
    range: timeRange,
    page,
    limit: PAGE_SIZE
  });

  const [storedUser] = useState(parseStoredUser);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const selectedNotification = notifications.find((item) => item.id === selectedId) || notifications[0] || null;
  const detailRows = selectedNotification ? metadataRows(selectedNotification.metadata) : [];
  const groupedItems = notifications.reduce((groups, notification) => {
    const group = getGroup(notification.createdAt);
    const existing = groups.find((item) => item.key === group.key);
    if (existing) existing.items.push(notification);
    else groups.push({ ...group, items: [notification] });
    return groups;
  }, []);

  const changeFilter = (setter, value) => {
    setter(value);
    setPage(1);
    setSelectedId(null);
  };

  const goToPage = (nextPage) => {
    setPage(Math.max(1, Math.min(pageCount, nextPage)));
    setSelectedId(null);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllRead();
      notify.success('All notifications marked as read.');
    } catch (actionError) {
      notify.error(actionError.response?.data?.message || 'Unable to mark notifications as read.');
    }
  };

  const handleMarkRead = async (notification) => {
    if (!notification || notification.read) return;
    try {
      await markRead([notification.id]);
      notify.success('Notification marked as read.');
    } catch (actionError) {
      notify.error(actionError.response?.data?.message || 'Unable to update this notification.');
    }
  };

  const handleArchive = async (notification) => {
    try {
      await archive(notification);
      if (notifications.length === 1 && page > 1) setPage(page - 1);
      setSelectedId(null);
      notify.success('Notification archived.');
    } catch (actionError) {
      notify.error(actionError.response?.data?.message || 'Unable to archive this notification.');
    }
  };

  const handleUnarchive = async (notification) => {
    try {
      await unarchive(notification);
      if (notifications.length === 1 && page > 1) setPage(page - 1);
      setSelectedId(null);
      notify.success('Notification restored.');
    } catch (actionError) {
      notify.error(actionError.response?.data?.message || 'Unable to restore this notification.');
    }
  };

  const handleDelete = async (notification) => {
    const confirmed = await confirmAction({
      title: 'Delete notification?',
      text: 'Only this notification will be removed. The related business record will stay unchanged.',
      confirmText: 'Delete',
      cancelText: 'Keep notification'
    });
    if (!confirmed) return;
    try {
      await remove(notification);
      if (notifications.length === 1 && page > 1) setPage(page - 1);
      setSelectedId(null);
      notify.success('Notification deleted.');
    } catch (actionError) {
      notify.error(actionError.response?.data?.message || 'Unable to delete this notification.');
    }
  };

  const firstVisible = total ? ((currentPage - 1) * PAGE_SIZE) + 1 : 0;
  const lastVisible = Math.min(currentPage * PAGE_SIZE, total);
  const filtersActive = category !== 'all' || Boolean(search.trim()) || timeRange !== 'all' || status !== 'all';
  const clearFilters = () => {
    setCategory('all');
    setSearch('');
    setTimeRange('all');
    setStatus('all');
    setPage(1);
    setSelectedId(null);
  };

  return (
    <main className="notifications-page">
      <ScrollRevealHeader className="notifications-topbar">
        <div className="notifications-heading-group">
          <button
            className="notifications-back-dashboard"
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to Dashboard"
          >
            <ArrowLeft size={18} />
            <span>Dashboard</span>
          </button>
          <div className="notifications-title">
            <h1>Notifications</h1>
            <p>Stay updated with important activities in your store.</p>
          </div>
        </div>
        <div className="notifications-account">
          <button
            className="notifications-bell"
            type="button"
            aria-label={`${unreadCount} unread notifications`}
            onClick={() => {
              setCategory('all');
              setStatus('unread');
              setPage(1);
              setSelectedId(null);
            }}
          >
            <Bell size={23} />
            {unreadCount > 0 && <span>{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>
          <AccountProfile user={storedUser} />
        </div>
      </ScrollRevealHeader>

      <div className="notifications-workspace">
        <section className="notifications-filter-card" aria-label="Notification filters">
          <div className="notifications-filter-top">
            <div className="notifications-category-tabs" role="tablist" aria-label="Notification categories">
              {CATEGORY_TABS.map(({ value, label }) => (
                <button
                  className={`notification-tab ${category === value ? 'active' : ''}`}
                  type="button"
                  role="tab"
                  aria-selected={category === value}
                  key={value}
                  onClick={() => changeFilter(setCategory, value)}
                >
                  <span>{label} ({counts[value] || 0})</span>
                </button>
              ))}
            </div>
            <button
              className="notifications-mark-all"
              type="button"
              onClick={handleMarkAllRead}
              disabled={!unreadCount || archivedView}
            >
              <CheckCheck size={18} /> Mark all read
            </button>
          </div>

          <div className="notifications-filter-row">
            <label className="notifications-search">
              <Search size={20} />
              <input
                type="search"
                value={search}
                onChange={(event) => changeFilter(setSearch, event.target.value)}
                placeholder="Search notifications (sale, item, user, reference...)"
              />
            </label>
            <NotificationFilterMenu
              ariaLabel="Notification time range"
              className="notifications-time-filter"
              icon={CalendarDays}
              options={TIME_RANGE_OPTIONS}
              value={timeRange}
              onChange={(value) => changeFilter(setTimeRange, value)}
            />
            <NotificationFilterMenu
              ariaLabel="Notification status"
              className="notifications-status-filter"
              options={STATUS_OPTIONS}
              value={status}
              onChange={(value) => changeFilter(setStatus, value)}
            />
          </div>
        </section>

        <div className="notifications-content-grid">
          <section className="notifications-list-card" aria-live="polite">
            {refreshing && <InlineLoader label="Refreshing notifications..." />}
            {loading && !notifications.length && (
              <SystemState state="processing" compact icon={Bell} title="Loading notifications" message="Checking for current inventory, sales, and system updates…" />
            )}

            {!loading && error && !notifications.length && (
              <SystemState state="error" compact icon={TriangleAlert} title="Notifications could not be loaded" message={getErrorMessage(error, 'Please check your connection and try again.')} actionLabel="Retry" onAction={() => reload()} />
            )}

            {!loading && error && notifications.length > 0 && (
              <div className="notifications-inline-error" role="status">
                <span>{getErrorMessage(error, 'Notifications may be out of date.')}</span>
                <button type="button" onClick={() => reload()}>Retry</button>
              </div>
            )}

            {groupedItems.map((group) => (
              <section className="notification-day" key={group.key}>
                <header className="notification-day-header">
                  <h2>{group.label}</h2>
                  {group.date && <time>{group.date}</time>}
                </header>
                {group.items.map((notification) => (
                  <article
                    className={`notification-row ${notification.id === selectedNotification?.id ? 'selected' : ''}`}
                    key={notification.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(notification.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedId(notification.id);
                      }
                    }}
                  >
                    <span className={`notification-row-icon ${notification.category} ${notification.severity}`}>
                      <NotificationIcon notification={notification} />
                    </span>
                    <span className={`notification-unread-dot ${notification.unread ? 'visible' : ''}`} aria-hidden="true" />
                    <span className="notification-row-copy">
                      <strong>{notification.title}</strong>
                      {(notification.reference || notification.context) && (
                        <span>{[notification.reference, notification.context].filter(Boolean).join(' • ')}</span>
                      )}
                      {notification.description && <p>{notification.description}</p>}
                    </span>
                    <time dateTime={notification.createdAt}>{formatTime(notification.createdAt)}</time>
                  </article>
                ))}
              </section>
            ))}

            {!loading && !error && !notifications.length && (
              <SystemState
                state="empty"
                compact
                icon={Bell}
                title={filtersActive ? 'No notifications match these filters' : 'No notifications yet'}
                message={filtersActive ? 'Change the category, date, status, or search term to find another update.' : 'Important inventory, sales, and system activity will appear here.'}
                actionLabel={filtersActive ? 'Clear filters' : undefined}
                onAction={filtersActive ? clearFilters : undefined}
                actionIcon={RotateCcw}
              />
            )}

            {!loading && total > 0 && (
              <footer className="notifications-pagination">
                <span>Showing {firstVisible} to {lastVisible} of {total} notifications</span>
                <nav aria-label="Notifications pagination">
                  <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)}>
                    <ChevronLeft size={18} />
                  </button>
                  {pageNumbers(currentPage, pageCount).map((pageNumber) => (
                    <button
                      type="button"
                      className={currentPage === pageNumber ? 'active' : ''}
                      aria-current={currentPage === pageNumber ? 'page' : undefined}
                      key={pageNumber}
                      onClick={() => goToPage(pageNumber)}
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => goToPage(currentPage + 1)}>
                    <ChevronRight size={18} />
                  </button>
                </nav>
              </footer>
            )}
          </section>

          <aside className="notification-detail-card">
            {selectedNotification ? (
              <>
                <header className="notification-detail-header">
                  <span className={`notification-row-icon detail ${selectedNotification.category} ${selectedNotification.severity}`}>
                    <NotificationIcon notification={selectedNotification} size={23} />
                  </span>
                  <div>
                    <h2>{selectedNotification.title}</h2>
                    <time dateTime={selectedNotification.createdAt}>{formatDateTime(selectedNotification.createdAt)}</time>
                    <span className={`notification-status-pill ${selectedNotification.unread ? 'new' : ''}`}>
                      {selectedNotification.unread ? 'New' : 'Read'}
                    </span>
                  </div>
                </header>

                {selectedNotification.description && (
                  <p className="notification-detail-description">{selectedNotification.description}</p>
                )}

                <dl className="notification-metadata">
                  {selectedNotification.reference && <><dt>Reference No.</dt><dd>{selectedNotification.reference}</dd></>}
                  {selectedNotification.context && <><dt>Context</dt><dd>{selectedNotification.context}</dd></>}
                  <dt>Module</dt><dd>{selectedNotification.relatedModule}</dd>
                  <dt>Event</dt><dd>{humanize(selectedNotification.eventType)}</dd>
                  {selectedNotification.actorName && <><dt>Recorded By</dt><dd>{selectedNotification.actorName}</dd></>}
                  {detailRows.map((row) => (
                    <Fragment key={row.key}>
                      <dt>{row.label}</dt><dd>{row.value}</dd>
                    </Fragment>
                  ))}
                </dl>

                {(selectedNotification.actionRoute || selectedNotification.route) && (
                  <section className="notification-detail-section notification-actions">
                    <h3>Actions</h3>
                    <div className="notification-action-grid">
                      {selectedNotification.actionRoute && (
                        <button className="primary" type="button" onClick={() => openNotification(selectedNotification, '/dashboard', true)}>
                          <Check size={17} /> {selectedNotification.actionLabel || 'Open workflow'}
                        </button>
                      )}
                      {selectedNotification.route && (
                        <button className={selectedNotification.actionRoute ? '' : 'primary'} type="button" onClick={() => openNotification(selectedNotification)}>
                          <ExternalLink size={17} /> View {humanize(selectedNotification.entityType, 'record')}
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <section className="notification-detail-section notification-more-options">
                  <h3>More Options</h3>
                  <button type="button" disabled={selectedNotification.read} onClick={() => handleMarkRead(selectedNotification)}>
                    <Check size={18} /> {selectedNotification.read ? 'Marked as read' : 'Mark as read'}
                  </button>
                  {archivedView ? (
                    <button type="button" onClick={() => handleUnarchive(selectedNotification)}>
                      <ArchiveRestore size={18} /> Restore notification
                    </button>
                  ) : (
                    <button type="button" onClick={() => handleArchive(selectedNotification)}>
                      <Archive size={18} /> Archive notification
                    </button>
                  )}
                  <button className="danger" type="button" onClick={() => handleDelete(selectedNotification)}>
                    <Trash2 size={18} /> Delete notification
                  </button>
                </section>
              </>
            ) : (
              <div className="notification-detail-empty">
                <SystemState state="empty" compact icon={Bell} title="Select a notification" message="Its record details and available actions will appear here." />
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
