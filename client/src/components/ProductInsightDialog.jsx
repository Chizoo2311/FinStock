import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import { X, CalendarClock, Sparkles, TrendingUp, Package, Lightbulb, ShieldCheck, AlertTriangle, ClipboardCheck, FileText, ShoppingCart, ChevronDown, Tag, Layers, Store } from 'lucide-react';
import SystemState from './SystemState';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { getErrorMessage } from '../utils/errorMessages';
import { downloadCsv } from '../utils/csvExport';
import { productInsight, insightNumber as num, insightMoney as money } from '../utils/productInsight.mjs';
import { insightNextStep, runInsightNextStep } from '../utils/insightNextStep.mjs';
import styles from './ProductInsightDialog.css?inline';
import './ProductInsightDialog.css';

function canAct(kind) {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const owner = ['owner', 'admin'].includes(user.role) && user.accountType !== 'staff' && (!user.ownerId || String(user.ownerId) === String(user.id || user._id));
    return owner || user.permissions?.[kind === 'purchase' ? 'supplyProcurement' : 'stockManagement'] === true;
  } catch { return false; }
}

export default function ProductInsightDialog({ insight, product, type, days, priority, canExport, navigate, onClose }) {
  const root = useRef(null);
  const frame = useRef(null);
  const [message, setMessage] = useState('');
  const [exportMenu, setExportMenu] = useState(false);
  const [format, setFormat] = useState('html');
  const exporting = useAsyncAction();
  useLayoutEffect(() => {
    const fit = () => {
      const dialog = root.current;
      const wrapper = frame.current;
      if (!dialog || !wrapper) return;
      if (window.innerWidth < 900) {
        wrapper.style.width = '';
        wrapper.style.height = '';
        dialog.style.transform = '';
        return;
      }
      const scale = Math.min(1, (window.innerHeight - 48) / dialog.offsetHeight, (window.innerWidth - 64) / dialog.offsetWidth);
      wrapper.style.width = `${dialog.offsetWidth * scale}px`;
      wrapper.style.height = `${dialog.offsetHeight * scale}px`;
      dialog.style.transform = `scale(${scale})`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(root.current);
    window.addEventListener('resize', fit);
    fit();
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  const model = productInsight(insight, product, type, days);
  const action = insightNextStep({ ...insight, forecastDays: model.horizon }, product, model.quantity);
  const available = canAct(action.kind) && Boolean(action.productId);
  const details = [
    ['SKU', insight.sku || 'Not recorded'], ['Category', model.category],
    ['Current Stock', `${num(model.stock)} units`], ['Reorder Point', `${num(model.reorder)} units`],
    ['Average Monthly Sales', model.monthly === null ? 'Not enough history' : `${num(model.monthly)} units (30-day estimate)`],
    [`Forecasted Demand (Next ${model.horizon} days)`, `${num(model.demand)} units`],
    ['Recommended Order', `${num(model.quantity)} units`], ['Unit Cost', money(model.cost)],
    ['Estimated Order Value', money(model.orderValue)],
    ['Demand Volatility', model.volatility === null ? 'Not available' : model.volatility > 75 ? 'High' : model.volatility > 35 ? 'Medium' : 'Low'],
    ...(type === 'sales' ? [['Expected Revenue', money(insight.expectedRevenue)], ['Daily Forecast Range', `${num(insight.rangeLow)}–${num(insight.rangeHigh)} units`], ['Demand Confidence', `${num(insight.probability)}%`]] : [])
  ];
  const fallbackSummaries = [
    [model.daily > 0 ? 'Demand Trend' : 'No Recent Demand', model.enoughHistory ? `Expected daily demand is ${num(model.daily)} units, totaling ${num(model.demand)} units over the next ${model.horizon} days.` : 'Not enough sales history to estimate demand. Record sales and generate insights again.', TrendingUp],
    [model.stock === 0 ? 'Out of Stock' : model.stock < model.demand ? 'Stockout Imminent' : 'Stock Availability', model.stock === null || model.demand === null ? 'Stock coverage cannot be estimated from the available data.' : `Current stock (${num(model.stock)}) is ${model.stock < model.reorder ? 'below' : 'at or above'} the reorder point (${num(model.reorder)}) and ${model.stock < model.demand ? 'insufficient' : 'sufficient'} for forecast demand.`, Package],
    [action.kind === 'purchase' ? 'Order Recommended' : 'Recommended Action', action.kind === 'purchase' ? `Order ${num(action.quantity)} units (${money(model.orderValue)}) to replenish this product. Confirm supplier pricing before submitting.` : action.message, Lightbulb]
  ];
  const reviewStep = type === 'sales'
    ? 'Compare recent units sold and returns with the daily demand forecast; check whether stock shortages limited sales.'
    : 'Compare recent stock receipts, sales and adjustments with the physical count; investigate any unexplained difference.';
  const fallbackSteps = action.kind === 'purchase' ? [
    `Check outstanding purchase orders and expected receipts before adding the suggested ${num(action.quantity)} units.`,
    `Confirm supplier (${model.supplier}), unit cost (${money(model.cost)}) and delivery date, then review the purchase order quantity before submitting.`,
    type === 'sales'
      ? 'After stock arrives, compare actual units sold with the forecast and revise future orders if demand changes.'
      : 'Record received quantities when delivery arrives, then check the updated stock against the reorder point.'
  ] : action.kind === 'adjust' ? [
    'Count the physical stock and compare it with the recorded balance for this product.',
    'Check receipts, sales, returns and prior adjustments to identify the cause before recording a correction.',
    'If a discrepancy is confirmed, record the verified quantity and reason in Stock Management, then review the updated balance.'
  ] : [
    reviewStep,
    !model.enoughHistory
      ? 'Collect more recorded sales before relying on the forecast; use the verified stock count and reorder policy for current decisions.'
      : type === 'sales'
        ? 'Check whether recent sales changes are recurring or isolated before changing purchase quantities.'
        : 'Check pending deliveries and the reorder point before deciding whether another purchase order is needed.',
    'Generate insights again after new sales or stock movements are recorded to reassess the recommendation.'
  ];
  const hasGeneratedAnalysis = insight.analysisSource === 'gemini'
    && insight.analysisSummary?.length === 3 && insight.nextSteps?.length === 3;
  const summaries = hasGeneratedAnalysis
    ? insight.analysisSummary.map((card, index) => [card.title, card.text, [TrendingUp, Package, Lightbulb][index]])
    : fallbackSummaries;
  const steps = hasGeneratedAnalysis ? insight.nextSteps : fallbackSteps;
  useEffect(() => {
    const previous = document.activeElement;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  const exportReport = (selectedFormat = format) => exporting.run(async () => {
    setFormat(selectedFormat);
    setExportMenu(false);
    setMessage('');
    const name = `product-insight-${String(insight.sku || 'product').replace(/[^a-z0-9_-]/gi, '-')}`;
    if (selectedFormat === 'csv') {
      downloadCsv(`${name}.csv`, [['Product', insight.productName], ['Supplier', model.supplier], ['Forecast period', `${model.forecastDates[0]} to ${model.forecastDates.at(-1)}`], ...details, ['Stockout Risk', model.risk === null ? 'Not available' : `${model.risk}%`], ['Demand Forecast Analysis', insight.demandAnalysis || 'AI interpretation unavailable'], ['Stockout Risk Analysis', insight.stockoutAnalysis || 'AI interpretation unavailable'], ...summaries.map(([title, text]) => [title, text]), ...steps.map((step, i) => [`Next Step ${i + 1}`, step]), ['Day', 'Historical Sales', 'Forecasted Demand'], ...model.points.map(point => [point.day, point.historical, point.forecast])]);
    } else {
      const clone = root.current.cloneNode(true);
      clone.style.transform = '';
      clone.querySelectorAll('[data-no-export]').forEach(node => node.remove());
      const blob = new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Product Insight Report</title><style>${styles}</style><body class="pi-export">${clone.outerHTML}</body></html>`], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = `${name}.html`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setMessage(`Report download prepared for ${insight.productName}.`);
  }).catch(() => {});
  return createPortal(<div className="pi-overlay" onClick={onClose}><div ref={frame} className="pi-fit-frame">
    <article ref={root} className="pi-dialog" role="dialog" aria-modal="true" aria-label={`${insight.productName} ${type} insight`} tabIndex={-1} onClick={event => event.stopPropagation()} onKeyDown={event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const controls = [...root.current.querySelectorAll('button:not(:disabled), select:not(:disabled)')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <button className="pi-close" data-no-export aria-label="Close insight" onClick={onClose}><X /></button>
      <header className="pi-header"><div><span className={`pi-badge ${priority?.tone || ''}`}>{priority?.label || 'Product Insight'}</span><h2>{insight.productName}</h2><p className="pi-meta"><Tag size={14} />{insight.sku || 'No SKU'} <b>·</b> <Layers size={15} />{model.category} <b>·</b> <Store size={15} />{model.supplier}</p></div><div className="pi-period"><CalendarClock size={34} /><div><span>Forecast Period</span><strong>Next {model.horizon} days</strong><small>{model.forecastDates[0]?.startsWith('D') ? 'Generate again to refresh dates' : `${new Date(model.forecastDates[0] + 'T12:00:00').toLocaleDateString('en-PH', {month:'short', day:'numeric', year:'numeric'})} - ${new Date(model.forecastDates.at(-1) + 'T12:00:00').toLocaleDateString('en-PH', {month:'short', day:'numeric', year:'numeric'})}`}</small></div></div></header>
      <div className="pi-top">
        <section className="pi-summary"><h3><Sparkles /> {hasGeneratedAnalysis ? 'AI Insight Summary' : 'Calculated Insight Summary'} <span className="pi-priority">{priority?.tone === 'danger' ? 'High Priority' : priority?.label || 'Review'}</span></h3>{summaries.map(([title, text, Icon]) => <div className="pi-summary-item" key={title}><span>{createElement(Icon, { size: 28 })}</span><div><h4>{title}</h4><p>{text}</p></div></div>)}</section>
        <section className="pi-chart"><div className="pi-chart-heading"><h3><TrendingUp /> Demand Forecast</h3><div className="pi-legend"><span>▰ Historical Sales</span><span>● Forecasted Demand</span></div></div><p>{insight.demandAnalysis || `Calculated daily demand for the next ${model.horizon} days based on recorded sales. AI interpretation unavailable.`}</p>
          {model.enoughHistory ? <div className="pi-chart-canvas"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={model.points} margin={{ top: 28, right: 20, left: 0, bottom: 12 }}><CartesianGrid stroke="#e9edf5" /><XAxis dataKey="day" tickFormatter={value => /^\d{4}-/.test(value) ? new Date(`${value}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : value} tick={{ fontSize: 11 }} minTickGap={20} /><YAxis label={{ value: 'Units', angle: -90, position: 'insideLeft', fill: '#738096', fontSize: 11 }} width={48} tick={{ fontSize: 11 }} domain={[0, 'auto']} /><Tooltip formatter={(value, name) => [num(value), name]} /><ReferenceLine x={model.forecastDates[0]} stroke="#1765ea" strokeDasharray="5 4" label={{ value: 'Forecast →', position: 'insideTopRight', fill: '#1765ea' }} /><Bar name="Historical Sales" dataKey="historical" fill="#adcdfc" isAnimationActive={false} /><Line name="Forecasted Demand" dataKey="forecast" stroke="#0964ef" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3, fill: '#0964ef' }} isAnimationActive={false} /></ComposedChart></ResponsiveContainer></div> : <SystemState compact state="empty" title="Not enough sales history" message="Record sales for this product, then generate insights again." />}
          <small>Units per day · H: recorded history day · D: forecast day. {type === 'inventory' ? 'Inventory forecast distributes expected demand evenly across the horizon.' : 'Daily estimates follow the computed sales trend.'}</small>
        </section>
        <section className="pi-risk"><h3><ShieldCheck /> Stockout Risk</h3><div className="pi-ring" style={{ background: model.risk === null ? '#e7edf5' : `conic-gradient(#ff526c ${model.risk}%, #ffe6eb 0)` }}><strong>{model.risk === null ? 'N/A' : `${num(model.risk)}%`}</strong></div><h4>{model.risk === null ? 'Risk estimate unavailable' : `${model.risk >= 70 ? 'High' : model.risk >= 40 ? 'Moderate' : 'Low'} risk of stockout in the next ${model.horizon} days.`}</h4><p className="pi-risk-note"><AlertTriangle size={23} /><span>{insight.stockoutAnalysis || (model.stock === 0 ? 'Currently out of stock. Review replenishment immediately.' : model.coverage === null ? 'Stock coverage needs available stock and a positive demand forecast.' : `Stock covers approximately ${num(model.coverage)} days at forecast demand, assuming no incoming stock.`)}</span></p></section>
      </div>
      <div className="pi-bottom"><section className="pi-next"><h3><ClipboardCheck /> {hasGeneratedAnalysis ? 'Recommended Next Step' : 'Suggested Checks (Calculated)'}</h3><ol>{steps.map(step => <li key={step}><span>{step}</span></li>)}</ol></section><section className="pi-details"><h3><FileText /> Product &amp; Replenishment Details</h3><dl>{details.map(([label, value], index) => <div key={label} style={{ gridColumn: index < Math.ceil(details.length / 2) ? 1 : 2, gridRow: index < Math.ceil(details.length / 2) ? index + 1 : index - Math.ceil(details.length / 2) + 1 }}><dt>{label}</dt><dd className={label === 'Current Stock' && model.stock === 0 ? 'pi-zero' : undefined}>{value}</dd></div>)}</dl></section></div>
      <footer className="pi-footer" data-no-export><div className="pi-export-control">{canExport && <><button aria-expanded={exportMenu} disabled={exporting.processing} onClick={() => setExportMenu(!exportMenu)}><FileText size={21} />{exporting.processing ? 'Preparing report...' : 'Export Report'}<ChevronDown size={18} /></button>{exportMenu && <div className="pi-export-menu"><button onClick={() => exportReport('html')}>Report with graph (HTML / Print to PDF)</button><button onClick={() => exportReport('csv')}>Data spreadsheet (CSV)</button></div>}</>}</div><div><button onClick={onClose}>Close</button><button className="pi-primary" disabled={!available || (typeof navigator !== 'undefined' && !navigator.onLine)} title={!available ? 'Product access or permission is required' : ''} onClick={() => runInsightNextStep(navigate, action, product, insight)}><ShoppingCart size={19} />{action.label}{action.kind === 'purchase' ? ` (${num(action.quantity)} units)` : ''}</button></div></footer>
      {message && <p className="pi-status" role="status" data-no-export>{message}</p>}
      {exporting.error && <div data-no-export><SystemState compact state="error" title="Report could not be exported" message={getErrorMessage(exporting.error, 'Your insight is still available. Try exporting again.')} actionLabel="Retry export" onAction={() => exportReport()} /></div>}
    </article>
  </div></div>, document.body);
}
