import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, X, ShieldCheck, ChevronDown, Calendar } from 'lucide-react';
import './CSS/AuditLog.css';
import { auditLogAPI } from '../../services/api';

const PAGE_SIZE = 10;

const EMPTY_FILTERS = {
  entity: '',
  action: '',
  days: '0'
};

const DAY_FILTER_OPTIONS = [
  { label: 'All Time', value: '0' },
  { label: 'Today', value: 'today' },
  { label: 'Last 1 Day', value: '1' },
  { label: 'Last 7 Days', value: '7' },
  { label: 'Last 30 Days', value: '30' },
  { label: 'Last 90 Days', value: '90' }
];

const FRIENDLY_ENTITY_LABELS = {
  Security: 'Security',
  User: 'Staff User',
  Sale: 'Sale',
  Product: 'Product',
  ProductCategory: 'Product Category',
  CashBalance: 'Cash Balance',
  CashAdjustment: 'Cash Adjustment',
  StockMovement: 'Stock Movement',
  Settings: 'Settings',
  Supplier: 'Supplier'
};

const FRIENDLY_ACTION_LABELS = {
  Create: 'Created',
  Update: 'Updated',
  Delete: 'Deleted',
  Archive: 'Archived',
  StatusUpdate: 'Status Updated',
  ReturnRequested: 'Return Requested',
  ReturnApproved: 'Return Approved',
  Return: 'Return Completed',
  sensitive_action: 'Sensitive Activity',
  auth_login: 'Login Activity',
  auth_request_email_otp: 'Email OTP Request',
  auth_request_login_otp: 'Login OTP Request',
  auth_verify_login_otp: 'Login OTP Verification',
  auth_verify_email_otp: 'Email OTP Verification',
  auth_forgot_password: 'Forgot Password Request',
  auth_verify_otp: 'OTP Verification',
  auth_reset_password: 'Password Reset'
};

const SECURITY_DETAIL_LABELS = {
  sale_create: 'A sale was created.',
  sale_return: 'A sale return was completed.',
  cash_balance_update: 'The opening cash balance was updated.',
  cash_adjustment_create: 'A manual cash adjustment was created.',
  product_create: 'A product was created.',
  product_update: 'A product was updated.',
  product_archive: 'A product was archived.',
  product_delete: 'A product was deleted.',
  product_category_create: 'A product category was created.',
  stock_movement_create: 'A stock movement was created.',
  stock_movement_delete: 'A stock movement was deleted.',
  supplier_create: 'A supplier was created.',
  supplier_update: 'A supplier was updated.',
  supplier_status_update: 'A supplier status was updated.',
  supplier_delete: 'A supplier was deleted.',
  purchase_order_create: 'A purchase order was created.',
  purchase_order_update: 'A purchase order was updated.',
  purchase_order_delete: 'A purchase order was deleted.',
  receiving_create: 'A receiving record was created.',
  settings_update: 'System settings were updated.'
};

const tryParseJson = (value) => {
  if (!value || typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const startCase = (value) => String(value || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, (char) => char.toUpperCase());

const getEntityLabel = (entity) => FRIENDLY_ENTITY_LABELS[entity] || startCase(entity || 'Unknown');
const getActionLabel = (action) => FRIENDLY_ACTION_LABELS[action] || startCase(action || 'Unknown');

const getRecordName = (record) => {
  if (!record || typeof record !== 'object') return '';
  return record.name
    || record.fullName
    || record.customerName
    || record.email
    || record.ownerEmailAddress
    || record.sku
    || record._id
    || '';
};

const summarizeSecurityDetails = (details) => {
  if (!details || typeof details !== 'object') {
    return 'Important business data was changed.';
  }
  return SECURITY_DETAIL_LABELS[details.detail] || 'Important business data was changed.';
};

const summarizeEntry = (entry) => {
  const parsed = tryParseJson(entry.details);

  if (entry.entity === 'Security') {
    return summarizeSecurityDetails(parsed);
  }

  if (parsed && typeof parsed === 'object') {
    const primaryRecord = parsed.product || parsed.user || parsed.sale || parsed.category || parsed.adjustment || parsed.balance;
    const recordName = getRecordName(primaryRecord);
    if (entry.action === 'Create' && recordName) return `${getEntityLabel(entry.entity)} "${recordName}" was created.`;
    if (entry.action === 'Update' && recordName) return `${getEntityLabel(entry.entity)} "${recordName}" was updated.`;
    if (entry.action === 'Delete' && recordName) return `${getEntityLabel(entry.entity)} "${recordName}" was deleted.`;
    if (entry.action === 'Archive' && recordName) return `${getEntityLabel(entry.entity)} "${recordName}" was archived.`;
    if (entry.action === 'StatusUpdate' && recordName) return `${getEntityLabel(entry.entity)} "${recordName}" status was changed.`;
  }

  return `${getActionLabel(entry.action)} ${getEntityLabel(entry.entity).toLowerCase()}.`;
};

const buildDetailRows = (entry) => {
  const parsed = tryParseJson(entry.details);
  const rows = [
    { label: 'Entity', value: getEntityLabel(entry.entity) },
    { label: 'Action', value: getActionLabel(entry.action) },
    { label: 'Actor', value: entry.actor || entry.actorId || 'Unknown' },
    { label: 'Timestamp', value: entry.timestamp },
    { label: 'Summary', value: summarizeEntry(entry) }
  ];

  if (!parsed || typeof parsed !== 'object') {
    if (typeof parsed === 'string' && parsed.trim()) {
      rows.push({ label: 'Details', value: parsed });
    }
    return { rows, parsed: null };
  }

  if (entry.entity === 'Security') {
    if (parsed.meta?.sku) rows.push({ label: 'SKU', value: parsed.meta.sku });
    if (parsed.meta?.categoryName) rows.push({ label: 'Category', value: parsed.meta.categoryName });
    if (parsed.meta?.amount !== undefined) rows.push({ label: 'Amount', value: `₱${Number(parsed.meta.amount || 0).toFixed(2)}` });
    if (parsed.meta?.openingBalance !== undefined) rows.push({ label: 'Opening Balance', value: `₱${Number(parsed.meta.openingBalance || 0).toFixed(2)}` });
    return { rows, parsed: null };
  }

  const primaryRecord = parsed.product || parsed.user || parsed.sale || parsed.category || parsed.adjustment || parsed.balance;
  if (primaryRecord && typeof primaryRecord === 'object') {
    const recordName = getRecordName(primaryRecord);
    if (recordName) rows.push({ label: 'Record', value: recordName });
    if (primaryRecord._id) rows.push({ label: 'Record ID', value: primaryRecord._id });
    if (primaryRecord.sku) rows.push({ label: 'SKU', value: primaryRecord.sku });
    if (primaryRecord.status) rows.push({ label: 'Status', value: primaryRecord.status });
    if (primaryRecord.role) rows.push({ label: 'Role', value: primaryRecord.role });
    if (primaryRecord.total !== undefined) rows.push({ label: 'Total', value: `₱${Number(primaryRecord.total || 0).toFixed(2)}` });
    if (primaryRecord.openingBalance !== undefined) rows.push({ label: 'Opening Balance', value: `₱${Number(primaryRecord.openingBalance || 0).toFixed(2)}` });
    if (primaryRecord.stock !== undefined) rows.push({ label: 'Stock', value: String(primaryRecord.stock) });
  }

  if (parsed.isActive !== undefined) {
    rows.push({ label: 'Active', value: parsed.isActive ? 'Yes' : 'No' });
  }

  return { rows, parsed: null };
};

const AuditLog = () => {
  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [viewEntry, setViewEntry] = useState(null);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [entityOptions, setEntityOptions] = useState([]);
  const [actionOptions, setActionOptions] = useState([]);
  const [showEntityDropdown, setShowEntityDropdown] = useState(false);
  const [showActionDropdown, setShowActionDropdown] = useState(false);
  const [showDaysDropdown, setShowDaysDropdown] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const loadEntries = useCallback(async (nextPage, activeFilters) => {
    try {
      setLoading(true);
      setLoadError('');
      let filterParams = {
        page: nextPage,
        limit: PAGE_SIZE,
        ...(activeFilters.entity ? { entity: activeFilters.entity } : {}),
        ...(activeFilters.action ? { action: activeFilters.action } : {})
      };
      if (activeFilters.days === 'today') {
        // Calculate today's start and end
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        filterParams.startDate = start.toISOString();
        filterParams.endDate = end.toISOString();
      } else if (activeFilters.days !== '0') {
        filterParams.days = activeFilters.days;
      }
      const response = await auditLogAPI.getEntries(filterParams);
      setEntries(response.entries || []);
      setTotal(response.total || 0);
    } catch (error) {
      console.error('Failed to load audit log', error);
      setLoadError('Failed to load audit log.');
      setEntries([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPage(1);
    loadEntries(1, EMPTY_FILTERS);
  }, [loadEntries]);

  useEffect(() => {
    const loadFilterOptions = async () => {
      try {
        const response = await auditLogAPI.getFilterOptions();
        setEntityOptions(response.entities || []);
        setActionOptions(response.actions || []);
      } catch (error) {
        console.error('Failed to load audit filter options', error);
        setEntityOptions([]);
      setActionOptions([]);
      }
    };

    loadFilterOptions();
  }, []);

  useEffect(() => {
    const handleClickOutside = () => {
      setShowEntityDropdown(false);
      setShowActionDropdown(false);
      setShowDaysDropdown(false);
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleFilterChange = async (field, value) => {
    const nextFilters = {
      ...filters,
      [field]: value
    };
    setFilters(nextFilters);
    setPage(1);
    await loadEntries(1, nextFilters);
  };

  const mergedEntityOptions = useMemo(() => {
    const values = new Set(entityOptions);
    if (filters.entity) values.add(filters.entity);
    return Array.from(values).filter(Boolean).sort();
  }, [entityOptions, filters.entity]);

  const mergedActionOptions = useMemo(() => {
    const values = new Set(actionOptions);
    if (filters.action) values.add(filters.action);
    return Array.from(values).filter(Boolean).sort();
  }, [actionOptions, filters.action]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleString();
  };

  const goToPage = async (next) => {
    const safePage = Math.min(Math.max(next, 1), totalPages);
    setPage(safePage);
    await loadEntries(safePage, filters);
  };

  const pageStart = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const pageEnd = Math.min(page * PAGE_SIZE, total);
  const viewEntryDetails = useMemo(() => (viewEntry ? buildDetailRows(viewEntry) : null), [viewEntry]);

  return (
    <div className="audit-log-page">

      {loadError && <div className="audit-error">{loadError}</div>}

      <div className="audit-content">
        <div className="st-table-card">
          <div className="st-table-header">
            <div className="st-table-header-left">
              <h2 className="st-table-title">All Audit Entries</h2>
              <span className="st-table-count">{total}</span>
            </div>
            <div className="transactions-table-controls">
              <div className="filters-group">
                <div className="filter-dropdown-container" onClick={(e) => e.stopPropagation()}>
                  <button
                    className={`filter-dropdown-btn ${(filters.entity !== '' || showEntityDropdown) ? 'active' : ''}`}
                    onClick={() => {
                      setShowEntityDropdown(!showEntityDropdown);
                      setShowActionDropdown(false);
                      setShowDaysDropdown(false);
                    }}
                    aria-expanded={showEntityDropdown}
                  >
                    <span>{filters.entity ? getEntityLabel(filters.entity) : 'All Entities'}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showEntityDropdown && (
                    <div className="filter-dropdown-menu">
                      <button
                        className={`filter-dropdown-item ${filters.entity === '' ? 'active' : ''}`}
                        onClick={() => {
                          handleFilterChange('entity', '');
                          setShowEntityDropdown(false);
                        }}
                      >
                        <span>All Entities</span>
                        {filters.entity === '' ? <span className="checkmark">✓</span> : null}
                      </button>
                      {mergedEntityOptions.map((option) => (
                        <button
                          key={option}
                          className={`filter-dropdown-item ${filters.entity === option ? 'active' : ''}`}
                          onClick={() => {
                            handleFilterChange('entity', option);
                            setShowEntityDropdown(false);
                          }}
                        >
                          <span>{getEntityLabel(option)}</span>
                          {filters.entity === option ? <span className="checkmark">✓</span> : null}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="filter-dropdown-container" onClick={(e) => e.stopPropagation()}>
                  <button
                    className={`filter-dropdown-btn ${(filters.action !== '' || showActionDropdown) ? 'active' : ''}`}
                    onClick={() => {
                      setShowActionDropdown(!showActionDropdown);
                      setShowEntityDropdown(false);
                      setShowDaysDropdown(false);
                    }}
                    aria-expanded={showActionDropdown}
                  >
                    <span>{filters.action ? getActionLabel(filters.action) : 'All Actions'}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showActionDropdown && (
                    <div className="filter-dropdown-menu">
                      <button
                        className={`filter-dropdown-item ${filters.action === '' ? 'active' : ''}`}
                        onClick={() => {
                          handleFilterChange('action', '');
                          setShowActionDropdown(false);
                        }}
                      >
                        <span>All Actions</span>
                        {filters.action === '' ? <span className="checkmark">✓</span> : null}
                      </button>
                      {mergedActionOptions.map((option) => (
                        <button
                          key={option}
                          className={`filter-dropdown-item ${filters.action === option ? 'active' : ''}`}
                          onClick={() => {
                            handleFilterChange('action', option);
                            setShowActionDropdown(false);
                          }}
                        >
                          <span>{getActionLabel(option)}</span>
                          {filters.action === option ? <span className="checkmark">✓</span> : null}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="filter-dropdown-container" onClick={(e) => e.stopPropagation()}>
                  <button
                    className={`filter-dropdown-btn ${(filters.days !== '0' || showDaysDropdown) ? 'active' : ''}`}
                    onClick={() => {
                      setShowDaysDropdown(!showDaysDropdown);
                      setShowEntityDropdown(false);
                      setShowActionDropdown(false);
                    }}
                    aria-expanded={showDaysDropdown}
                  >
                    <Calendar size={16} />
                    <span>{DAY_FILTER_OPTIONS.find((option) => option.value === filters.days)?.label || 'All Time'}</span>
                    <ChevronDown size={16} className="chevron-icon" />
                  </button>
                  {showDaysDropdown && (
                    <div className="filter-dropdown-menu">
                      {DAY_FILTER_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          className={`filter-dropdown-item ${filters.days === option.value ? 'active' : ''}`}
                          onClick={() => {
                            handleFilterChange('days', option.value);
                            setShowDaysDropdown(false);
                          }}
                        >
                          <span>{option.label}</span>
                          {filters.days === option.value ? <span className="checkmark">✓</span> : null}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="audit-loading">Loading audit log...</div>
        ) : entries.length === 0 ? (
          <div className="audit-empty">
            <ShieldCheck size={32} />
            <div>No audit logs yet.</div>
          </div>
        ) : (
          <div className="transactions-table-wrapper audit-table-wrapper">
            <table className="transactions-table audit-transactions-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Entity</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <div className="date-time">
                        <span className="date">{new Date(entry.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span className="time">{new Date(entry.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
                      </div>
                    </td>
                    <td>
                      <span className="audit-entity-label">{getEntityLabel(entry.entity)}</span>
                    </td>
                    <td>
                      <div className="audit-action-label">{getActionLabel(entry.action)}</div>
                      <div className="audit-action-sub">{summarizeEntry(entry)}</div>
                    </td>
                    <td>
                      <span className="audit-actor">{entry.actor || entry.actorId || 'Unknown'}</span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="action-icon-btn action-icon-view"
                          onClick={() => setViewEntry(entry)}
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {entries.length > 0 && (
        <div className="st-pagination">
          <span className="st-pagination-info">
            Showing <strong>{pageStart}-{pageEnd}</strong> of <strong>{total}</strong>
          </span>
          <div className="st-pagination-controls">
            <button
              type="button"
              className="st-page-btn"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
            >
              <ChevronDown size={16} className="st-chevron-left" />
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
              Math.max(0, page - 3),
              Math.min(totalPages, page + 2)
            ).map((p) => (
              <button
                key={p}
                type="button"
                className={`st-page-num ${p === page ? 'active' : ''}`}
                onClick={() => goToPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              className="st-page-btn"
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
            >
              Next
              <ChevronDown size={16} className="st-chevron-right" />
            </button>
          </div>
        </div>
      )}

      {viewEntry && (
        <div className="audit-modal-backdrop" onClick={() => setViewEntry(null)}>
          <div className="audit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="audit-modal-header">
              <div>
                <h3>Audit Entry</h3>
                <div className="audit-modal-sub">
                  {getEntityLabel(viewEntry.entity)} • {getActionLabel(viewEntry.action)}
                </div>
              </div>
              <button className="modal-close-btn5" onClick={() => setViewEntry(null)} title="Close">
                <X size={20} />
              </button>
            </div>
            <div className="audit-modal-body">
              {viewEntryDetails?.rows.map((row) => (
                <div className="audit-modal-row" key={row.label}>
                  <span>{row.label}</span>
                  <span>{row.label === 'Timestamp' ? formatDate(row.value) : row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditLog;
