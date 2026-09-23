import { createPortal } from 'react-dom';
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowDownLeft, ArrowRight, ArrowUpRight, Banknote, BarChart3,
  CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CircleDollarSign, Download, Info, Landmark,
  ReceiptText, Scale, Search, ShoppingCart, SlidersHorizontal,
  UserRound, UsersRound, WalletCards, X
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { useLocation, useNavigate } from 'react-router-dom';
import '../CSS/PaymentsCash.css';
import { cashAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import SystemState, { LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import { createRequestKey, getErrorMessage } from '../../../utils/errorMessages';
import { csvRows } from '../../../utils/csvExport';

const LIMIT = 99999999;
const PAGE_SIZE = 10;
const PRESETS = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last-7', 'Last 7 Days'],
  ['this-month', 'This Month'],
  ['last-month', 'Last Month']
];
const IN_REASONS = ['Additional cash for change', 'Additional float', 'Shortage correction', 'Other'];
const OUT_REASONS = ['Petty cash', 'Cash withdrawal', 'Bank deposit', 'Store expense', 'Overage correction', 'Other'];
const peso = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signedPeso = (value, showPlus = false) => {
  const amount = Number(value || 0);
  return `${amount < 0 ? '-' : showPlus && amount > 0 ? '+' : ''}${peso(Math.abs(amount))}`;
};
const dateTime = (value, timeZone = 'Asia/Manila') => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-PH', { timeZone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Not recorded';
};
const dateLabel = (value) => {
  const date = value ? new Date(`${value}T12:00:00`) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Selected period';
};
const adjustmentCode = (id) => `ADJ-${String(id || '').slice(-8).toUpperCase() || '00000000'}`;
const newRequestId = () => globalThis.crypto?.randomUUID?.() || `cash-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const runOnActivationKey = (event, action) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
};

const reconciliationCopy = (record) => {
  if (record?.lateOfflineSalesCount) return {
    tone: 'short', label: 'Needs review',
    detail: `${record.lateOfflineSalesCount} offline sales totaling ${peso(record.lateOfflineSalesTotal)} synced after this count. Original count values are retained; review the updated cash ledger.`
  };
  if (!record) return { label: 'Not reconciled', detail: 'No physical cash count recorded today.', tone: 'pending' };
  if (record.status === 'balanced') return { label: 'Balanced', detail: 'The physical count matches the expected drawer cash.', tone: 'balanced' };
  const amount = peso(Math.abs(record.difference));
  return record.status === 'short'
    ? { label: `Short by ${amount}`, detail: 'The physical count is below the expected amount.', tone: 'short' }
    : { label: `Over by ${amount}`, detail: 'The physical count is above the expected amount.', tone: 'over' };
};

const SectionTitle = ({ icon, title, subtitle }) => (
  <div className="pc-section-title">
    <span>{createElement(icon, { size: 18 })}</span>
    <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
  </div>
);

const QuickFilters = ({ value, onChange }) => (
  <div className="pc-quick-filters" aria-label="Quick period filters">
    <span>Quick filter:</span>
    <div className="pc-quick-options">
      {PRESETS.map(([key, label]) => (
        <span key={key} className={`pc-quick-option${value === key ? ' active' : ''}`} role="button" tabIndex={0} aria-pressed={value === key} onClick={() => onChange(key)} onKeyDown={(event) => runOnActivationKey(event, () => onChange(key))}>{label}</span>
      ))}
    </div>
  </div>
);

const Pager = ({ count, page, onChange, pageSize = PAGE_SIZE }) => {
  const total = Math.max(1, Math.ceil(count / pageSize));
  if (!count) return null;
  const first = Math.min(Math.max(1, page - 1), Math.max(1, total - 3));
  const visible = Array.from({ length: Math.min(total, 4) }, (_, index) => first + index);
  return (
    <div className="pc-pager" aria-label="Table pagination">
      <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></button>
      {visible.map((number) => <button type="button" key={number} className={page === number ? 'active' : ''} onClick={() => onChange(number)}>{number}</button>)}
      <button type="button" aria-label="Next page" disabled={page >= total} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></button>
    </div>
  );
};

const StatCard = ({ icon, label, value, helper, tone = 'blue', accent = false, action }) => (
  <article className={`pc-stat-card ${accent ? 'accent' : ''}`}>
    <span className={`pc-stat-icon ${tone}`}>{createElement(icon, { size: 20 })}</span>
    <div className="pc-stat-copy"><span>{label}</span><strong>{value}</strong><small>{helper}</small></div>
    {action}
  </article>
);

const DrawerBreakdown = ({ current, compact = false }) => (
  <section className={`pcm-drawer-card ${compact ? 'compact' : ''}`}>
    <SectionTitle icon={WalletCards} title="Current Drawer Position" />
    <strong className="pcm-drawer-total">{peso(current?.currentCashBalance)}</strong>
    <p>System-calculated cash based on the latest opening amount and recorded drawer activity.</p>
    <dl>
      <div><dt>Opening cash</dt><dd>{current?.hasOpeningCash ? peso(current?.openingBalance?.amount) : 'Not set'}</dd></div>
      <div><dt>Completed cash sales</dt><dd className="pc-positive">+{peso(current?.cashSalesReceived)}</dd></div>
      <div><dt>Exchange payments</dt><dd className="pc-positive">+{peso(current?.exchangeCashPayments)}</dd></div>
      <div><dt>Manual cash in</dt><dd className="pc-positive">+{peso(current?.cashAdjustmentsIn)}</dd></div>
      <div><dt>Exchange refunds</dt><dd className="pc-negative">-{peso(current?.exchangeCashRefunds)}</dd></div>
      <div><dt>Manual cash out</dt><dd className="pc-negative">-{peso(current?.cashAdjustmentsOut)}</dd></div>
    </dl>
  </section>
);

const ReasonPicker = ({ value, options, onChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({});
  const choose = (reason) => {
    onChange(reason);
    setOpen(false);
    triggerRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const positionMenu = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const upward = below < 240 && above > below;
      const maxHeight = Math.max(0, Math.min(240, upward ? above : below));
      const width = Math.min(rect.width, window.innerWidth - 16);
      setMenuStyle({ position: 'fixed', width, maxHeight,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        top: upward ? 'auto' : rect.bottom + 6,
        bottom: upward ? window.innerHeight - rect.top + 6 : 'auto', right: 'auto' });
    };
    positionMenu();
    document.addEventListener('pointerdown', closeOutside);
    const reposition = (event) => {
      if (!menuRef.current?.contains(event.target)) positionMenu();
    };
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', reposition, true);
    menuRef.current?.querySelector('[aria-selected="true"], [role="option"]')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);
  return (
    <div ref={rootRef} className="pcm-field pcm-reason-field" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget) && !menuRef.current?.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }}>
      <span id="cash-reason-label">Reason <b>*</b></span>
      <button ref={triggerRef} type="button" className={`pcm-reason-trigger${open ? ' active' : ''}`}
        aria-labelledby="cash-reason-label cash-reason-value" aria-haspopup="listbox"
        aria-expanded={open} aria-controls={open ? 'cash-reason-options' : undefined}
        onClick={() => setOpen(!open)} onKeyDown={(event) => {
          if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true); }
        }}>
        <span id="cash-reason-value">{value || 'Select reason...'}</span><ChevronDown size={16}/>
      </button>
      {open && createPortal(<div ref={menuRef} style={menuStyle} onMouseDown={(event) => event.stopPropagation()} id="cash-reason-options" className="pcm-reason-menu pcm-reason-portal" role="listbox" aria-labelledby="cash-reason-label" onKeyDown={(event) => {
        const items = [...event.currentTarget.querySelectorAll('[role="option"]')];
        const index = items.indexOf(document.activeElement);
        const next = event.key === 'ArrowDown' ? (index + 1) % items.length
          : event.key === 'ArrowUp' ? (index - 1 + items.length) % items.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
        if (next !== null) { event.preventDefault(); items[next].focus(); }
      }}>
        {options.map((reason) => <button key={reason} type="button" role="option"
          aria-selected={value === reason} className={`pcm-reason-option${value === reason ? ' active' : ''}`}
          onClick={() => choose(reason)}>
          <span className="pcm-reason-check">{value === reason ? '✓' : ''}</span><span>{reason}</span>
        </button>)}
      </div>, document.body)}
    </div>
  );
};

const Payments = ({ setHeaderActions }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  // The debounced filter-change load and the 60s/focus poll can overlap; this
  // guards against the older of the two resolving second and overwriting
  // newer data (see load() below).
  const loadRequestRef = useRef(0);
  const handledDashboardActionRef = useRef('');
  const [tab, setTab] = useState('ledger');
  const [preset, setPreset] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [activityType, setActivityType] = useState('all');
  const [adjustmentType, setAdjustmentType] = useState('all');
  const [pages, setPages] = useState({ ledger: 1, sales: 1, adjustments: 1 });
  const [reconciliations, setReconciliations] = useState([]);
  const [todayReconciliation, setTodayReconciliation] = useState(null);
  const [focusedReconciliationId, setFocusedReconciliationId] = useState('');
  const [dialog, setDialog] = useState(null);
  const { processing: saving, run: runSave } = useAsyncAction();
  const [openingAmount, setOpeningAmount] = useState('');
  const openingRequestKey = useRef(null);
  const reconciliationRequestKey = useRef(null);
  const [openingRemarks, setOpeningRemarks] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [reconciliationNotes, setReconciliationNotes] = useState('');
  const [adjustmentStep, setAdjustmentStep] = useState(1);
  const [adjustment, setAdjustment] = useState({
    type: 'add', amount: '', reason: '', remarks: '', clientRequestId: ''
  });

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const requestedTab = query.get('tab');
    const adjustmentId = query.get('adjustment');
    const requestedSearch = query.get('search');
    const openingDate = query.get('opening');
    const reconciliationId = query.get('reconciliation');
    const recordDate = query.get('date') || openingDate;
    if (['ledger', 'sales', 'adjustments'].includes(requestedTab)) setTab(requestedTab);
    if (adjustmentId) {
      const adjustmentReference = `ADJ-${adjustmentId.slice(-8).toUpperCase()}`;
      setTab('adjustments');
      setSearchInput(adjustmentReference);
      setSearch(adjustmentReference);
    } else if (requestedSearch) {
      setSearchInput(requestedSearch);
      setSearch(requestedSearch);
    }
    if (recordDate) {
      setStartDate(recordDate);
      setEndDate(recordDate);
    }
    setFocusedReconciliationId(reconciliationId || '');
    if (reconciliationId) {
      setTab('ledger');
    }
    if (openingDate) {
      setTab('ledger');
    }
  }, [location.search]);

  const params = useMemo(() => ({
    preset,
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(search ? { search } : {}),
    ...(tab === 'ledger' && activityType !== 'all' ? { activityType } : {}),
    ...(tab === 'adjustments' && adjustmentType !== 'all' ? { adjustmentType } : {})
  }), [activityType, adjustmentType, endDate, preset, search, startDate, tab]);

  const periodParams = useMemo(() => ({ preset, ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}) }), [endDate, preset, startDate]);

  const load = useCallback(async (mode = 'initial') => {
    const requestId = ++loadRequestRef.current;
    try {
      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      setError('');
      const [data, history, today] = await Promise.all([
        cashAPI.getSummary(params),
        cashAPI.getReconciliations(periodParams),
        cashAPI.getReconciliations({ preset: 'today' })
      ]);
      // A later call (e.g. a poll tick firing while a filter-change load is
      // still in flight) may have already applied its own, newer result.
      if (requestId !== loadRequestRef.current) return;
      setSummary(data);
      setReconciliations(history);
      setTodayReconciliation(today[0] || null);
    } catch (requestError) {
      if (requestId !== loadRequestRef.current) return;
      setError(getErrorMessage(requestError, 'Payments & Cash records could not be loaded.'));
    } finally {
      // Not gated on requestId being current: this call is the only one of
      // its mode in flight to have set its own flag true (only 'initial' sets
      // loading, only 'refresh' sets refreshing), so it must be the one to
      // clear that flag even if a call of the OTHER mode resolved first and
      // became current. Gating on requestId here would let a same-page
      // version of the Dashboard bug happen: a 'refresh' tick racing ahead of
      // the page's own 'initial' load could leave `loading` stuck true and
      // the page pinned on its loading skeleton indefinitely.
      if (mode === 'initial') setLoading(false);
      if (mode === 'refresh') setRefreshing(false);
    }
  }, [params, periodParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => load(), 120);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const refreshVisibleData = () => {
      if (document.visibilityState === 'visible') load('refresh');
    };
    const timer = window.setInterval(refreshVisibleData, 60_000);
    window.addEventListener('focus', refreshVisibleData);
    document.addEventListener('visibilitychange', refreshVisibleData);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisibleData);
      document.removeEventListener('visibilitychange', refreshVisibleData);
    };
  }, [load]);

  useEffect(() => {
    setPages((state) => ({ ...state, [tab]: 1 }));
  }, [activityType, adjustmentType, endDate, preset, startDate, tab]);

  const filtersActive = Boolean(search || startDate || endDate) || preset !== 'today'
    || activityType !== 'all' || adjustmentType !== 'all';
  const clearCashFilters = () => {
    setSearchInput('');
    setSearch('');
    setStartDate('');
    setEndDate('');
    setPreset('today');
    setActivityType('all');
    setAdjustmentType('all');
  };

  const exportRows = useCallback((kind = 'ledger') => {
    const timeZone = summary?.timeZone;
    let headers;
    let rows;
    if (kind === 'sales') {
      headers = ['Date & Time', 'Transaction ID', 'Customer', 'Items', 'Total Amount', 'Cashier'];
      rows = (summary?.salesActivity || []).map((row) => [dateTime(row.dateTime, timeZone), row.transactionNo, row.customer, row.itemCount, row.saleTotal, row.processedBy]);
    } else if (kind === 'adjustments') {
      headers = ['Date & Time', 'Reference', 'Adjustment Type', 'Amount', 'Reason', 'Remarks', 'Adjusted By'];
      rows = (summary?.adjustmentHistory || []).map((row) => [dateTime(row.dateTime, timeZone), adjustmentCode(row.id), row.type, row.amount, row.reason, row.remarks, row.adjustedBy]);
    } else {
      headers = ['Date & Time', 'Reference', 'Activity', 'Description', 'Cash In', 'Cash Out', 'Running Balance', 'Recorded By'];
      rows = (summary?.cashLedger || []).map((row) => [dateTime(row.dateTime, timeZone), row.reference, row.type, row.description, row.cashIn || 0, row.cashOut || 0, row.runningBalance ?? 'Unavailable', row.recordedBy || '']);
    }
    if (!rows.length) return notify.warning(`There are no ${kind === 'ledger' ? 'ledger entries' : kind} to export.`);
    const blob = new Blob([csvRows([headers, ...rows])], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cash-${kind}-${summary?.period?.startDate || 'records'}-${summary?.period?.endDate || 'records'}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, [summary]);

  const hasOpeningCash = Boolean(summary?.currentPosition?.hasOpeningCash);

  const beginAdjustment = useCallback(() => {
    if (!hasOpeningCash) {
      notify.warning('Set today’s opening cash before recording a manual adjustment.');
      return;
    }
    setAdjustmentStep(1);
    setAdjustment({ type: 'add', amount: '', reason: '', remarks: '', clientRequestId: newRequestId() });
    setDialog('adjustment');
  }, [hasOpeningCash]);

  useEffect(() => {
    if (!setHeaderActions) return undefined;
    setHeaderActions(
      <div className="pc-header-actions">
        <button
          type="button"
          className="pc-header-secondary owner-export-icon-btn"
          onClick={() => exportRows('ledger')}
          aria-label="Export cash ledger"
          title="Export cash ledger"
        ><Download size={18} /></button>
        <button
          type="button"
          className="pc-header-primary owner-header-primary"
          onClick={beginAdjustment}
          disabled={!hasOpeningCash}
          title={hasOpeningCash ? 'Adjust cash' : 'Set opening cash first'}
        ><span className="owner-header-primary__icon" aria-hidden="true"><WalletCards size={18} /></span><span className="owner-header-primary__label">Adjust Cash</span></button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [beginAdjustment, exportRows, hasOpeningCash, setHeaderActions]);

  const applyQuickFilter = (value) => {
    setPreset(value);
    setStartDate('');
    setEndDate('');
    setPages({ ledger: 1, sales: 1, adjustments: 1 });
  };
  const clearFilters = () => {
    setPreset('today');
    setStartDate('');
    setEndDate('');
    setSearchInput('');
    setSearch('');
    setActivityType('all');
    setAdjustmentType('all');
    setPages({ ledger: 1, sales: 1, adjustments: 1 });
  };
  const submitFilters = (event) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPages({ ledger: 1, sales: 1, adjustments: 1 });
  };
  const current = summary?.currentPosition;
  const period = summary?.periodSummary;
  const analytics = summary?.salesAnalytics || {};
  const adjustmentAnalytics = summary?.adjustmentAnalytics || {};
  const timeZone = summary?.timeZone || 'Asia/Manila';
  const periodText = summary?.period ? `${dateLabel(summary.period.startDate)} - ${dateLabel(summary.period.endDate)}` : 'Selected period';
  const currentPage = pages[tab] || 1;
  const setPage = (value) => setPages((state) => ({ ...state, [tab]: value }));
  const pageRows = (rows) => rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const reasons = adjustment.type === 'remove' ? OUT_REASONS : IN_REASONS;
  const actualNumber = actualCash === '' ? null : Number(actualCash);
  const difference = actualNumber === null || !Number.isFinite(actualNumber) ? null : actualNumber - Number(current?.currentCashBalance || 0);
  const reconState = reconciliationCopy(todayReconciliation);

  useEffect(() => {
    const quickAction = location.state?.quickAction;
    const actionKey = `${location.key}:${quickAction || ''}`;
    if (
      loading
      || !summary
      || !['opening-cash', 'reconcile-cash'].includes(quickAction)
      || handledDashboardActionRef.current === actionKey
    ) return;

    handledDashboardActionRef.current = actionKey;
    setTab('ledger');
    if (quickAction === 'opening-cash' && !current?.hasOpeningCash) {
      setOpeningAmount('');
      setOpeningRemarks('');
      setDialog('opening');
    }
    if (quickAction === 'reconcile-cash' && current?.hasOpeningCash && !todayReconciliation) {
      setActualCash('');
      setReconciliationNotes('');
      setDialog('reconcile');
    }

    const remainingState = { ...(location.state || {}) };
    delete remainingState.quickAction;
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: Object.keys(remainingState).length ? remainingState : null
    });
  }, [current?.hasOpeningCash, loading, location.key, location.pathname, location.search, location.state, navigate, summary, todayReconciliation]);

  const nextAdjustmentStep = () => {
    const amount = Number(adjustment.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > LIMIT) return notify.warning('Enter an amount between ₱0.01 and ₱99,999,999.');
    if (!/^\d+(\.\d{1,2})?$/.test(adjustment.amount)) return notify.warning('Use no more than two decimal places for the amount.');
    if (!adjustment.reason) return notify.warning('Select a reason for this adjustment.');
    if (adjustment.reason === 'Other' && !adjustment.remarks.trim()) return notify.warning('Remarks are required when the reason is Other.');
    setAdjustmentStep(2);
  };

  const saveAdjustment = () => runSave(async () => {
    if (saving) return;
    try {
      const created = await cashAPI.createAdjustment({
        type: adjustment.type,
        amount: Number(adjustment.amount),
        reason: adjustment.reason,
        notes: adjustment.remarks.trim(),
        clientRequestId: adjustment.clientRequestId
      });
      setDialog(null);
      notify.success(`${adjustmentCode(created?._id)} was recorded.`);
      await load('refresh');
    } catch (requestError) {
      notify.error(getErrorMessage(requestError, 'Unable to record the cash adjustment. Retry with the same details.'));
    }
  });

  const saveOpening = () => runSave(async () => {
    if (saving) return;
    if (current?.hasOpeningCash) {
      setDialog(null);
      return notify.warning('Opening cash has already been set for today.');
    }
    const value = Number(openingAmount);
    if (openingAmount.trim() === '' || !Number.isFinite(value) || value < 0 || value > LIMIT) return notify.warning('Enter a valid opening cash amount.');
    try {
      openingRequestKey.current ||= createRequestKey('opening');
      await cashAPI.setOpeningCash({ clientRequestId: openingRequestKey.current, openingAmount: value, remarks: openingRemarks.trim() });
      openingRequestKey.current = null;
      setDialog(null);
      setOpeningRemarks('');
      notify.success('Opening cash was set for today.');
      await load('refresh');
    } catch (requestError) {
      notify.error(getErrorMessage(requestError, 'Unable to set opening cash.'));
      if (requestError.response?.status === 409) await load('refresh');
    }
  });

  const saveReconciliation = () => runSave(async () => {
    if (difference === null || !Number.isFinite(actualNumber) || actualNumber < 0 || actualNumber > LIMIT) return notify.warning('Enter the physical cash counted.');
    if (Math.round(difference * 100) !== 0 && !reconciliationNotes.trim()) return notify.warning('Explain the shortage or overage before confirming.');
    try {
      reconciliationRequestKey.current ||= createRequestKey('reconciliation');
      await cashAPI.createReconciliation({ clientRequestId: reconciliationRequestKey.current, businessDate: current?.openingBalance?.effectiveDate, actualCash: actualNumber, notes: reconciliationNotes.trim() });
      reconciliationRequestKey.current = null;
      setDialog(null);
      notify.success('Cash reconciliation was confirmed.');
      await load('refresh');
    } catch (requestError) { notify.error(getErrorMessage(requestError, 'Unable to reconcile cash.')); }
  });

  const closeDialog = () => { if (!saving) setDialog(null); };
  const openLedgerSource = (row) => {
    if (row.sourceType === 'supplier_payment') return navigate(`/owner/inventory/supply-procurement?purchaseOrder=${encodeURIComponent(row.sourceId)}`);
    if (row.sourceType === 'sale') return navigate('/owner/sales/transactions', { state: { transactionId: row.sourceId } });
    if (row.sourceType === 'replacement') return navigate('/owner/sales/returns-refunds', { state: { replacementId: row.sourceId } });
    if (row.sourceType === 'adjustment') {
      setTab('adjustments');
      setSearchInput(row.sourceId);
      setSearch(row.sourceId);
      return;
    }
    notify.info('Opening cash is locked after it is recorded for the business day.');
  };

  const renderFilterCard = () => {
    const title = tab === 'sales' ? 'Sales filters' : tab === 'adjustments' ? 'Manual adjustment filters' : 'Cash record filters';
    const subtitle = tab === 'sales' ? 'View completed cash sales for the selected period.' : tab === 'adjustments' ? 'Filter and search manual cash adjustments.' : 'Review drawer activity for a selected business period.';
    return (
      <section className="pc-filter-card">
        <div className="pc-filter-top">
          <SectionTitle icon={SlidersHorizontal} title={title} subtitle={subtitle} />
          <QuickFilters value={!startDate && !endDate ? preset : ''} onChange={applyQuickFilter} />
        </div>
        <form className={`pc-filter-form ${tab}`} onSubmit={submitFilters}>
          <label className="pc-date-field"><span>Date From</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <label className="pc-date-field"><span>Date To</span><input type="date" min={startDate || undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          {tab === 'ledger' && <label className="pc-select-field"><span>Transaction type</span><select value={activityType} onChange={(event) => setActivityType(event.target.value)}><option value="all">All types</option><option value="in">Cash in</option><option value="out">Cash out</option><option value="opening">Opening balances</option><option value="sales">Cash sales</option><option value="exchanges">Exchange settlements</option><option value="adjustments">Manual adjustments</option></select><ChevronDown size={15} /></label>}
          {tab === 'adjustments' && <label className="pc-select-field"><span>Adjustment type</span><select value={adjustmentType} onChange={(event) => setAdjustmentType(event.target.value)}><option value="all">All types</option><option value="add">Cash in</option><option value="remove">Cash out</option></select><ChevronDown size={15} /></label>}
          <label className="pc-search-field"><Search size={16} /><input value={searchInput} maxLength={100} onChange={(event) => setSearchInput(event.target.value)} placeholder={tab === 'sales' ? 'Search transaction ID or customer...' : 'Search reference, customer, or reason...'} /></label>
          <button type="submit" className="pc-search-button"><Search size={15} />Search</button>
          <button type="button" className="pc-clear-button" onClick={clearFilters}>Clear filters</button>
        </form>
      </section>
    );
  };

  const renderLedgerView = () => {
    const rows = summary?.cashLedger || [];
    return <>
      <section className="pc-stat-grid ledger-stats">
        <StatCard accent icon={WalletCards} label="Current Drawer Position" value={signedPeso(current?.currentCashBalance)} helper={`Net cash movement ${signedPeso(period?.netCashMovement, true)}`} />
        <StatCard
          icon={Landmark}
          label="Opening cash"
          value={current?.hasOpeningCash ? peso(current.openingBalance?.amount) : 'Not set for today'}
          helper={current?.hasOpeningCash
            ? `Recorded by ${current.openingBalance?.enteredBy || 'authorized user'} · ${dateLabel(current.businessDate)}`
            : 'Count the physical drawer before recording cash activity.'}
          action={!current?.hasOpeningCash ? (
            <button
              type="button"
              className="pc-inline-action"
              onClick={() => {
                setOpeningAmount('');
                setOpeningRemarks('');
                setDialog('opening');
              }}
            >Set Opening Cash</button>
          ) : null}
        />
        <StatCard icon={CircleDollarSign} label="Completed cash sales" value={peso(period?.cashSales)} helper={`${period?.cashSalesTransactions || 0} transactions`} tone="green" />
        <StatCard icon={ArrowDownLeft} label="Manual cash in" value={peso(period?.adjustmentsIn)} helper={`Exchange payments ${peso(period?.exchangePayments)}`} tone="green" />
        <StatCard icon={ArrowUpRight} label="Manual cash out" value={`-${peso(period?.adjustmentsOut)}`} helper={`Exchange refunds ${peso(period?.exchangeRefunds)}`} tone="red" />
      </section>

      <section className="pc-table-card">
        <header className="pc-table-header">
          <SectionTitle icon={ReceiptText} title="Cash ledger" subtitle="Daily drawer movements and balances. Balances require opening cash for that day." />
          <div className="pc-table-tools"><span>{rows.length} records</span></div>
        </header>
        <div className="pc-table-scroll">
          <table className="pc-table ledger-table"><thead><tr><th>Date &amp; Time</th><th>Reference</th><th>Activity</th><th>Description</th><th>Cash In</th><th>Cash Out</th><th>Running Balance</th><th>Recorded By</th><th>Actions</th></tr></thead>
            <tbody>{rows.length ? pageRows(rows).map((row, index) => <tr key={`${row.reference}-${index}`}><td>{dateTime(row.dateTime, timeZone)}</td><td className="pc-reference">{row.reference}</td><td><span className={`pc-activity-pill ${row.cashOut ? 'out' : row.type === 'Opening Cash' ? 'opening' : row.type === 'Cash Sale' ? 'sale' : 'in'}`}>{row.type}</span></td><td>{row.description}</td><td className="pc-positive">{row.cashIn || row.type === 'Opening Cash' ? peso(row.cashIn) : '—'}</td><td className="pc-negative">{row.cashOut ? peso(row.cashOut) : '—'}</td><td>{row.runningBalance == null ? <span className="pc-missing-balance" title="No opening cash was recorded for this business day.">Opening not recorded</span> : <strong>{peso(row.runningBalance)}</strong>}</td><td>{row.recordedBy || 'Not recorded'}</td><td><button type="button" className="pc-row-action" aria-label="View source record" title={`Open source for ${row.reference}`} onClick={() => openLedgerSource(row)}><ArrowRight size={17} /></button></td></tr>) : <TableStateRow colSpan={9} state="empty" icon={ReceiptText} title={filtersActive ? 'No cash ledger entries match these filters' : 'No cash ledger entries yet'} message={filtersActive ? 'Try another date range or clear the filters.' : 'Opening cash, sales, exchanges, and adjustments will appear here.'} actionLabel={filtersActive ? 'Clear filters' : undefined} onAction={filtersActive ? clearCashFilters : undefined} actionIcon={X} />}</tbody>
          </table>
        </div>
        <footer className="pc-table-footer"><span>Showing {rows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0} to {Math.min(currentPage * PAGE_SIZE, rows.length)} of {rows.length} records</span><Pager count={rows.length} page={currentPage} onChange={setPage} /></footer>
      </section>

      <section className="pc-activity-card">
        <header><SectionTitle icon={BarChart3} title="Cash activity" subtitle="Physical cash in and out across the selected period." /><span>{periodText}</span></header>
        {summary?.chart?.length ? <div className="pc-activity-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={summary.chart}><defs><linearGradient id="cashIn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2784e6" stopOpacity=".28"/><stop offset="1" stopColor="#2784e6" stopOpacity=".02"/></linearGradient></defs><CartesianGrid stroke="#e2e9f1" vertical={false}/><XAxis dataKey="date" tick={{ fontSize: 10, fill: '#667a97' }} axisLine={false} tickLine={false}/><YAxis tick={{ fontSize: 10, fill: '#667a97' }} axisLine={false} tickLine={false}/><Tooltip formatter={(value) => peso(value)}/><Area dataKey="cashIn" name="Cash in" stroke="#2784e6" fill="url(#cashIn)" strokeWidth={2}/><Area dataKey="cashOut" name="Cash out" stroke="#ef555e" fill="transparent" strokeWidth={2}/></AreaChart></ResponsiveContainer></div> : <SystemState state="empty" compact icon={WalletCards} title="No cash movement in this period" message="Choose another period to compare cash in and cash out." />}
      </section>

      {renderReconciliation()}
    </>;
  };

  const renderSalesView = () => {
    const rows = summary?.salesActivity || [];
    const walkInShare = analytics.transactionCount ? Math.round((analytics.walkInTransactions / analytics.transactionCount) * 1000) / 10 : 0;
    const customerShare = analytics.transactionCount ? Math.round((analytics.customerTransactions / analytics.transactionCount) * 1000) / 10 : 0;
    return <>
      <section className="pc-stat-grid sales-stats">
        <StatCard icon={CircleDollarSign} label="Total Cash Sales" value={peso(analytics.totalCashSales)} helper={`${analytics.transactionCount || 0} transactions`} />
        <StatCard icon={ReceiptText} label="Average Transaction" value={peso(analytics.averageTransaction)} helper="per transaction" tone="green" />
        <StatCard icon={ShoppingCart} label="Total Items Sold" value={Number(analytics.totalItems || 0).toLocaleString('en-PH')} helper="items" tone="purple" />
        <StatCard icon={UsersRound} label="Walk-in Sales" value={peso(analytics.walkInSales)} helper={`${analytics.walkInTransactions || 0} transactions (${walkInShare}%)`} tone="orange" />
        <StatCard icon={UserRound} label="Customer Sales" value={peso(analytics.customerSales)} helper={`${analytics.customerTransactions || 0} transactions (${customerShare}%)`} />
      </section>
      <div className="pc-sales-layout">
        <section className="pc-table-card">
          <header className="pc-table-header"><SectionTitle icon={CircleDollarSign} title="Completed Cash Sales" subtitle="POS transactions completed with Cash for this period."/><div className="pc-table-tools"><button type="button" className="owner-export-icon-btn owner-export-icon-btn--compact" onClick={() => exportRows('sales')} aria-label="Export cash sales" title="Export cash sales"><Download size={16}/></button><span>{rows.length} records</span></div></header>
          <div className="pc-table-scroll"><table className="pc-table"><thead><tr><th>Date &amp; Time</th><th>Transaction ID</th><th>Customer</th><th>Items</th><th>Total Amount</th><th>Cashier</th><th>Actions</th></tr></thead><tbody>{rows.length ? pageRows(rows).map((row) => <tr key={row.id}><td>{dateTime(row.dateTime, timeZone)}</td><td className="pc-link-reference">{row.transactionNo}</td><td>{row.customer}</td><td>{row.itemCount}</td><td><strong>{peso(row.saleTotal)}</strong></td><td>{row.processedBy || 'Not recorded'}</td><td><button type="button" className="pc-row-action" aria-label="View source record" title={`Open ${row.transactionNo}`} onClick={() => navigate('/owner/sales/transactions', { state: { transactionId: row.id } })}><ArrowRight size={17}/></button></td></tr>) : <TableStateRow colSpan={7} state="empty" icon={CircleDollarSign} title={filtersActive ? 'No completed cash sales match this period' : 'No completed cash sales yet'} message={filtersActive ? 'Choose another period or clear the filters.' : 'Completed cash sales from Point of Sale will appear here.'} actionLabel={filtersActive ? 'Clear filters' : undefined} onAction={filtersActive ? clearCashFilters : undefined} actionIcon={X} />}</tbody></table></div>
          <footer className="pc-table-footer"><span>Showing {rows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0} to {Math.min(currentPage * PAGE_SIZE, rows.length)} of {rows.length} records</span><Pager count={rows.length} page={currentPage} onChange={setPage}/></footer>
        </section>
        <aside className="pc-sales-insights">
          <section><h3>Sales by Hour</h3>{analytics.salesByHour?.length ? <div className="pc-hour-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={analytics.salesByHour}><CartesianGrid stroke="#e7edf4" vertical={false}/><XAxis dataKey="label" tick={{fontSize: 9}} axisLine={false} tickLine={false}/><YAxis hide/><Tooltip formatter={(value) => peso(value)}/><Bar dataKey="amount" fill="#478ee8" radius={[2,2,0,0]}/></BarChart></ResponsiveContainer></div> : <SystemState state="empty" compact icon={BarChart3} title="No hourly sales data" message="Hourly activity will appear after a cash sale is completed." />}</section>
          <section><h3>Top Selling Items (Cash Sales)</h3>{analytics.topItems?.length ? <ol className="pc-top-items">{analytics.topItems.map((item, index) => <li key={item.name}><span>{index + 1}</span><p>{item.name}</p><strong>{item.quantity}</strong></li>)}</ol> : <SystemState state="empty" compact icon={ShoppingCart} title="No item sales in this period" message="Choose another period or complete a cash sale to build this ranking." />}</section>
        </aside>
      </div>
    </>;
  };

  const renderAdjustmentsView = () => {
    const rows = summary?.adjustmentHistory || [];
    const last = adjustmentAnalytics.lastAdjustment;
    return <>
      <section className="pc-stat-grid adjustment-stats">
        <StatCard icon={ArrowDownLeft} label="Total Manual Cash In" value={peso(adjustmentAnalytics.totalIn)} helper={`${rows.filter((row) => row.typeKey === 'add').length} adjustments`} tone="green"/>
        <StatCard icon={ArrowUpRight} label="Total Manual Cash Out" value={`-${peso(adjustmentAnalytics.totalOut)}`} helper={`${rows.filter((row) => row.typeKey === 'remove').length} adjustments`} tone="red"/>
        <StatCard icon={WalletCards} label="Net Adjustments" value={signedPeso(adjustmentAnalytics.net, true)} helper="Manual cash in − manual cash out" />
        <StatCard icon={CalendarDays} label="Last Adjustment" value={last ? dateTime(last.dateTime, timeZone) : 'No adjustment'} helper={last ? `By ${last.adjustedBy || 'Not recorded'}` : 'No manual records in this period'} />
      </section>
      <section className="pc-table-card">
        <header className="pc-table-header"><SectionTitle icon={Banknote} title="Cash adjustments" subtitle="Manual cash in and cash out entries not generated by another workflow."/><div className="pc-table-tools"><button type="button" className="owner-export-icon-btn owner-export-icon-btn--compact" onClick={() => exportRows('adjustments')} aria-label="Export cash adjustments" title="Export cash adjustments"><Download size={16}/></button><span>{rows.length} records</span></div></header>
        <div className="pc-table-scroll"><table className="pc-table"><thead><tr><th>Date &amp; Time</th><th>Reference</th><th>Adjustment Type</th><th>Amount</th><th>Reason</th><th>Remarks</th><th>Adjusted By</th><th>Actions</th></tr></thead><tbody>{rows.length ? pageRows(rows).map((row) => <tr key={row.id}><td>{dateTime(row.dateTime, timeZone)}</td><td className="pc-reference">{adjustmentCode(row.id)}</td><td><span className={`pc-activity-pill ${row.typeKey === 'remove' ? 'out' : 'in'}`}>{row.type === 'Cash Out' ? 'Manual Cash Out' : 'Manual Cash In'}</span></td><td className={row.typeKey === 'remove' ? 'pc-negative' : 'pc-positive'}><strong>{row.typeKey === 'remove' ? '-' : '+'}{peso(row.amount)}</strong></td><td>{row.reason}</td><td>{row.remarks || '—'}</td><td>{row.adjustedBy || 'Not recorded'}</td><td><button type="button" className="pc-row-action" aria-label="View source record" title={`Locate ${adjustmentCode(row.id)} in the ledger`} onClick={() => { setTab('ledger'); setActivityType('adjustments'); setSearchInput(row.id); setSearch(row.id); }}><ArrowRight size={17}/></button></td></tr>) : <TableStateRow colSpan={8} state="empty" icon={Banknote} title={filtersActive ? 'No cash adjustments match these filters' : 'No manual cash adjustments yet'} message={filtersActive ? 'Choose another period or clear the filters.' : 'Record an authorized drawer correction when one is needed.'} actionLabel={filtersActive ? 'Clear filters' : 'Add cash adjustment'} onAction={filtersActive ? clearCashFilters : beginAdjustment} actionIcon={filtersActive ? X : ArrowDownLeft} />}</tbody></table></div>
        <footer className="pc-table-footer"><span>Showing {rows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0} to {Math.min(currentPage * PAGE_SIZE, rows.length)} of {rows.length} records</span><Pager count={rows.length} page={currentPage} onChange={setPage}/></footer>
      </section>
      <section className="pc-about-adjustments"><Info size={20}/><div><strong>About cash adjustments</strong><p>Use manual entries only for independent physical drawer events such as change funds, petty cash, bank deposits, or authorized corrections. POS sales and item-exchange settlements flow into the ledger automatically.</p></div><button type="button" onClick={beginAdjustment}>+ &nbsp; Add cash adjustment</button></section>
    </>;
  };

  const renderReconciliation = () => (
    <section className="pc-reconciliation-card">
      <header><div><h2>End-of-day cash reconciliation</h2><p>Compare the physical cash count with today’s system-calculated drawer position.</p></div><span className={`pc-recon-pill ${reconState.tone}`}>{reconState.label}</span></header>
      <div className="pc-reconciliation-body">
        <div className="pc-recon-status"><span className={reconState.tone}>{todayReconciliation?.status === 'balanced' ? <CheckCircle2 size={24}/> : todayReconciliation ? <AlertTriangle size={24}/> : <Scale size={24}/>}</span><div><strong>{reconState.label}</strong><p>{reconState.detail}</p></div></div>
        <div className="pc-recon-values"><div><span>Expected Cash</span><strong>{signedPeso(todayReconciliation?.expectedCash ?? current?.currentCashBalance)}</strong></div><div><span>Actual Counted</span><strong>{todayReconciliation ? peso(todayReconciliation.actualCash) : 'Not counted'}</strong></div><div><span>Difference</span><strong>{todayReconciliation ? signedPeso(todayReconciliation.difference, true) : '—'}</strong></div></div>
        <div className="pc-recon-action">{todayReconciliation ? <div><strong>Confirmed by {todayReconciliation.reconciledBy}</strong><span>{dateTime(todayReconciliation.reconciledAt, timeZone)}</span></div> : <><div><strong>Ready to count the drawer?</strong><span>Sync all cashier device sales before counting. A confirmed count is finalized and does not alter the drawer balance.</span></div><button type="button" disabled={!current?.hasOpeningCash} onClick={() => { setActualCash(''); setReconciliationNotes(''); setDialog('reconcile'); }}>Reconcile cash</button></>}</div>
      </div>
      <details className="pc-recon-history" open={focusedReconciliationId ? true : undefined}><summary>Reconciliation history <span>{reconciliations.length} records</span></summary>{reconciliations.length ? <div className="pc-table-scroll"><table className="pc-table"><thead><tr><th>Business Date</th><th>Expected</th><th>Actual</th><th>Difference</th><th>Status</th><th>Reconciled By</th><th>Reconciled At</th><th>Notes</th></tr></thead><tbody>{reconciliations.map((record) => <tr className={String(record._id) === focusedReconciliationId ? 'pc-notification-highlight' : ''} key={record._id}><td>{dateLabel(record.businessDate)}</td><td>{signedPeso(record.expectedCash)}</td><td>{peso(record.actualCash)}</td><td>{signedPeso(record.difference, true)}</td><td><span className={`pc-recon-pill ${record.status}`}>{record.lateOfflineSalesCount ? 'Needs review: late offline sales' : record.status}</span></td><td>{record.reconciledBy}</td><td>{dateTime(record.reconciledAt, timeZone)}</td><td>{record.notes || '—'}</td></tr>)}</tbody></table></div> : <SystemState state="empty" compact icon={Scale} title="No reconciliation records in this period" message="Choose another period or complete a drawer reconciliation." />}</details>
    </section>
  );

  const renderAdjustmentModal = () => (
    <div className="pc-modal-backdrop" onMouseDown={closeDialog}>
      <section className={`pcm-modal step-${adjustmentStep}`} role="dialog" aria-modal="true" aria-labelledby="pcm-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="pcm-header"><span><WalletCards size={23}/></span><div><h2 id="pcm-title">Adjust Cash Drawer</h2><p>Record physical cash added to or removed from the drawer.</p></div><button type="button" aria-label="Close" disabled={saving} onClick={closeDialog}><X size={20}/></button></header>
        <nav className="pcm-stepper" aria-label="Adjustment progress"><div className="pcm-stepper-track">{[['Adjustment Details', 1], ['Review & Submit', 2]].map(([label, number], index) => <div key={label} className={adjustmentStep >= number ? 'active' : ''}><span>{adjustmentStep > number ? <Check size={17}/> : number}</span><strong>{label}</strong>{index < 1 && <i/>}</div>)}</div></nav>
        <div className="pcm-scroll">
          {adjustmentStep === 1 && <div className="pcm-layout"><main className="pcm-main"><h3>1. Adjustment Details</h3><p>Specify the type, amount, and reason for this cash adjustment.</p><section className="pcm-form-card"><label className="pcm-label">Adjustment Type</label><div className="pcm-direction"><button type="button" className={adjustment.type === 'add' ? 'active in' : ''} onClick={() => setAdjustment((state) => ({...state, type: 'add', reason: ''}))}><span><ArrowDownLeft size={20}/></span><strong>Cash In</strong><i/></button><button type="button" className={adjustment.type === 'remove' ? 'active out' : ''} onClick={() => setAdjustment((state) => ({...state, type: 'remove', reason: ''}))}><span><ArrowUpRight size={20}/></span><strong>Cash Out</strong><i/></button></div><label className="pcm-field pcm-amount-field"><span>Amount <b>*</b></span><div className="pcm-money-input"><i>₱</i><input type="number" min="0.01" max={LIMIT} step="0.01" value={adjustment.amount} onChange={(event) => setAdjustment((state) => ({...state, amount: event.target.value}))} placeholder="0.00"/></div></label><div className="pcm-quick-amounts">{[100,500,1000,5000].map((value) => <button type="button" key={value} onClick={() => setAdjustment((state) => ({...state, amount: String(Math.min(LIMIT, Math.round((Number(state.amount || 0) + value) * 100) / 100))}))}><span>+₱{value.toLocaleString('en-PH')}</span></button>)}</div><ReasonPicker value={adjustment.reason} options={reasons} onChange={(reason) => setAdjustment((state) => ({...state, reason}))}/><label className="pcm-field pcm-remarks-field"><span>Remarks {adjustment.reason === 'Other' ? <b>*</b> : '(optional)'}</span><textarea className="pcm-remarks owner-notes-field" rows="4" maxLength={200} value={adjustment.remarks} onChange={(event) => setAdjustment((state) => ({...state, remarks: event.target.value}))} placeholder="Add context for this cash adjustment..."/><small>{adjustment.remarks.length}/200</small></label></section></main><aside><DrawerBreakdown current={current} compact/><section className="pcm-guidance"><Info size={18}/><div><strong>Before recording an adjustment</strong><ul><li>Count the physical cash in the drawer.</li><li>Use specific and clear reasons.</li><li>POS and exchange movements are automatic.</li><li>Reconcile the drawer at the end of the day.</li></ul></div></section></aside></div>}
          {adjustmentStep === 2 && <div className="pcm-layout review"><main className="pcm-main"><h3>2. Review &amp; Submit</h3><p>Review all information before recording this cash adjustment.</p><section className="pcm-review-card"><header><SectionTitle icon={ReceiptText} title="Adjustment Information"/><button type="button" disabled={saving} onClick={() => setAdjustmentStep(1)}>Edit</button></header><div className="pcm-review-grid"><div><span>Adjustment Type</span><strong className={adjustment.type === 'remove' ? 'pc-negative' : 'pc-positive'}>{adjustment.type === 'remove' ? 'Cash Out' : 'Cash In'}</strong></div><div><span>Amount</span><strong>{adjustment.type === 'remove' ? '-' : '+'}{peso(adjustment.amount)}</strong></div><div><span>Reason</span><strong>{adjustment.reason}</strong></div><div><span>Remarks</span><strong>{adjustment.remarks || '—'}</strong></div></div></section><div className="pcm-important"><Info size={20}/><div><strong>Important</strong><span>Once submitted, this adjustment will appear in the Cash Ledger and be included in drawer reconciliation.</span></div></div></main><aside><DrawerBreakdown current={current} compact/><section className="pcm-after-submit"><AlertTriangle size={19}/><div><strong>After Submission</strong><p>The adjustment will be recorded with the current date, time, and user. It remains classified as a manual movement.</p></div></section></aside></div>}
        </div>
        <footer className="pcm-footer"><div>{adjustmentStep > 1 && <button type="button" className="pcm-back" disabled={saving} onClick={() => setAdjustmentStep(1)}>Back</button>}</div><div><button type="button" className="pcm-cancel" disabled={saving} onClick={closeDialog}>Cancel</button>{adjustmentStep === 1 ? <button type="button" className="pcm-next" onClick={nextAdjustmentStep}>Next: Review &amp; Submit<ArrowRight size={17}/></button> : <button type="button" className="pcm-next" disabled={saving} onClick={saveAdjustment}><Check size={17}/>{saving ? 'Submitting...' : 'Submit Cash Adjustment'}</button>}</div></footer>
      </section>
    </div>
  );

  const renderSimpleModal = () => (
    <div className="pc-modal-backdrop" onMouseDown={closeDialog}>
      <section
        className="pc-simple-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-simple-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <span>{dialog === 'opening' ? <Landmark size={21}/> : <Scale size={21}/>}</span>
          <div>
            <h2 id="pc-simple-modal-title">{dialog === 'opening' ? 'Set Opening Cash' : 'Reconcile Cash'}</h2>
            <p>{dialog === 'opening' ? 'Record the physical cash counted at the start of today.' : 'Compare expected cash with the physical count.'}</p>
          </div>
          <button type="button" aria-label="Close" disabled={saving} onClick={closeDialog}><X size={19}/></button>
        </header>
        <main>
          {dialog === 'opening' ? (
            <>
              <label>
                <span>Business Date</span>
                <input
                  className="pc-readonly-input"
                  type="text"
                  value={dateLabel(current?.businessDate)}
                  readOnly
                  aria-readonly="true"
                />
              </label>
              <label>
                <span>Opening Amount (₱) <b>*</b></span>
                <div className="pcm-money-input">
                  <i>₱</i>
                  <input
                    type="number"
                    min="0"
                    max={LIMIT}
                    step="0.01"
                    value={openingAmount}
                    onChange={(event) => setOpeningAmount(event.target.value)}
                    placeholder="0.00"
                    required
                    autoFocus
                  />
                </div>
              </label>
              <label>
                <span>Remarks (optional)</span>
                <textarea
                  className="owner-notes-field"
                  rows="3"
                  maxLength={500}
                  value={openingRemarks}
                  onChange={(event) => setOpeningRemarks(event.target.value)}
                  placeholder="Add notes about the opening cash count..."
                />
              </label>
              <div className="pcm-info-line"><Info size={17}/>Opening cash is recorded once for the business day and is not a sale or adjustment.</div>
            </>
          ) : (
            <>
              <div className="pc-reconcile-readonly"><div><span>Business Date</span><strong>{dateLabel(current?.openingBalance?.effectiveDate)}</strong></div><div><span>Expected Cash</span><strong>{signedPeso(current?.currentCashBalance)}</strong></div></div>
              <label><span>Actual Counted Cash</span><div className="pcm-money-input"><i>₱</i><input type="number" min="0" max={LIMIT} value={actualCash} onChange={(event) => setActualCash(event.target.value)} placeholder="0.00"/></div></label>
              <div className={`pc-live-difference ${difference == null ? '' : difference < 0 ? 'short' : difference > 0 ? 'over' : 'balanced'}`}><span>Difference</span><strong>{difference == null ? '—' : signedPeso(difference, true)}</strong><small>{difference == null ? 'Enter the counted cash' : difference === 0 ? 'Balanced' : difference < 0 ? `Short by ${peso(Math.abs(difference))}` : `Over by ${peso(difference)}`}</small></div>
              <label><span>Notes {difference !== null && Math.round(difference * 100) !== 0 ? '*' : '(optional)'}</span><textarea className="owner-notes-field" rows="3" maxLength={500} value={reconciliationNotes} onChange={(event) => setReconciliationNotes(event.target.value)} placeholder="Explain any shortage or overage"/></label>
              <div className="pcm-info-line"><Info size={17}/>Reconciliation records an observation and never changes the drawer automatically.</div>
            </>
          )}
        </main>
        <footer>
          <button type="button" disabled={saving} onClick={closeDialog}>Cancel</button>
          <button
            type="button"
            className="primary"
            disabled={saving || (dialog === 'opening' && openingAmount === '')}
            onClick={dialog === 'opening' ? saveOpening : saveReconciliation}
          >
            {saving ? 'Saving...' : dialog === 'opening' ? 'Set Opening Cash' : 'Confirm Reconciliation'}
          </button>
        </footer>
      </section>
    </div>
  );

  return (
    <div className="pc-page">
      {error && <SystemState state="error" compact icon={AlertTriangle} title="Payments & Cash may be out of date" message={error} actionLabel="Try again" onAction={() => load('refresh')} />}
      <div className="pc-tabs-row"><div className="pc-tabs" role="tablist">{[['ledger','Cash ledger'],['sales','Cash sales'],['adjustments','Cash adjustments']].map(([value,label]) => { const selectTab = () => { setTab(value); setPages((state) => ({...state, [value]: 1})); }; return <span role="tab" tabIndex={0} aria-selected={tab === value} className={`pc-tab${tab === value ? ' active' : ''}`} key={value} onClick={selectTab} onKeyDown={(event) => runOnActivationKey(event, selectTab)}>{label}</span>; })}</div><span className="pc-period-pill"><CalendarDays size={14}/>{periodText}</span></div>
      {renderFilterCard()}
      {loading && !summary ? <LoadingSkeleton rows={7} label="Loading Payments & Cash" /> : <>{tab === 'ledger' && renderLedgerView()}{tab === 'sales' && renderSalesView()}{tab === 'adjustments' && renderAdjustmentsView()}</>}
      {refreshing && <div className="pc-refresh-indicator">Updating cash records…</div>}
      {dialog === 'adjustment' && renderAdjustmentModal()}
      {(dialog === 'opening' || dialog === 'reconcile') && renderSimpleModal()}
    </div>
  );
};

export default Payments;
