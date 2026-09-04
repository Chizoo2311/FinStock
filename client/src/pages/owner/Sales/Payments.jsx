import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarDays, CheckCircle2, CircleDollarSign, Download, Landmark, RefreshCcw, Scale, Search, SlidersHorizontal, Wallet, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import '../CSS/PaymentsCash.css';
import { cashAPI } from '../../../services/api';
import { notify } from '../../../services/notify';

const LIMIT = 99999999;
const PRESETS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['this-week', 'This week'], ['this-month', 'This month'], ['last-month', 'Last month']];
const ADD_REASONS = ['Additional Cash Float', 'Cash Added', 'Other'];
const REMOVE_REASONS = ['Petty Cash', 'Store Expense', 'Cash Withdrawal', 'Correction', 'Other'];
const currency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Not recorded';
};
const formatChartDate = (value) => {
  const date = value ? new Date(`${value}T00:00:00`) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : value;
};
const formatChartLabel = (value, resolution) => {
  if (resolution !== 'hourly') return formatChartDate(value);
  const hour = Number(String(value).split(':')[0]);
  if (!Number.isFinite(hour)) return value;
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
};
const reconciliationCopy = (record) => {
  if (!record) return { label: 'Not reconciled', detail: 'No physical cash count recorded today.', tone: 'pending' };
  if (record.status === 'balanced') return { label: 'Balanced', detail: 'The counted cash matches the expected drawer amount.', tone: 'balanced' };
  const amount = currency(Math.abs(record.difference));
  return record.status === 'short'
    ? { label: `Short by ${amount}`, detail: 'The physical count is below the expected amount.', tone: 'short' }
    : { label: `Over by ${amount}`, detail: 'The physical count is above the expected amount.', tone: 'over' };
};

const Payments = ({ setHeaderActions }) => {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('ledger');
  const [preset, setPreset] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [movementFilter, setMovementFilter] = useState('all');
  const [activityFilter, setActivityFilter] = useState('all');
  const [reconciliations, setReconciliations] = useState([]);
  const [todayReconciliation, setTodayReconciliation] = useState(null);
  const [modal, setModal] = useState(null);
  const [movement, setMovement] = useState('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [openingAmount, setOpeningAmount] = useState('0');
  const [openingReason, setOpeningReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [movementStep, setMovementStep] = useState('form');
  const [actualCash, setActualCash] = useState('');
  const [reconciliationNotes, setReconciliationNotes] = useState('');

  const params = useMemo(() => ({
    preset,
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(tab === 'adjustments' && movementFilter !== 'all' ? { adjustmentType: movementFilter } : {}),
    ...(tab === 'ledger' && activityFilter !== 'all' ? { activityType: activityFilter } : {})
  }), [activityFilter, endDate, movementFilter, preset, search, startDate, tab]);

  const periodParams = useMemo(() => ({ preset, ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}) }), [endDate, preset, startDate]);

  const load = useCallback(async (mode = 'initial') => {
    try {
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'initial') setLoading(true);
      setError('');
      const [result, history, todayHistory] = await Promise.all([
        cashAPI.getSummary(params),
        cashAPI.getReconciliations(periodParams),
        cashAPI.getReconciliations({ preset: 'today' })
      ]);
      setSummary(result);
      setReconciliations(history);
      setTodayReconciliation(todayHistory[0] || null);
      setOpeningAmount(String(result?.currentPosition?.openingBalance?.amount ?? 0));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Cash records could not be loaded. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [params, periodParams]);

  const exportLedger = useCallback(() => {
    const rows = summary?.cashLedger || [];
    if (!rows.length) return notify.warning('There are no cash ledger entries to export.');
    const safe = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csvRows = [
      ['Date & Time', 'Reference', 'Activity', 'Description', 'Cash In', 'Cash Out', 'Running Balance'],
      ...rows.map((row) => [formatDate(row.dateTime), row.reference, row.type, row.description, row.cashIn || 0, row.cashOut || 0, row.runningBalance ?? 'Unavailable'])
    ];
    const blob = new Blob([csvRows.map((row) => row.map(safe).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cash-ledger-${summary?.period?.startDate || 'records'}-${summary?.period?.endDate || 'records'}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, [summary]);

  useEffect(() => {
    const timer = setTimeout(() => load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const refreshInBackground = () => load('background');
    const interval = window.setInterval(refreshInBackground, 30000);
    window.addEventListener('focus', refreshInBackground);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshInBackground);
    };
  }, [load]);

  useEffect(() => {
    if (!setHeaderActions) return undefined;
    setHeaderActions(<div className="cash-header-actions"><button type="button" className="cash-refresh-action" onClick={() => load('refresh')} title="Refresh cash records" aria-label="Refresh cash records"><RefreshCcw size={19} className={refreshing ? 'cash-spin' : ''} /></button><button type="button" className="cash-export-action" onClick={exportLedger}><Download size={17} /><span>Export ledger</span></button><button type="button" className="cash-header-primary" onClick={() => { setMovementStep('form'); setModal('movement'); }}><Wallet size={18} /><span>Adjust cash</span></button></div>);
    return () => setHeaderActions(null);
  }, [exportLedger, load, refreshing, setHeaderActions]);

  const current = summary?.currentPosition;
  const period = summary?.periodSummary;
  const reasons = movement === 'remove' ? REMOVE_REASONS : ADD_REASONS;
  const hasActualCash = actualCash !== '' && Number.isFinite(Number(actualCash));
  const countedDifference = hasActualCash ? Number(actualCash) - Number(current?.currentCashBalance || 0) : 0;
  const reconciliationState = reconciliationCopy(todayReconciliation);
  const closeModal = () => !saving && setModal(null);

  const saveOpening = async () => {
    const value = Number(openingAmount);
    if (!Number.isFinite(value) || value < 0 || value > LIMIT) return notify.warning('Enter an opening cash amount between 0 and 99,999,999.');
    if (current?.openingBalance && !openingReason.trim()) return notify.warning('Enter a reason for changing today\'s opening cash.');
    try {
      setSaving(true);
      await cashAPI.updateBalance({ openingBalance: value, reason: openingReason.trim() });
      setOpeningReason('');
      setModal(null);
      notify.success('Today\'s opening cash was saved.');
      await load('refresh');
    } catch (requestError) {
      notify.error(requestError.response?.data?.message || 'Unable to save opening cash.');
    } finally { setSaving(false); }
  };

  const saveMovement = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || value > LIMIT) return notify.warning('Enter a cash movement amount between 0.01 and 99,999,999.');
    if (!reason) return notify.warning('Select a reason for this cash movement.');
    try {
      setSaving(true);
      await cashAPI.createAdjustment({ type: movement, amount: value, reason, notes: notes.trim() });
      setAmount('');
      setReason('');
      setNotes('');
      setModal(null);
      notify.success('Cash movement recorded.');
      await load('refresh');
    } catch (requestError) {
      notify.error(requestError.response?.data?.message || 'Unable to record the cash movement.');
    } finally { setSaving(false); }
  };

  const reviewMovement = () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || value > LIMIT) return notify.warning('Enter a cash movement amount between 0.01 and 99,999,999.');
    if (!reason) return notify.warning('Select a reason for this cash movement.');
    if (['Other', 'Correction'].includes(reason) && !notes.trim()) return notify.warning('Remarks are required for Other or Correction.');
    setMovementStep('confirm');
  };

  const saveReconciliation = async () => {
    const value = Number(actualCash);
    if (!Number.isFinite(value) || value < 0 || value > LIMIT) return notify.warning('Enter the physical cash counted.');
    if (Math.round(countedDifference * 100) !== 0 && !reconciliationNotes.trim()) return notify.warning('Explain the shortage or overage before confirming.');
    try {
      setSaving(true);
      await cashAPI.createReconciliation({ businessDate: current?.openingBalance?.effectiveDate, actualCash: value, notes: reconciliationNotes.trim() });
      setActualCash('');
      setReconciliationNotes('');
      setModal(null);
      notify.success('Cash count confirmed.');
      await load('refresh');
    } catch (requestError) {
      notify.error(requestError.response?.data?.message || 'Unable to confirm the cash count.');
    } finally { setSaving(false); }
  };

  const dateMode = startDate || endDate ? 'custom' : preset;
  const changeDateMode = (event) => {
    if (event.target.value === 'custom') return;
    setPreset(event.target.value);
    setStartDate('');
    setEndDate('');
  };
  const cards = [
    ['Cash sales', currency(period?.cashSales), `${Number(period?.cashSalesTransactions || 0).toLocaleString('en-PH')} completed cash sales`, <CircleDollarSign size={20} />, 'blue'],
    ['Manual cash in', currency(period?.cashAdjustmentsIn), 'Recorded drawer additions', <ArrowDownLeft size={20} />, 'green'],
    ['Manual cash out', currency(period?.cashAdjustmentsOut), 'Recorded drawer removals', <ArrowUpRight size={20} />, 'orange'],
    ['Net cash movement', currency(period?.netCashMovement), 'Cash sales + cash in - cash out', <Landmark size={20} />, Number(period?.netCashMovement || 0) < 0 ? 'red' : 'navy']
  ];
  const tabs = [['ledger', 'Cash ledger'], ['sales', 'Cash sales'], ['adjustments', 'Cash adjustments']];

  return <div className="cash-page">
    {error && <div className="cash-error" role="alert">{error}</div>}

    <section className="cash-filter-card" aria-label="Cash record filters">
      <div className="cash-filter-heading"><span className="cash-filter-icon"><SlidersHorizontal size={18} /></span><div><h2>Cash record filters</h2><p>Review drawer activity for a selected business period.</p></div></div>
      <div className="cash-filter-grid">
        <label className="cash-select-control"><CalendarDays size={17} /><select value={dateMode} onChange={changeDateMode} aria-label="Date period">{PRESETS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}<option value="custom">Custom range</option></select></label>
        <label className="cash-date-control"><span>From</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label className="cash-date-control"><span>To</span><input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label className="cash-search-control"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, customer, or reason..." /></label>
      </div>
    </section>

    <section className="cash-position-card">
      <div className="cash-position-main"><span className="cash-position-kicker"><Wallet size={17} />Current drawer position</span><strong>{loading ? 'Loading...' : currency(current?.currentCashBalance)}</strong><p>System-calculated cash based on the latest opening amount and recorded drawer activity.</p></div>
      <div className="cash-position-breakdown"><div><span>Opening cash</span><strong>{currency(current?.openingBalance?.amount)}</strong></div><div><span>Completed cash sales</span><strong className="cash-positive">+{currency(current?.cashSalesReceived)}</strong></div><div><span>Manual cash in</span><strong className="cash-positive">+{currency(current?.cashAdjustmentsIn)}</strong></div><div><span>Manual cash out</span><strong className="cash-negative">-{currency(current?.cashAdjustmentsOut)}</strong></div></div>
      <div className="cash-position-footer"><span>{current?.openingBalance ? `Opening cash recorded for ${current.openingBalance.effectiveDate}` : 'No opening cash has been recorded for the current drawer period.'}</span><button type="button" onClick={() => setModal('opening')}>{current?.openingBalance ? 'Update opening cash' : 'Set opening cash'}</button></div>
    </section>

    <section className="cash-kpi-grid">{cards.map(([label, value, helper, icon, tone]) => <article className="cash-kpi-card" key={label}><div><span>{label}</span><strong>{value}</strong><p>{helper}</p></div><i className={tone}>{icon}</i></article>)}</section>

    <section className="cash-panel cash-chart-panel">
      <header className="cash-panel-header"><div><h2>Cash activity</h2><p>Completed cash sales and manual drawer movements for the selected period.</p></div><span>{summary?.period ? `${summary.period.startDate} to ${summary.period.endDate}` : 'Selected period'}</span></header>
      <div className={`cash-chart-wrap ${summary?.chart?.length ? '' : 'empty'}`}>{summary?.chart?.length ? <ResponsiveContainer width="100%" height={300}><AreaChart data={summary.chart} margin={{ top: 12, right: 14, left: 4, bottom: 4 }}><defs><linearGradient id="cashInFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2f80c9" stopOpacity="0.28" /><stop offset="100%" stopColor="#2f80c9" stopOpacity="0.02" /></linearGradient><linearGradient id="cashOutFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#e0922f" stopOpacity="0.2" /><stop offset="100%" stopColor="#e0922f" stopOpacity="0.01" /></linearGradient></defs><CartesianGrid stroke="#d8e0ea" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="date" tickFormatter={(value) => formatChartLabel(value, summary.chartResolution)} tick={{ fill: '#66758c', fontSize: 12 }} tickLine={false} axisLine={false} /><YAxis tickFormatter={(value) => `₱${Number(value || 0).toLocaleString('en-PH', { notation: 'compact' })}`} tick={{ fill: '#66758c', fontSize: 12 }} tickLine={false} axisLine={false} /><Tooltip formatter={(value, name) => [currency(value), name === 'cashIn' ? 'Cash in' : 'Cash out']} labelFormatter={(value) => formatChartLabel(value, summary.chartResolution)} /><Area type="monotone" dataKey="cashIn" stroke="#2f80c9" strokeWidth={3} fill="url(#cashInFill)" /><Area type="monotone" dataKey="cashOut" stroke="#e0922f" strokeWidth={2.5} fill="url(#cashOutFill)" /></AreaChart></ResponsiveContainer> : <div className="cash-empty-state"><span><Wallet size={22} /></span><strong>No cash movements recorded for this period.</strong><p>Opening cash may still appear in the ledger when it exists.</p></div>}</div>
      <div className="cash-chart-legend"><span><i className="in" />Cash in, including sales</span><span><i className="out" />Cash out</span></div>
    </section>

    <section className="cash-panel cash-records-panel">
      <header className="cash-records-header"><div className="cash-tabs" role="tablist">{tabs.map(([value, label]) => <button type="button" role="tab" aria-selected={tab === value} className={tab === value ? 'active' : ''} key={value} onClick={() => setTab(value)}>{label}</button>)}</div>{tab === 'ledger' && <select className="cash-movement-filter" value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)} aria-label="Filter cash ledger"><option value="all">All movements</option><option value="in">Cash in</option><option value="out">Cash out</option><option value="opening">Opening balances</option><option value="sales">Cash sales</option><option value="adjustments">Adjustments</option></select>}{tab === 'adjustments' && <select className="cash-movement-filter" value={movementFilter} onChange={(event) => setMovementFilter(event.target.value)} aria-label="Filter cash adjustments"><option value="all">All adjustments</option><option value="add">Cash adjustments in</option><option value="remove">Cash adjustments out</option></select>}</header>
      <div className="cash-table-wrap">
        {tab === 'ledger' && <table className="cash-table"><thead><tr><th>Date &amp; Time</th><th>Reference</th><th>Activity</th><th>Description</th><th>Cash In</th><th>Cash Out</th><th>Running Balance</th></tr></thead><tbody>{summary?.cashLedger?.length ? summary.cashLedger.map((row, index) => <tr key={`${row.reference}-${index}`}><td>{formatDate(row.dateTime)}</td><td><strong>{row.reference}</strong></td><td><span className="cash-type-pill">{row.type}</span></td><td>{row.description}</td><td className="cash-positive">{row.cashIn ? currency(row.cashIn) : '-'}</td><td className="cash-negative">{row.cashOut ? currency(row.cashOut) : '-'}</td><td><strong>{row.runningBalance == null ? 'Unavailable' : currency(row.runningBalance)}</strong></td></tr>) : <tr><td colSpan="7" className="cash-table-empty">No cash ledger entries match these filters.</td></tr>}</tbody></table>}
        {tab === 'sales' && <table className="cash-table"><thead><tr><th>Transaction</th><th>Date &amp; Time</th><th>Customer</th><th>Sale Total</th><th>Cash Received</th><th>Change Given</th><th>Net Cash Added</th><th>Processed By</th><th>Status</th></tr></thead><tbody>{summary?.salesActivity?.length ? summary.salesActivity.map((row) => <tr key={row.id}><td><strong>{row.transactionNo}</strong></td><td>{formatDate(row.dateTime)}</td><td>{row.customer}</td><td>{currency(row.saleTotal)}</td><td>{currency(row.amountTendered)}</td><td>{currency(row.changeGiven)}</td><td className="cash-positive"><strong>+{currency(row.netCashAdded)}</strong></td><td>{row.processedBy || 'Not recorded'}</td><td><span className="cash-status-pill">{row.status}</span></td></tr>) : <tr><td colSpan="9" className="cash-table-empty">No completed cash sales match these filters.</td></tr>}</tbody></table>}
        {tab === 'adjustments' && <table className="cash-table"><thead><tr><th>Date &amp; Time</th><th>Adjustment</th><th>Movement</th><th>Reason</th><th>Amount</th><th>Remarks</th><th>Recorded By</th></tr></thead><tbody>{summary?.adjustmentHistory?.length ? summary.adjustmentHistory.map((row) => <tr key={row.id}><td>{formatDate(row.dateTime)}</td><td><strong>ADJ-{row.id.slice(-6).toUpperCase()}</strong></td><td><span className={`cash-movement-pill ${row.typeKey}`}>{row.type}</span></td><td>{row.reason}</td><td className={row.typeKey === 'remove' ? 'cash-negative' : 'cash-positive'}><strong>{row.typeKey === 'remove' ? '-' : '+'}{currency(row.amount)}</strong></td><td>{row.remarks || '-'}</td><td>{row.adjustedBy || 'Not recorded'}</td></tr>) : <tr><td colSpan="7" className="cash-table-empty">No cash adjustments match these filters.</td></tr>}</tbody></table>}
      </div>
    </section>

    <section className="cash-panel cash-reconciliation-panel">
      <header className="cash-panel-header"><div><h2>End-of-day cash reconciliation</h2><p>Compare the physical cash count with today's system-calculated drawer position.</p></div><span className={`cash-reconciliation-pill ${reconciliationState.tone}`}>{reconciliationState.label}</span></header>
      <div className="cash-reconciliation-content">
        <div className="cash-reconciliation-status"><span className={`cash-reconciliation-icon ${reconciliationState.tone}`}>{todayReconciliation?.status === 'balanced' ? <CheckCircle2 size={24} /> : todayReconciliation ? <AlertTriangle size={24} /> : <Scale size={24} />}</span><div><strong>{reconciliationState.label}</strong><p>{reconciliationState.detail}</p></div></div>
        <div className="cash-reconciliation-values"><div><span>Expected cash</span><strong>{currency(todayReconciliation?.expectedCash ?? current?.currentCashBalance)}</strong></div><div><span>Actual counted</span><strong>{todayReconciliation ? currency(todayReconciliation.actualCash) : 'Not counted'}</strong></div><div><span>Difference</span><strong className={todayReconciliation?.difference < 0 ? 'cash-negative' : todayReconciliation?.difference > 0 ? 'cash-positive' : ''}>{todayReconciliation ? `${todayReconciliation.difference > 0 ? '+' : ''}${currency(todayReconciliation.difference)}` : '-'}</strong></div></div>
        <div className="cash-reconciliation-action">{todayReconciliation ? <div><span>Confirmed by {todayReconciliation.reconciledBy}</span><small>{formatDate(todayReconciliation.reconciledAt)}</small></div> : <><div><span>Ready to count the drawer?</span><small>A confirmed count is finalized and does not alter the drawer balance.</small></div><button type="button" disabled={!current?.hasOpeningCash} onClick={() => { setActualCash(''); setReconciliationNotes(''); setModal('reconcile'); }}>Reconcile cash</button></>}</div>
      </div>
      <div className="cash-reconciliation-history"><div className="cash-history-heading"><h3>Reconciliation history</h3><span>{reconciliations.length} record{reconciliations.length === 1 ? '' : 's'}</span></div>{reconciliations.length ? <div className="cash-table-wrap"><table className="cash-table cash-reconciliation-table"><thead><tr><th>Business Date</th><th>Expected Cash</th><th>Actual Counted</th><th>Difference</th><th>Status</th><th>Reconciled By</th><th>Reconciled At</th><th>Notes</th></tr></thead><tbody>{reconciliations.map((record) => { const state = reconciliationCopy(record); return <tr key={record._id}><td><strong>{record.businessDate}</strong></td><td>{currency(record.expectedCash)}</td><td>{currency(record.actualCash)}</td><td className={record.difference < 0 ? 'cash-negative' : record.difference > 0 ? 'cash-positive' : ''}>{record.difference > 0 ? '+' : ''}{currency(record.difference)}</td><td><span className={`cash-reconciliation-pill ${state.tone}`}>{state.label}</span></td><td>{record.reconciledBy}</td><td>{formatDate(record.reconciledAt)}</td><td>{record.notes || '-'}</td></tr>; })}</tbody></table></div> : <div className="cash-history-empty">No reconciliation records in the selected period.</div>}</div>
    </section>

    {modal && <div className="cash-modal-backdrop" onMouseDown={closeModal}>
      <section className="cash-modal" role="dialog" aria-modal="true" aria-labelledby="cash-modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="cash-modal-header">
          <span className={`cash-modal-icon ${modal === 'reconcile' ? 'reconcile' : movement}`}><>{modal === 'opening' ? <Wallet size={22} /> : modal === 'reconcile' ? <Scale size={22} /> : movement === 'add' ? <ArrowDownLeft size={22} /> : <ArrowUpRight size={22} />}</></span>
          <div><h2 id="cash-modal-title">{modal === 'opening' ? 'Set opening cash' : modal === 'reconcile' ? 'Reconcile cash' : movementStep === 'confirm' ? 'Review cash adjustment' : 'Adjust cash'}</h2><p>{modal === 'opening' ? 'Establish the starting amount for the current business day.' : modal === 'reconcile' ? 'Compare today\'s expected drawer with the physical count.' : movementStep === 'confirm' ? 'Confirm the details before recording this movement.' : 'Record physical cash added to or removed from the drawer.'}</p></div>
          <button type="button" onClick={closeModal} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="cash-modal-body">
          {modal === 'opening' && <><div className="cash-form-section">Drawer details</div><label>Opening cash<input type="number" min="0" max={LIMIT} step="0.01" value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} /></label><label>Reason <small>{current?.openingBalance ? '(required for changes)' : '(optional)'}</small><input value={openingReason} maxLength={200} onChange={(event) => setOpeningReason(event.target.value)} placeholder="Example: Corrected physical drawer count" /></label><div className="cash-modal-note">The previous amount, new amount, user, time, and reason remain available in System Activity.</div></>}
          {modal === 'movement' && movementStep === 'form' && <><div className="cash-form-section">Adjustment details</div><div className="cash-direction-switch"><button type="button" className={movement === 'add' ? 'active add' : ''} onClick={() => { setMovement('add'); setReason(''); }}><ArrowDownLeft size={17} />Cash in</button><button type="button" className={movement === 'remove' ? 'active remove' : ''} onClick={() => { setMovement('remove'); setReason(''); }}><ArrowUpRight size={17} />Cash out</button></div><label>Amount<input type="number" min="0.01" max={LIMIT} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></label><label>Reason<select value={reason} onChange={(event) => setReason(event.target.value)}><option value="">Select reason</option>{reasons.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>Remarks <small>{['Other', 'Correction'].includes(reason) ? '(required)' : '(optional)'}</small><textarea value={notes} onChange={(event) => setNotes(event.target.value.slice(0, 500))} placeholder="Add context for this cash record" rows="3" /></label></>}
          {modal === 'movement' && movementStep === 'confirm' && <div className="cash-confirmation-card"><span className={`cash-movement-pill ${movement}`}>{movement === 'add' ? 'Cash In' : 'Cash Out'}</span><strong>{movement === 'remove' ? '-' : '+'}{currency(amount)}</strong><div><span>Reason</span><b>{reason}</b></div><div><span>Remarks</span><b>{notes || 'No remarks'}</b></div><p>This creates a cash ledger entry and an auditable System Activity record.</p></div>}
          {modal === 'reconcile' && <><div className="cash-reconcile-summary"><div><span>Business date</span><strong>{current?.openingBalance?.effectiveDate}</strong></div><div><span>Expected cash</span><strong>{currency(current?.currentCashBalance)}</strong></div></div><label>Actual counted cash<input type="number" min="0" max={LIMIT} step="0.01" value={actualCash} onChange={(event) => setActualCash(event.target.value)} placeholder="0.00" /></label><div className={`cash-live-difference ${!hasActualCash ? '' : countedDifference < 0 ? 'short' : countedDifference > 0 ? 'over' : 'balanced'}`}><span>Difference</span><strong>{hasActualCash ? `${countedDifference > 0 ? '+' : ''}${currency(countedDifference)}` : '-'}</strong><small>{!hasActualCash ? 'Enter the physical cash count' : countedDifference === 0 ? 'Balanced' : countedDifference < 0 ? `Short by ${currency(Math.abs(countedDifference))}` : `Over by ${currency(countedDifference)}`}</small></div><label>Reconciliation notes <small>{hasActualCash && Math.round(countedDifference * 100) !== 0 ? '(required)' : '(optional)'}</small><textarea value={reconciliationNotes} onChange={(event) => setReconciliationNotes(event.target.value.slice(0, 500))} placeholder="Explain any shortage or overage" rows="3" /></label><div className="cash-modal-note">Confirming records the discrepancy only. It will not create a cash adjustment or change the expected balance.</div></>}
        </div>
        <footer className="cash-modal-footer">
          {modal === 'movement' && movementStep === 'confirm' && <button type="button" className="cash-modal-back" onClick={() => setMovementStep('form')}>Back</button>}
          <button type="button" className="cash-modal-cancel" onClick={closeModal}>Cancel</button>
          <button type="button" className="cash-modal-save" disabled={saving} onClick={modal === 'opening' ? saveOpening : modal === 'reconcile' ? saveReconciliation : movementStep === 'confirm' ? saveMovement : reviewMovement}>{saving ? 'Saving...' : modal === 'opening' ? 'Save opening cash' : modal === 'reconcile' ? 'Confirm cash count' : movementStep === 'confirm' ? 'Record adjustment' : 'Review adjustment'}</button>
        </footer>
      </section>
    </div>}
  </div>;
};

export default Payments;
