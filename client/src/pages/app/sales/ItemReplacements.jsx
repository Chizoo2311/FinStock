import ViewIcon from '../../../components/ViewIcon';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { useLocation, useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle, ChevronDown, Clock, Download, Plus, RotateCcw, Search } from 'lucide-react';
import '../../../styles/pages/AppLayout.css';
import '../../../styles/pages/ItemReplacements.css';
import { replacementAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import {
  ReplacementDetails,
  ReplacementWorkflow
} from './ReplacementWorkspace';
import SystemState, { LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { exportReportWithNotice } from '../../../utils/reportExport';

const DATE_FILTERS = [
  ['today', 'Today'],
  ['last-7', 'Last 7 Days'],
  ['last-30', 'Last 30 Days'],
  ['last-90', 'Last 90 Days'],
  ['this-year', 'This Year'],
  ['all', 'All Time']
];

const dateLabel = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const StatusBadge = ({ status }) => (
  <span className={`ir-status-badge ${String(status || '').toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>
);

const ItemReplacement = ({ setHeaderActions }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const handledDashboardActionRef = useRef('');
  const replacementRead = useCachedQuery('replacements', { limit: 100 }, () => replacementAPI.list({ limit: 100 }));
  const records = useMemo(() => replacementRead.data?.replacements || [], [replacementRead.data]);
  const stats = replacementRead.data?.stats || {};
  const loading = replacementRead.loading;
  const loadError = replacementRead.error;
  const load = replacementRead.reload;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  // Ten records at a time, like Transactions; See More adds ten, Show All shows the rest.
  const [visibleCount, setVisibleCount] = useState(10);
  const [dateFilter, setDateFilter] = useState('all');
  const [activeTab, setActiveTab] = useUrlTab('all-replacements', ['all-replacements', 'pending', 'approved', 'completed', 'new-request']);
  const [showWorkflow, setShowWorkflow] = useState(() => new URLSearchParams(location.search).get('tab') === 'new-request');
  const [selected, setSelected] = useState(null);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);

  useEffect(() => {
    if (location.state?.activeTab && !new URLSearchParams(location.search).has('tab')) setActiveTab(location.state.activeTab);
  }, [location.state?.activeTab, location.search, setActiveTab]);

  useEffect(() => {
    const quickAction = location.state?.quickAction;
    const actionKey = `${location.key}:${quickAction || ''}`;
    if (loading || quickAction !== 'new-replacement' || handledDashboardActionRef.current === actionKey) return;

    handledDashboardActionRef.current = actionKey;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Consume the dashboard command once after its data is ready.
    setShowWorkflow(true);

    const remainingState = { ...(location.state || {}) };
    delete remainingState.quickAction;
    const nextSearch = new URLSearchParams(location.search);
    nextSearch.set('tab', 'new-request');
    navigate(`${location.pathname}?${nextSearch}`, {
      replace: true,
      state: Object.keys(remainingState).length ? remainingState : null
    });
  }, [loading, location.key, location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    const replacementId = new URLSearchParams(location.search).get('replacement');
    if (!replacementId) return undefined;
    let mounted = true;
    if (!new URLSearchParams(location.search).has('tab')) setActiveTab('all-replacements');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Apply the linked record date scope.
    setDateFilter('all');
    replacementAPI.get(replacementId)
      .then((replacement) => { if (mounted) setSelected(replacement); })
      .catch((error) => notify.error(error.response?.data?.message || 'Unable to open this replacement.'));
    return () => { mounted = false; };
  }, [location.search, setActiveTab]);

  const inDateRange = useCallback((record) => {
    if (dateFilter === 'all') return true;
    const date = new Date(record.createdAt || 0);
    if (Number.isNaN(date.getTime())) return false;
    const now = new Date();
    const start = new Date(now);
    if (dateFilter === 'today') start.setHours(0, 0, 0, 0);
    if (dateFilter === 'last-7') start.setDate(now.getDate() - 6);
    if (dateFilter === 'last-30') start.setDate(now.getDate() - 29);
    if (dateFilter === 'last-90') start.setDate(now.getDate() - 89);
    if (dateFilter === 'this-year') start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    return date >= start && date <= now;
  }, [dateFilter]);

  const TAB_STATUS = { pending: 'Pending', approved: 'Approved', completed: 'Completed' };
  // Links and shortcuts may still ask for a status through ?tab=; the Status filter shows and changes it.
  const shownStatus = TAB_STATUS[activeTab] || statusFilter;
  const filtered = useMemo(() => records.filter((record) => {
    const query = search.trim().toLowerCase();
    const searchMatch = !query || [record.code, record.originalSale?.transactionNumber, record.originalSale?.customerLabel]
      .some((value) => String(value || '').toLowerCase().includes(query));
    const statusMatch = shownStatus === 'All Status' || record.status === shownStatus;
    return searchMatch && statusMatch && inDateRange(record);
  }), [inDateRange, records, search, shownStatus]);
  const visible = filtered.slice(0, visibleCount);
  // A new search, filter, tab or date range starts again from the first ten.
  const filterKey = `${search}|${shownStatus}|${filtered.length}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (lastFilterKey !== filterKey) { setLastFilterKey(filterKey); setVisibleCount(10); }

  const exportReport = useCallback(() => {
    if (!filtered.length) return notify.warning('There are no item replacements to export.');
    return exportReportWithNotice({
      filename: 'item-replacements',
      title: 'Item Replacements',
      details: [['Scope', 'The records shown on screen when exported, with the current search and filters']],
      columns: [
        { header: 'Replacement ID' }, { header: 'Original Transaction' }, { header: 'Date' }, { header: 'Customer' },
        { header: 'Items', type: 'number', total: true }, { header: 'Status' },
        { header: 'Price Difference (PHP)', type: 'money', total: true }
      ],
      rows: filtered.map((record) => [record.code, record.originalSale?.transactionNumber, dateLabel(record.createdAt), record.originalSale?.customerLabel, record.items.length, record.status, record.priceDifference]),
      note: 'A positive price difference was paid by the customer; a negative one was returned to the customer'
    }, `Exported ${filtered.length} item replacement${filtered.length === 1 ? '' : 's'}.`);
  }, [filtered]);

  const openDetails = async (record) => {
    try {
      setSelected(await replacementAPI.get(record._id));
    } catch (error) {
      notify.error(error.response?.data?.message || 'Unable to load replacement details.');
    }
  };
  const handleChanged = async (updated) => {
    setSelected(updated);
    await load();
  };
  const handleCreated = async () => {
    setShowWorkflow(false);
    setActiveTab('pending');
    await load();
  };
  const currentDateLabel = DATE_FILTERS.find(([value]) => value === dateFilter)?.[1] || 'All Dates';
  const statusOptions = ['All Status', 'Pending', 'Approved', 'Completed', 'Rejected'];

  useEffect(() => {
    if (!setHeaderActions) return undefined;
    setHeaderActions(<div className="sales-header-actions"><button type="button" className="export-report-btn sales-header-action owner-export-icon-btn" onClick={exportReport} aria-label="Export item replacements" title="Export item replacements"><Download size={18} /></button><button type="button" className="new-return-btn sales-header-action owner-header-primary" onClick={() => (setShowWorkflow(true), setActiveTab('new-request'))}><span className="owner-header-primary__icon" aria-hidden="true"><RotateCcw size={18} /></span><span className="owner-header-primary__label">New Replacement</span></button></div>);
    return () => setHeaderActions(null);
  }, [exportReport, setHeaderActions, setActiveTab]);

  if (loading) return <div className={`return-refund-container${showWorkflow && activeTab === 'new-request' ? ' is-creating-replacement' : ''}`}><LoadingSkeleton rows={7} label="Loading item replacements" /></div>;
  if (loadError && records.length === 0) {
    return <div className={`return-refund-container${showWorkflow && activeTab === 'new-request' ? ' is-creating-replacement' : ''}`}><SystemState state="error" title="Item replacements could not be loaded" message={loadError} actionLabel="Retry" onAction={load} /></div>;
  }

  return <div className={`return-refund-container${showWorkflow && activeTab === 'new-request' ? ' is-creating-replacement' : ''}`}>
    <div className="return-refund-content">
      {loadError && <SystemState state="error" compact title="Replacement records may be out of date" message={loadError} actionLabel="Retry" onAction={load} />}
      <div className="summary-stats-grid">
        <div className="dashboard-card secondary"><div className="stat-content-wrapper"><div className="stat-content"><div className="stat-label">Pending Replacements</div><div className="stat-value">{stats.Pending || 0}</div><div className="stat-description">Awaiting approval</div></div><div className="stat-icon icon-secondary"><Clock size={24} /></div></div></div>
        <div className="dashboard-card tertiary"><div className="stat-content-wrapper"><div className="stat-content"><div className="stat-label">Approved</div><div className="stat-value">{stats.Approved || 0}</div><div className="stat-description">Ready to fulfill</div></div><div className="stat-icon icon-tertiary"><CheckCircle size={24} /></div></div></div>
        <div className="dashboard-card quaternary"><div className="stat-content-wrapper"><div className="stat-content"><div className="stat-label">Completed</div><div className="stat-value">{stats.Completed || 0}</div><div className="stat-description">Inventory synchronized</div></div><div className="stat-icon icon-quaternary"><RotateCcw size={24} /></div></div></div>
      </div>

      <div className="tab-content">
        <div className="return-panel-header"><div className="return-panel-title-wrap"><RotateCcw size={20} /><h2 className="return-panel-title">Item Replacements</h2><span className="return-panel-count">{filtered.length}</span></div>{activeTab === 'all-replacements' && <div className="return-panel-actions"><div className="return-search-box"><Search size={19} className="return-search-icon" /><input className="return-search-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search replacement, transaction, or customer..." /></div><div className="filter-dropdown-container"><button type="button" className={`filter-dropdown-btn ${dateFilter !== 'all' || showDateDropdown ? 'active' : ''}`} onClick={() => { setShowDateDropdown((current) => !current); setShowStatusDropdown(false); }}><Calendar size={16} /><span>{currentDateLabel}</span><ChevronDown size={16} className="chevron-icon" /></button>{showDateDropdown && <div className="filter-dropdown-menu">{DATE_FILTERS.map(([value, label]) => <button type="button" key={value} className={`filter-dropdown-item ${dateFilter === value ? 'active' : ''}`} onClick={() => { setDateFilter(value); setShowDateDropdown(false); }}><span>{label}</span>{dateFilter === value && <span className="checkmark">✓</span>}</button>)}</div>}</div><div className="filter-dropdown-container"><button type="button" className={`filter-dropdown-btn ${statusFilter !== 'All Status' || showStatusDropdown ? 'active' : ''}`} onClick={() => { setShowStatusDropdown((current) => !current); setShowDateDropdown(false); }}><span>{statusFilter}</span><ChevronDown size={16} className="chevron-icon" /></button>{showStatusDropdown && <div className="filter-dropdown-menu">{statusOptions.map((status) => <button type="button" key={status} className={`filter-dropdown-item ${statusFilter === status ? 'active' : ''}`} onClick={() => { setStatusFilter(status); if (TAB_STATUS[activeTab]) setActiveTab('all-replacements'); setShowStatusDropdown(false); }}><span>{status}</span>{statusFilter === status && <span className="checkmark">✓</span>}</button>)}</div>}</div></div>}</div>
        {showWorkflow && <div className="return-toolbar"><div className="return-toolbar-tabs">{showWorkflow && <button type="button" className={`toolbar-tab-btn ${activeTab === 'new-request' ? 'active' : ''}`} onClick={() => setActiveTab('new-request')}>New request draft</button>}</div></div>}
        <div className="returns-table-v2-wrapper-v2"><table className="returns-table-v2"><thead><tr><th>REPLACEMENT ID</th><th>ORIGINAL TRANSACTION</th><th>DATE</th><th>CUSTOMER</th><th>ITEMS</th><th>FINANCIAL IMPACT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{filtered.length ? visible.map((record) => <tr key={record._id}><td><span className="return-id-v2">{record.code}</span></td><td>{record.originalSale?.transactionNumber}</td><td>{dateLabel(record.createdAt)}</td><td>{record.originalSale?.customerLabel || 'N/A'}</td><td><span className="items-count">{record.items.length} item{record.items.length === 1 ? '' : 's'}</span></td><td>{record.priceDifference > 0 ? `Customer pays ₱${record.priceDifference.toFixed(2)}` : record.priceDifference < 0 ? `Due to customer ₱${Math.abs(record.priceDifference).toFixed(2)}` : 'No price difference'}</td><td><StatusBadge status={record.status} /></td><td><button data-view-icon-only="true" className="action-icon-return-btn action-icon-return-view" type="button" onClick={() => openDetails(record)} aria-label={`View ${record.code}`}><ViewIcon /></button></td></tr>) : <TableStateRow colSpan={8} state="empty" icon={RotateCcw} title={records.length ? 'No replacements match this view' : 'No replacement requests yet'} message={records.length ? 'Clear the search, date, and status filters to see all requests.' : 'Start a replacement when a customer presents an eligible original transaction.'} actionLabel={records.length ? 'Clear filters' : 'New replacement'} onAction={records.length ? () => { setSearch(''); setStatusFilter('All Status'); setDateFilter('all'); setActiveTab('all-replacements'); } : () => (setShowWorkflow(true), setActiveTab('new-request'))} actionIcon={records.length ? RotateCcw : Plus} />}</tbody></table></div>
        {filtered.length > 0 && <div className="st-pagination"><span className="st-pagination-info">Showing {visible.length} of {filtered.length} replacement{filtered.length === 1 ? '' : 's'}</span>{visible.length < filtered.length && <div className="st-pagination-controls"><button type="button" className="st-page-btn" onClick={() => setVisibleCount((count) => count + 10)}>See More</button><button type="button" className="st-page-btn" onClick={() => setVisibleCount(filtered.length)}>Show All</button></div>}</div>}
      </div>
    </div>
    {showWorkflow && <div hidden={activeTab !== 'new-request'}><ReplacementWorkflow onClose={() => { setShowWorkflow(false); setActiveTab('all-replacements'); }} onCreated={handleCreated} /></div>}
    {selected && <ReplacementDetails replacement={selected} onClose={() => setSelected(null)} onChanged={handleChanged} />}
  </div>;
};

export default ItemReplacement;
