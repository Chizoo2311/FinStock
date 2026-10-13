import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import { X, CheckCircle2, AlertTriangle, Info, ShoppingCart, History, FileText, ChevronDown } from 'lucide-react';
import SystemState from './SystemState';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { getErrorMessage } from '../utils/errorMessages';
import { FIELD_COLUMNS, exportReport as exportWorkbook } from '../utils/reportExport';
import { insightNumber as num, insightMoney as money } from '../utils/productInsight.mjs';
import { runInsightNextStep } from '../utils/insightNextStep.mjs';
import { shortAction, coverText, dateText, verdictTone } from '../utils/inventoryInsightView.mjs';
import styles from './InventoryInsightDialog.css?inline';
import './InventoryInsightDialog.css';

const VERDICT_ICON = { stable: CheckCircle2, danger: AlertTriangle, warning: AlertTriangle, overstock: Info, review: Info };
// A stockout date months away is not useful; show it only when it is near.
const SHOW_DATE_WITHIN_DAYS = 60;

function canAct(kind) {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const owner = ['owner', 'admin'].includes(user.role) && user.accountType !== 'staff' && (!user.ownerId || String(user.ownerId) === String(user.id || user._id));
    return owner || user.permissions?.[kind === 'purchase' ? 'supplyProcurement' : 'stockManagement'] === true;
  } catch { return false; }
}

const shortDay = (value) => (/^\d{4}-/.test(value) ? new Date(`${value}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : value);

export default function InventoryInsightDialog({ insight, product, priority, canExport, navigate, onClose }) {
  const root = useRef(null);
  const [menu, setMenu] = useState(false);
  const [message, setMessage] = useState('');
  const exporting = useAsyncAction();
  const tone = verdictTone(insight);
  const VerdictIcon = VERDICT_ICON[tone] || Info;
  const ordering = ['ORDER_NOW', 'ORDER_SOON'].includes(insight.actionCode) && Number(insight.orderQuantity) > 0;
  const productId = product?._id || product?.productId || insight.productId;
  const action = ordering
    ? { kind: 'purchase', label: 'Create purchase order', quantity: insight.orderQuantity, productId }
    : { kind: 'movement', label: 'View stock movement', productId };
  const canRun = !insight.demoForecast && Boolean(productId) && canAct(action.kind) && typeof navigate === 'function';
  const history = Array.isArray(insight.recentDailySales) ? insight.recentDailySales : [];
  const points = history.map((units, index) => ({ day: insight.historyDates?.[index] || `D${index + 1}`, units }));
  const runsOut = insight.daysOfCover !== null && insight.daysOfCover < SHOW_DATE_WITHIN_DAYS ? dateText(insight.stockoutDate) : null;
  const supplier = insight.supplier || product?.supplierName || 'Not recorded';
  const leadText = insight.leadTimeDays ? `${insight.leadTimeDays} days${insight.leadTimeSource === 'history' ? ' (from past deliveries)' : ''}` : 'Not set';
  const surge = Boolean(insight.recentSurge);
  const moreDetails = [
    ['SKU', insight.sku || 'Not recorded'], ['Category', insight.category || product?.category || 'Not recorded'], ['Supplier', supplier],
    ['Unit cost', money(insight.cost ?? product?.cost)], ['Reorder level', `${num(insight.reorderLevel)} units`],
    ['Supplier delivery time', leadText],
    ...(insight.supply?.pendingUnits > 0 ? [['Already on order', `${num(insight.supply.pendingUnits)} units`]] : []),
    ['Sales history used', insight.historySummary ? `${insight.historySummary.observedDays} days` : 'Not available']
  ];

  useEffect(() => {
    const previous = document.activeElement;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);

  const exportReport = (format) => exporting.run(async () => {
    setMenu(false);
    setMessage('');
    const name = `product-insight-${String(insight.sku || 'product').replace(/[^a-z0-9_-]/gi, '-')}`;
    if (format === 'csv') {
      await exportWorkbook({ filename: name, title: `Inventory Insight: ${insight.productName}`, details: [['Product code', insight.sku || '']], columns: FIELD_COLUMNS, rows: [['Product', insight.productName], ['SKU', insight.sku || ''], ['Priority', priority?.label || ''], ['Action', shortAction(insight)],
        ['Why', insight.reason || ''], ['What to do', insight.recommendation || ''], ['Watch out', insight.watchOut || ''],
        ['Wording source', insight.explanationSource === 'gemini' ? 'AI' : 'Calculated'],
        ['In stock', insight.currentStock], ['Days stock lasts', insight.daysOfCover ?? ''], ['Runs out on', insight.stockoutDate || ''],
        ['Usual units per day', insight.dailyDemand ?? ''], ['Last 7 days units per day', insight.recentDailyDemand ?? ''],
        ['Supplier delivery days', insight.leadTimeDays ?? ''], ['Order quantity', insight.orderQuantity ?? 0], ['Order value', insight.orderValue ?? 0],
        ['Unit cost', insight.cost ?? ''], ['Supplier', supplier]] });
    } else {
      const clone = root.current.cloneNode(true);
      clone.querySelectorAll('[data-no-export]').forEach(node => node.remove());
      clone.querySelectorAll('details').forEach(node => { node.open = true; });
      const blob = new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Product Insight</title><style>${styles}</style><body class="ii-export-page">${clone.outerHTML}</body></html>`], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name}.html`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setMessage(`Report download prepared for ${insight.productName}.`);
  }).catch(() => {});

  const onKeyDown = (event) => {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab') return;
    const controls = [...root.current.querySelectorAll('button:not(:disabled), summary')];
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return createPortal(<div className="ii-overlay" onClick={onClose}>
    <article ref={root} className="ii-dialog" role="dialog" aria-modal="true" aria-label={`${insight.productName} inventory insight`} tabIndex={-1}
      onClick={event => event.stopPropagation()} onKeyDown={onKeyDown}>
      <button className="ii-close" data-no-export aria-label="Close insight" onClick={onClose}><X /></button>
      <header className="ii-header">
        <span className={`ii-badge ${tone}`}>{priority?.label || 'Review'}</span>
        <h2>{insight.productName}</h2>
      </header>

      <section className={`ii-verdict ${tone}`} aria-label="Verdict">
        <VerdictIcon size={26} aria-hidden="true" />
        <div>
          <p>{insight.recommendation}</p>
          <small>{insight.explanationSource === 'gemini' ? 'Written by AI from your stock and sales' : 'Calculated from your stock and sales'}</small>
        </div>
      </section>

      <section className="ii-why">
        <h3>Why</h3>
        <p>{insight.reason}</p>
        <dl className="ii-facts">
          <div><dt>In stock</dt><dd>{num(insight.currentStock)}</dd></div>
          <div><dt>Lasts about</dt><dd>{coverText(insight.daysOfCover)}{runsOut ? ` (until ${runsOut})` : ''}</dd></div>
          <div><dt>Usually sells</dt><dd>{insight.dailyDemand === null || insight.dailyDemand === undefined ? 'Not available' : `${num(insight.dailyDemand)} a day`}</dd></div>
          {surge && <div className="alert"><dt>Last 7 days</dt><dd>{num(insight.recentDailyDemand)} a day</dd></div>}
        </dl>
        {points.length > 1 && <div className="ii-chart">
          <div><ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="#e9edf5" vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip formatter={value => [`${num(value)} sold`, 'Sales']} labelFormatter={shortDay} />
            {insight.dailyDemand > 0 && <ReferenceLine y={insight.dailyDemand} stroke="#7a889e" strokeDasharray="4 4" label={{ value: 'Usual', position: 'insideTopRight', fontSize: 11, fill: '#5d6b82' }} />}
            <Bar dataKey="units" fill="#3b6fd8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart></ResponsiveContainer></div>
          <small>Units sold each day, last 7 days.</small>
        </div>}
      </section>

      {insight.watchOut && <section className="ii-watch"><h3><AlertTriangle size={17} aria-hidden="true" /> Watch out</h3><p>{insight.watchOut}</p></section>}

      {ordering && <section className="ii-order" aria-label="Suggested order">
        <div><span>Suggested order</span><strong>{num(insight.orderQuantity)} units</strong></div>
        <div><span>Estimated cost</span><strong>{money(insight.orderValue)}</strong></div>
      </section>}

      <details className="ii-more">
        <summary>More details</summary>
        <dl>{moreDetails.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </details>

      <footer className="ii-footer" data-no-export>
        <div className="ii-export">{canExport && <>
          <button aria-expanded={menu} disabled={exporting.processing} onClick={() => setMenu(!menu)}><FileText size={17} />{exporting.processing ? 'Preparing...' : 'Export'}<ChevronDown size={15} /></button>
          {menu && <div className="ii-menu"><button onClick={() => exportReport('html')}>Printable page</button><button onClick={() => exportReport('csv')}>Excel file</button></div>}
        </>}</div>
        {canRun && <button className="ii-primary" onClick={() => runInsightNextStep(navigate, action, product, insight)}>
          {action.kind === 'purchase' ? <ShoppingCart size={17} /> : <History size={17} />}{action.label}
        </button>}
      </footer>
      {message && <p className="ii-status" role="status" data-no-export>{message}</p>}
      {exporting.error && <div data-no-export><SystemState compact state="error" title="Report could not be exported" message={getErrorMessage(exporting.error, 'Your insight is still available. Try exporting again.')} actionLabel="Retry export" onAction={() => exportReport('html')} /></div>}
    </article>
  </div>, document.body);
}
