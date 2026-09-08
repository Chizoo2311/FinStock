import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Archive, Boxes, Building2, Calendar, ChevronRight, CircleDollarSign, LogIn, PackagePlus, Search, UserPlus, X } from 'lucide-react';
import './CSS/AuditLog.css';
import { auditLogAPI } from '../../services/api';
import SystemState, { LoadingSkeleton } from '../../components/SystemState';
import { getErrorMessage } from '../../utils/errorMessages';

const FETCH_LIMIT = 200;
const EMPTY_FILTERS = { actor: '', entity: '', action: '', days: '0' };
const DAY_OPTIONS = [['0', 'All time'], ['today', 'Today'], ['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];
const ENTITY_LABELS = { Security: 'Account', User: 'Users', Sale: 'Sales', Product: 'Products', ProductCategory: 'Products', CashBalance: 'Cash', CashOpeningBalance: 'Cash', CashAdjustment: 'Cash', CashReconciliation: 'Cash', StockMovement: 'Inventory', Settings: 'Company Settings', Supplier: 'Procurement', PurchaseOrder: 'Procurement', Receiving: 'Procurement' };
const ACTION_LABELS = { Create: 'Created record', Update: 'Updated record', Delete: 'Deleted record', Archive: 'Archived record', StatusUpdate: 'Changed status', sensitive_action: 'System activity', auth_login: 'Logged in', auth_logout: 'Logged out', auth_request_email_otp: 'Requested email OTP', auth_request_login_otp: 'Requested login OTP', auth_verify_login_otp: 'Verified login OTP', auth_verify_email_otp: 'Verified email OTP', auth_forgot_password: 'Requested password reset', auth_verify_otp: 'Verified OTP', auth_reset_password: 'Reset password' };
const DETAIL_LABELS = { sale_create: 'Recorded sale', cash_balance_update: 'Updated opening cash balance', opening_cash_create: 'Recorded opening cash', cash_adjustment_create: 'Recorded cash adjustment', cash_reconciliation_create: 'Confirmed cash count', product_create: 'Added product', product_update: 'Updated product', product_archive: 'Archived product', product_delete: 'Deleted product', product_category_create: 'Added product category', stock_movement_create: 'Updated stock', stock_movement_delete: 'Deleted stock movement', supplier_create: 'Added supplier', supplier_update: 'Updated supplier', supplier_status_update: 'Changed supplier status', supplier_delete: 'Deleted supplier', purchase_order_create: 'Created purchase order', purchase_order_update: 'Updated purchase order', purchase_order_delete: 'Deleted purchase order', receiving_create: 'Recorded receiving', settings_update: 'Changed company information' };

const parseDetails = (value) => { if (!value || typeof value !== 'string') return value || null; try { return JSON.parse(value); } catch { return value; } };
const startCase = (value) => String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (char) => char.toUpperCase());
const entityLabel = (value) => ENTITY_LABELS[value] || startCase(value || 'Unknown');
const actionLabel = (entry) => DETAIL_LABELS[parseDetails(entry.details)?.detail] || ACTION_LABELS[entry.action] || startCase(entry.action || 'Activity');
const primaryRecord = (parsed) => parsed && typeof parsed === 'object' ? parsed.product || parsed.user || parsed.sale || parsed.category || parsed.adjustment || parsed.openingCash || parsed.balance || parsed.movement || parsed.supplier || parsed.purchaseOrder || parsed.receiving : null;
const recordLabel = (entry) => {
  const parsed = parseDetails(entry.details);
  const record = primaryRecord(parsed);
  const linkedProduct = record?.product && typeof record.product === 'object' ? record.product : null;
  return record?.name || record?.fullName || record?.customerName || record?.sku || record?.receiptNumber || record?.transactionId || record?.transactionNumber || record?.reference || linkedProduct?.name || linkedProduct?.sku || parsed?.meta?.name || parsed?.meta?.sku || parsed?.meta?.categoryName || parsed?.meta?.transactionId || entry.actor || entry.actorId || 'System record';
};
const activityKey = (entry) => parseDetails(entry.details)?.detail || entry.action || 'activity';
const activityTone = (entry) => {
  const key = activityKey(entry);
  if (/delete|archive|deactiv|remove/i.test(key)) return 'warning';
  if (/create|add|sale|receiv/i.test(key)) return 'success';
  if (/update|status|stock|settings/i.test(key)) return 'info';
  return 'neutral';
};
const ActivityIcon = ({ entry }) => {
  const key = activityKey(entry);
  if (/login|logout|auth/i.test(key)) return <LogIn size={13} />;
  if (/sale|cash/i.test(key)) return <CircleDollarSign size={13} />;
  if (/stock|movement/i.test(key)) return <Boxes size={13} />;
  if (/user/i.test(key)) return <UserPlus size={13} />;
  if (/archive|delete/i.test(key)) return <Archive size={13} />;
  if (/settings/i.test(key)) return <Building2 size={13} />;
  return <PackagePlus size={13} />;
};
const activitySummary = (entry) => {
  const action = actionLabel(entry);
  const record = recordLabel(entry);
  if (/login|logout/i.test(activityKey(entry))) return `${action} for ${record}.`;
  return `${action}${record && record !== 'System record' ? `: ${record}` : ''}.`;
};
const initials = (value) => String(value || 'System').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
const dateParts = (timestamp) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return { day: 'Unknown', time: '' };
  const today = new Date(); const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const day = date.toDateString() === today.toDateString() ? 'Today' : date.toDateString() === yesterday.toDateString() ? 'Yesterday' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return { day, time: date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) };
};
const detailRows = (entry) => {
  const parsed = parseDetails(entry.details); const record = primaryRecord(parsed);
  const rows = [['Performed by', entry.actor || entry.actorId || 'Unknown'], ['Affected record', recordLabel(entry)], ['Date & time', new Date(entry.timestamp).toLocaleString()], ['What happened', activitySummary(entry)]];
  if (record?.sku) rows.push(['SKU', record.sku]);
  if (record?.status) rows.push(['Status', record.status]);
  if (record?.total !== undefined) rows.push(['Total', `₱${Number(record.total || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`]);
  if (parsed?.meta?.amount !== undefined) rows.push(['Amount', `₱${Number(parsed.meta.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`]);
  return { rows, parsed };
};

const AuditLog = () => {
  const [entries, setEntries] = useState([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(''); const [viewEntry, setViewEntry] = useState(null); const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [search, setSearch] = useState(''); const [options, setOptions] = useState({ entities: [], actions: [], actors: [] });

  const loadEntries = useCallback(async (activeFilters, query = '') => {
    try {
      setLoading(true); setLoadError('');
      const params = { page: 1, limit: FETCH_LIMIT };
      if (activeFilters.entity) params.entity = activeFilters.entity;
      if (activeFilters.action) params.action = activeFilters.action;
      if (activeFilters.actor) params.actor = activeFilters.actor;
      if (query.trim()) params.q = query.trim();
      if (activeFilters.days === 'today') { const now = new Date(); params.startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(); params.endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(); }
      else if (activeFilters.days !== '0') params.days = activeFilters.days;
      const first = await auditLogAPI.getEntries(params); const all = [...(first.entries || [])]; const count = first.total || all.length;
      for (let page = 2; page <= Math.ceil(count / FETCH_LIMIT); page += 1) { const response = await auditLogAPI.getEntries({ ...params, page }); all.push(...(response.entries || [])); }
      setEntries(all); setTotal(count);
    } catch (error) { console.error('Failed to load system activity', error); setLoadError(getErrorMessage(error, 'System activity could not be loaded. Check your connection and try again.')); setEntries([]); setTotal(0); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { auditLogAPI.getFilterOptions().then((data) => setOptions({ entities: data.entities || [], actions: data.actions || [], actors: data.actors || [] })).catch(() => setOptions({ entities: [], actions: [], actors: [] })); }, []);
  useEffect(() => { const timer = setTimeout(() => loadEntries(filters, search), 250); return () => clearTimeout(timer); }, [filters, search, loadEntries]);
  const details = useMemo(() => viewEntry ? detailRows(viewEntry) : null, [viewEntry]);
  const updateFilter = (field, value) => setFilters((current) => ({ ...current, [field]: value }));

  const filtersActive = Boolean(search.trim() || filters.actor || filters.entity || filters.action || filters.days !== '0');
  const resetFilters = () => { setSearch(''); setFilters(EMPTY_FILTERS); };

  return <div className="audit-log-page">
    <section className="audit-history-card">
      <header className="audit-history-header">
        <div className="audit-history-title"><h2>Activity history</h2><span>{entries.length} of {total} records</span></div>
        <div className="audit-filter-grid">
          <label className="audit-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by person, record or detail..." /></label>
          <select value={filters.actor} onChange={(event) => updateFilter('actor', event.target.value)} aria-label="Filter by user"><option value="">All users</option>{options.actors.map((item) => { const value = item.actor || item.actorId; return <option key={`${item.actor}-${item.actorId}`} value={value}>{value}</option>; })}</select>
          <select value={filters.entity} onChange={(event) => updateFilter('entity', event.target.value)} aria-label="Filter by module"><option value="">All modules</option>{options.entities.map((item) => <option key={item} value={item}>{entityLabel(item)}</option>)}</select>
          <select value={filters.action} onChange={(event) => updateFilter('action', event.target.value)} aria-label="Filter by activity"><option value="">All activities</option>{options.actions.map((item) => <option key={item} value={item}>{ACTION_LABELS[item] || startCase(item)}</option>)}</select>
          <label className="audit-time-filter"><Calendar size={16} /><select value={filters.days} onChange={(event) => updateFilter('days', event.target.value)} aria-label="Filter by time">{DAY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
      </header>
      {loading ? <LoadingSkeleton rows={7} label="Loading activity history" /> : loadError ? <SystemState state="error" compact title="Activity history could not be loaded" message={loadError} actionLabel="Retry" onAction={() => loadEntries(filters, search)} /> : entries.length === 0 ? <SystemState state="empty" compact icon={Activity} title={filtersActive ? 'No activity matches these filters' : 'No recorded activity yet'} message={filtersActive ? 'Reset the filters or choose a wider time period.' : 'Audited system actions will appear here after they occur.'} actionLabel={filtersActive ? 'Reset filters' : undefined} onAction={filtersActive ? resetFilters : undefined} actionIcon={X} /> : <div className="audit-table-wrapper"><table className="audit-transactions-table"><thead><tr><th>Date &amp; Time</th><th>User</th><th>Activity</th><th>Module</th><th>Affected Record</th><th>Details</th></tr></thead><tbody>{entries.map((entry) => { const date = dateParts(entry.timestamp); const actor = entry.actor || entry.actorId || 'Unknown'; const secondary = entry.actorId && entry.actorId !== entry.actor ? entry.actorId : ''; return <tr key={entry.id}><td><div className="audit-date"><strong>{date.day}</strong><span>{date.time}</span></div></td><td><div className="audit-user"><span className="audit-avatar">{initials(actor)}</span><div><strong>{actor}</strong>{secondary && <span>{secondary}</span>}</div></div></td><td><span className={`audit-activity-pill ${activityTone(entry)}`}><ActivityIcon entry={entry} />{actionLabel(entry)}</span></td><td><span className={`audit-module-pill module-${String(entry.entity).toLowerCase()}`}>{entityLabel(entry.entity)}</span></td><td className="audit-record">{recordLabel(entry)}</td><td><button className="audit-view-btn" onClick={() => setViewEntry(entry)}>View <ChevronRight size={16} /></button></td></tr>; })}</tbody></table></div>}
    </section>
    {viewEntry && <div className="audit-modal-backdrop" onClick={() => setViewEntry(null)}><div className="audit-modal" onClick={(event) => event.stopPropagation()}><div className="audit-modal-header"><div><h3>{actionLabel(viewEntry)}</h3><p>{entityLabel(viewEntry.entity)} · {dateParts(viewEntry.timestamp).day} at {dateParts(viewEntry.timestamp).time}</p></div><button className="audit-modal-close" onClick={() => setViewEntry(null)} title="Close"><X size={18} /></button></div><div className="audit-modal-body">{details.rows.map(([label, value]) => <div className="audit-modal-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></div></div>}
  </div>;
};

export default AuditLog;
