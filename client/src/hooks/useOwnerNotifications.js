import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auditLogAPI } from '../services/api';

const STORAGE_KEY = 'owner.shared.readNotifications';

const getRelativeTime = (dateValue) => {
  const date = new Date(dateValue);
  const diffMs = Date.now() - date.getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'just now';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
};

const getActorEmail = (entry) => (
  entry?.actorEmail ||
  entry?.actor?.email ||
  entry?.actor?.gmail ||
  entry?.userEmail ||
  entry?.user?.email ||
  entry?.email ||
  ''
);

const toTitleCase = (value = '') => String(value)
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, (char) => char.toUpperCase());

const SECURITY_DETAIL_MAP = {
  cash_balance_update: {
    title: 'Cash balance updated',
    description: 'The current cash balance was updated.'
  },
  cash_adjustment_create: {
    title: 'Cash adjustment recorded',
    description: 'A cash adjustment was added.'
  },
  purchase_order_create: {
    title: 'Purchase order created',
    description: 'A new purchase order was created.'
  },
  purchase_order_update: {
    title: 'Purchase order updated',
    description: 'A purchase order was updated.'
  },
  purchase_order_delete: {
    title: 'Purchase order deleted',
    description: 'A purchase order was deleted.'
  },
  receiving_create: {
    title: 'Receiving recorded',
    description: 'A receiving record was added.'
  },
  product_category_create: {
    title: 'Product category created',
    description: 'A new product category was added.'
  },
  product_create: {
    title: 'Product added',
    description: 'A new product was added to the catalog.'
  },
  product_update: {
    title: 'Product updated',
    description: 'A product record was updated.'
  },
  product_archive: {
    title: 'Product archived',
    description: 'A product was archived.'
  },
  product_delete: {
    title: 'Product deleted',
    description: 'A product was deleted from the catalog.'
  },
  settings_update: {
    title: 'Settings updated',
    description: 'Store settings were updated.'
  },
  sale_return: {
    title: 'Item replacement processed',
    description: 'An item replacement was processed.'
  },
  sale_create: {
    title: 'Sale recorded',
    description: 'A new sale was recorded.'
  },
  stock_movement_create: {
    title: 'Stock movement recorded',
    description: 'A stock movement entry was created.'
  },
  stock_movement_delete: {
    title: 'Stock movement deleted',
    description: 'A stock movement entry was deleted.'
  },
  supplier_create: {
    title: 'Supplier added',
    description: 'A new supplier was added.'
  },
  supplier_update: {
    title: 'Supplier updated',
    description: 'Supplier information was updated.'
  },
  supplier_status_update: {
    title: 'Supplier status updated',
    description: 'A supplier status was updated.'
  },
  supplier_delete: {
    title: 'Supplier deleted',
    description: 'A supplier was deleted.'
  }
};

const formatActivityTitle = (entry) => {
  const entity = String(entry?.entity || '').toLowerCase();
  const action = String(entry?.action || '').toLowerCase();
  const securityDetail = String(entry?.details?.detail || '').toLowerCase();

  const activityMap = {
    sale: {
      create: 'Sale recorded',
      update: 'Sale updated',
      return: 'Sale returned',
      approve: 'Return approved'
    },
    product: {
      create: 'Product added',
      update: 'Product updated',
      delete: 'Product removed'
    },
    stockmovement: {
      create: 'Stock movement recorded',
      update: 'Stock movement updated'
    },
    settings: {
      update: 'Settings updated'
    },
    auth: {
      login: 'User signed in',
      logout: 'User signed out'
    }
  };

  if (entity === 'security' && SECURITY_DETAIL_MAP[securityDetail]?.title) {
    return SECURITY_DETAIL_MAP[securityDetail].title;
  }

  if (activityMap[entity]?.[action]) {
    return activityMap[entity][action];
  }

  const readableEntity = toTitleCase(entry?.entity || 'Activity');
  const readableAction = toTitleCase(entry?.action || 'Updated').toLowerCase();
  return `${readableEntity} ${readableAction}`.trim();
};

const formatActivityDetails = (details, actorEmail = '') => {
  if (!details) return actorEmail ? `Updated by ${actorEmail}` : 'A recent update was recorded';
  if (typeof details === 'object') {
    const securityDetail = String(details?.detail || '').toLowerCase();
    if (SECURITY_DETAIL_MAP[securityDetail]?.description) {
      return SECURITY_DETAIL_MAP[securityDetail].description;
    }
  }
  if (typeof details === 'string') {
    const trimmed = details.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return formatActivityDetails(JSON.parse(trimmed), actorEmail);
      } catch {
        return trimmed.slice(0, 80);
      }
    }
    return trimmed.slice(0, 80);
  }
  if (typeof details === 'object') {
    const pickValue = (keys) => {
      for (const key of keys) {
        const value = details?.[key];
        if (value !== undefined && value !== null && String(value).trim()) {
          return String(value).trim();
        }
      }
      return '';
    };

    const productName = pickValue(['productName', 'name', 'itemName']);
    const amount = pickValue(['total', 'amount', 'grandTotal']);
    const quantity = pickValue(['quantity', 'qty', 'stock']);
    const status = pickValue(['status']);

    if (productName) return `Product: ${productName}`.slice(0, 80);
    if (amount) return `Amount: ${amount}`.slice(0, 80);
    if (quantity) return `Quantity: ${quantity}`.slice(0, 80);
    if (status) return `Status: ${status}`.slice(0, 80);
    if (actorEmail) return `Updated by ${actorEmail}`.slice(0, 80);
  }
  return 'A recent update was recorded';
};

const getRouteFromEntry = (entry) => {
  const entity = String(entry?.entity || '').toLowerCase();
  const detail = String(entry?.details?.detail || '').toLowerCase();

  if (entity === 'stockmovement' || detail.includes('stock_movement')) return '/owner/inventory/stock-management';
  if (entity === 'product' || detail.includes('product')) return '/owner/inventory/product-catalog';
  if (entity === 'supplier' || detail.includes('supplier') || detail.includes('purchase_order') || detail.includes('receiving')) {
    return '/owner/inventory/supply-procurement';
  }
  if (entity === 'sale' || detail.includes('sale_create')) return '/owner/sales/transactions';
  if (detail.includes('sale_return')) return '/owner/sales/returns-refunds';
  if (detail.includes('cash_') || entity === 'cash') return '/owner/sales/payments-cash';
  if (entity === 'settings' || detail.includes('settings')) return '/owner/settings';
  return '/owner/sales/audit-log';
};

export const useOwnerNotifications = () => {
  const navigate = useNavigate();
  const [auditEntries, setAuditEntries] = useState([]);
  const [readIds, setReadIds] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;

    const loadNotifications = async () => {
      try {
        const response = await auditLogAPI.getEntries({ page: 1, limit: 10, days: 14 });
        if (!active) return;
        setAuditEntries(response?.entries || []);
      } catch {
        if (!active) return;
        setAuditEntries([]);
      }
    };

    loadNotifications();
    const intervalId = setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readIds));
  }, [readIds]);

  const notifications = useMemo(() => {
    const businessEntries = auditEntries.filter(
      (entry) => String(entry?.entity || '').toLowerCase() !== 'security'
    );
    const sourceEntries = businessEntries.length ? businessEntries : auditEntries;

    return sourceEntries.slice(0, 6).map((entry, index) => {
      const id = entry.id || `${entry.entity}-${entry.action}-${entry.timestamp || index}`;
      return {
        id,
        type: 'info',
        title: formatActivityTitle(entry),
        description: formatActivityDetails(entry.details, getActorEmail(entry)),
        time: getRelativeTime(entry.timestamp),
        route: getRouteFromEntry(entry),
        unread: !readIds.includes(id)
      };
    });
  }, [auditEntries, readIds]);

  const unreadCount = notifications.filter((item) => item.unread).length;

  const markAsRead = (ids) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return [...next];
    });
  };

  const handleNotificationClick = (notification, onAfterNavigate) => {
    markAsRead([notification.id]);
    if (typeof onAfterNavigate === 'function') onAfterNavigate();
    navigate(notification.route || '/owner/dashboard');
  };

  const handleViewAllNotifications = (onAfterNavigate) => {
    markAsRead(notifications.map((item) => item.id));
    if (typeof onAfterNavigate === 'function') onAfterNavigate();
    navigate('/owner/sales/audit-log');
  };

  return {
    notifications,
    unreadCount,
    handleNotificationClick,
    handleViewAllNotifications
  };
};
