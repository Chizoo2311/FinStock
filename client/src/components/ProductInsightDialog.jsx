import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import { X, CalendarClock, Sparkles, TrendingUp, Package, Lightbulb, ShieldCheck, AlertTriangle, FileText, ShoppingCart, ChevronDown, Tag, Layers, Store, Truck } from 'lucide-react';
import SystemState from './SystemState';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { getErrorMessage } from '../utils/errorMessages';
import { FIELD_COLUMNS, exportReport as exportWorkbook } from '../utils/reportExport';
import { seasonalPatternLines } from '../utils/seasonalPattern.mjs';
import { qualityLines } from '../utils/productQuality.mjs';
import { productInsight, insightNumber as num, insightMoney as money, insightDailyUnits } from '../utils/productInsight.mjs';
import { insightNextStep, runInsightNextStep } from '../utils/insightNextStep.mjs';
import { inventoryInsightCards } from '../utils/inventoryInsightCards.mjs';
import styles from './ProductInsightDialog.css?inline';
import './ProductInsightDialog.css';

const numericRevenue = value => value !== null && value !== undefined && Number.isFinite(Number(value));

function hasAccess(permission) {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const owner = ['owner', 'admin'].includes(user.role) && user.accountType !== 'staff' && (!user.ownerId || String(user.ownerId) === String(user.id || user._id));
    return owner || user.permissions?.[permission] === true;
  } catch { return false; }
}
const canAct = kind => hasAccess(kind === 'purchase' ? 'supplyProcurement' : 'stockManagement');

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
      // Shrink to fit the width; for height shrink only slightly and let the overlay scroll, so text stays readable.
      const scale = Math.min(1, (window.innerWidth - 64) / dialog.offsetWidth, Math.max(0.94, (window.innerHeight - 48) / dialog.offsetHeight));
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
  // The estimate line is drawn for both reports when recurring sales support one; otherwise only recorded sales are shown.
  // Inventory shows what was sold; the forecast line belongs to Sales only.
  const historyOnly = Boolean(insight.spikeDominated) || type === 'inventory';
  const chartPoints = historyOnly ? model.points.filter(point => point.historical !== null) : model.points;
  const suggestedAction = insightNextStep({ ...insight, forecastDays: model.horizon }, product, model.quantity);
  const needsReview = Boolean(insight.requiresVerification);
  const action = needsReview ? { ...suggestedAction, kind: 'movement', label: 'Review Stock Movement' } : suggestedAction;
  const available = !insight.demoForecast && canAct(action.kind) && Boolean(action.productId);
  const allDetails = [
    ['SKU', insight.sku || 'Not recorded'], ['Category', model.category],
    ...(insight.historySummary ? [
      ['Analysis History', `${insight.historySummary.observedDays} completed days`],
      ['Recorded Sales', `${num(insight.historySummary.totalUnits)} units (all history)`]
    ] : []),
    ['Current Stock', `${num(model.stock)} units`], ['Reorder Point', `${num(model.reorder)} units`],
    ['Estimated Monthly Demand', model.monthly === null ? 'Not enough history' : `${num(model.monthly)} units (30-day estimate)`],
    [`Forecasted Demand (Next ${model.horizon} days)`, model.demand === null ? 'Needs review / unavailable' : `${num(model.demand)} units`],
    [insight.requiresVerification || insight.provisionalForecast ? 'Provisional Order' : 'Recommended Order', model.quantity === null ? 'Unavailable' : `${num(model.quantity)} units`], ['Unit Cost', money(model.cost)],
    ['Estimated Order Value', money(model.orderValue)],
    ...(insight.supply ? [
      ['Outstanding PO Units', `${num(insight.supply.pendingUnits)} units`],
      ['Due Within Coverage', `${num(insight.supply.dueUnits)} units`],
      ['Overdue / Undated Units', `${num(insight.supply.uncertainUnits)} units`],
      ['Estimated Lead Time', insight.supply.leadTimeDays === null ? 'Not available' : `${insight.supply.leadTimeDays} days (${insight.supply.leadTimeSamples} orders)`],
      ['Order Coverage Period', `${insight.sharedDemand?.coverageDays || model.horizon} days`]
    ] : []),
    ['Demand Volatility', model.volatility === null ? 'Not available' : model.volatility > 75 ? 'High' : model.volatility > 35 ? 'Medium' : 'Low'],
    ...(type === 'sales' ? [['Expected Revenue', money(insight.expectedRevenue)], ['Daily Forecast Range', `${num(insight.rangeLow)}–${num(insight.rangeHigh)} units`], ['Demand Confidence', insight.confidenceLabel || 'Not validated']] : [])
  ];
  const detailLabels = new Set(['SKU', 'Category', 'Current Stock', 'Reorder Point', 'Recommended Order', 'Provisional Order', 'Unit Cost', 'Estimated Order Value']);
  if (insight.supply?.pendingUnits > 0) detailLabels.add('Outstanding PO Units');
  const details = allDetails.filter(([label]) => detailLabels.has(label));
  const fallbackSummaries = [
    [model.daily > 0 ? 'Expected Sales' : 'No Recent Sales', model.enoughHistory ? `About ${num(model.daily)} units may sell per day, or ${num(model.demand)} units in the next ${model.horizon} days.` : 'There is not enough sales data yet to estimate sales. Record more sales, then generate insights again.', TrendingUp],
    [model.stock === 0 ? 'Out of Stock' : model.stock < model.demand ? 'Stock May Run Out' : 'Stock on Hand', model.stock === null || model.demand === null ? 'There is not enough data to tell how long the stock will last.' : `You have ${num(model.stock)} units in stock. This is ${model.stock < model.reorder ? 'below' : 'at or above'} the reorder point of ${num(model.reorder)} and ${model.stock < model.demand ? 'not enough' : 'enough'} for the expected sales.`, Package],
    [action.kind === 'purchase' ? 'Order Recommended' : 'Recommended Action', action.kind === 'purchase' ? `Order ${num(action.quantity)} units (${money(model.orderValue)}) to restock this product. Confirm the supplier price before ordering.` : action.message, Lightbulb]
  ];
  const hasGeneratedAnalysis = insight.analysisSource === 'gemini'
    && insight.analysisSummary?.length === 3 && insight.nextSteps?.length === 3;
  const summaries = hasGeneratedAnalysis
    ? insight.analysisSummary.map((card, index) => [card.title, card.text, [TrendingUp, Package, Lightbulb][index]])
    : fallbackSummaries;
  if (insight.spikeDominated) summaries[0] = ['No Estimate Yet', 'One unusually big sales day makes up most of the sales, so no estimate is shown. The chart shows actual sales only.', TrendingUp];
  // The third card is the recommended action itself, so it is not repeated in a separate panel.
  summaries[2] = ['Recommended Action', insight.recommendation || 'AI recommendation unavailable. Generate insights again to retry.', Lightbulb];
  // Inventory: the first two cards interpret the server decision (selling pace, how long stock lasts).
  const stockCards = type === 'inventory' && !needsReview ? inventoryInsightCards(insight) : null;
  if (stockCards) stockCards.forEach(([title, text], index) => { summaries[index] = [title, text, [TrendingUp, Package][index]]; });
  // Sales: three number-checked cards from the server (trend, day pattern, what it means).
  const salesCards = type === 'sales' && !needsReview && Array.isArray(insight.insightCards) && insight.insightCards.length === 3 ? insight.insightCards : null;
  if (salesCards) salesCards.forEach((card, index) => { summaries[index] = [card.title, card.text, [TrendingUp, CalendarClock, Lightbulb][index]]; });
  const summaryIsAi = salesCards ? insight.insightCardsSource === 'gemini' : hasGeneratedAnalysis;
  // Sales shows how close past estimates were; stockout risk belongs to the inventory view.
  const confidence = type === 'sales' && !needsReview && Number.isFinite(insight.confidencePercent) ? insight.confidencePercent : null;
  const confidenceTitle = needsReview ? 'No estimate to test' : confidence === null ? 'Not enough data yet'
    : `${confidence >= 75 ? 'High' : confidence >= 50 ? 'Moderate' : 'Low'} confidence in this estimate`;
  const confidenceBasis = confidence === null ? 'More sales history is needed to test this estimate against past sales.'
    : `Tested on ${insight.confidencePeriods} past ${insight.confidencePeriods === 1 ? 'period' : 'periods'} of ${model.horizon} days.${insight.confidenceLastPeriod ? ` Last period: estimated ${num(insight.confidenceLastPeriod.estimate)} units, sold ${num(insight.confidenceLastPeriod.actual)}.` : ''} This is not a guarantee.`;
  const expectedSales = needsReview || model.demand === null ? 'No sales estimate is shown for this product yet.'
    : numericRevenue(insight.expectedRevenue) ? `About ${money(insight.expectedRevenue)} in sales expected in the next ${model.horizon} days (${num(model.demand)} units).`
      : `About ${num(model.demand)} units expected to sell in the next ${model.horizon} days.`;
  const salesConfidence = <section className="pi-risk pi-confidence"><h3><ShieldCheck /> Forecast Confidence</h3><div className="pi-ring" style={{ background: confidence === null ? '#e7edf5' : `conic-gradient(#1765ea ${confidence}%, #e3edff 0)` }}><strong>{confidence === null ? 'N/A' : `${confidence}%`}</strong></div><h4>{confidenceTitle}</h4><p className="pi-risk-caveat">{confidenceBasis}</p><p className="pi-risk-note"><TrendingUp size={23} /><span>{expectedSales}</span></p></section>;
  // Sales replaces the replenishment table with a stock check and the figures behind the forecast.
  const history = insight.historySummary || {};
  const hasEstimate = !needsReview && model.demand !== null;
  const spread = Math.sqrt((Number(history.dailyVariance) || 0) * model.horizon);
  const salesTrend = insight.salesTrend || (insight.trajectory === 'upward' ? 'rising' : insight.trajectory === 'downward' ? 'falling' : 'steady');
  const twoWeeks = history.observedDays >= 14 && Number.isFinite(Number(history.prior7Units));
  const salesStats = [
    ['Expected units', hasEstimate ? `${num(model.demand)} ${model.demand === 1 ? 'unit' : 'units'}` : 'No estimate yet'],
    ['Likely range', !hasEstimate ? 'Not available' : spread >= 1 ? `${num(Math.max(0, Math.round(model.demand - spread)))} to ${num(Math.round(model.demand + spread))} units` : `About ${num(model.demand)} units`],
    ['Expected revenue', hasEstimate && numericRevenue(insight.expectedRevenue) ? money(insight.expectedRevenue) : 'Not available'],
    ['Selling price', numericRevenue(insight.price ?? product?.price) ? money(insight.price ?? product?.price) : 'Not set'],
    ['Average per day', hasEstimate ? `About ${num(Math.round(model.daily * 10) / 10)} units` : 'Not available'],
    ['Best selling day', history.weekdayStats?.busiestDay && history.weekdayStats.busiestAverage > history.weekdayStats.quietestAverage ? `${history.weekdayStats.busiestDay}, about ${num(history.weekdayStats.busiestAverage)} units` : 'Not clear yet'],
    [twoWeeks ? 'Sold in the last 14 days' : 'Sold in the last 7 days', Number.isFinite(Number(history.last7Units)) ? `${num(Number(history.last7Units) + (twoWeeks ? Number(history.prior7Units) : 0))} units` : 'Not available'],
    ['Trend', !hasEstimate ? 'Not available' : salesTrend === 'rising' ? '▲ Rising' : salesTrend === 'falling' ? '▼ Falling' : '▬ Steady', hasEstimate ? salesTrend : '']
  ];
  const coveredDays = hasEstimate && model.coverage !== null ? Math.floor(model.coverage) : null;
  // Seasonal patterns are found per category from the whole sales history (server/utils/seasonality.js).
  const seasonal = type === 'sales' ? seasonalPatternLines(insight.seasonality?.category) : null;
  // Replacements and damaged stock over the last 90 days (server/utils/productQuality.js).
  const quality = qualityLines(insight.quality);
  const qualityBox = quality && <div className={`pi-quality ${quality.flag}`}><h4><AlertTriangle size={16} /> Replacements and Damage</h4>{quality.lines.map((line) => <p key={line}>{line}</p>)}</div>;
  const stockCheck = model.stock === null ? 'Stock on hand is not available for this product.'
    : model.stock === 0 ? `This product is out of stock${hasEstimate ? `, with about ${num(model.demand)} units expected to sell in the next ${model.horizon} days` : ''}.`
      : coveredDays === null ? `${num(model.stock)} units in stock. There is no sales estimate to compare it with yet.`
        : coveredDays >= model.horizon ? `${num(model.stock)} units in stock covers all ${model.horizon} forecast days.`
          : `${num(model.stock)} units in stock covers about ${coveredDays} of the ${model.horizon} forecast days.`;
  // Inventory shows why the action was chosen and the stock figures behind it.
  const cover = Number.isFinite(Number(insight.daysOfCover)) && insight.daysOfCover !== null ? Number(insight.daysOfCover) : null;
  const perDay = Number.isFinite(Number(insight.dailyDemand)) && insight.dailyDemand !== null ? Number(insight.dailyDemand) : null;
  const onOrder = Number(insight.supply?.pendingUnits) || 0;
  const stockStats = [
    ['In stock', model.stock === null ? 'Not available' : `${num(model.stock)} units`],
    ['Stock lasts', model.stock === 0 ? 'Out of stock' : cover === null ? (perDay === null ? 'Not enough data' : 'A long time') : cover > 365 ? 'More than a year' : cover < 1 ? 'Less than a day' : `About ${num(Math.round(cover))} ${Math.round(cover) === 1 ? 'day' : 'days'}`],
    ['Runs out on', model.stock === 0 ? 'Out of stock now' : cover !== null && cover > 365 ? 'More than a year away' : insight.stockoutDate ? new Date(`${insight.stockoutDate}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date expected'],
    ['Sells per day', perDay === null ? 'Not enough data' : perDay > 0 && perDay < 0.1 ? 'Less than 0.1 units' : `About ${num(Math.round(perDay * 10) / 10)} units`],
    ['Reorder point', model.reorder === null ? 'Not set' : `${num(model.reorder)} units`],
    ['Supplier delivery time', insight.leadTimeDays ? `${num(insight.leadTimeDays)} ${Number(insight.leadTimeDays) === 1 ? 'day' : 'days'}` : 'Not known yet'],
    ['Already on order', `${num(onOrder)} units`],
    ['Suggested order', model.quantity > 0 ? `${num(model.quantity)} units${model.orderValue === null ? '' : ` (${money(model.orderValue)})`}` : 'None needed']
  ];
  const actionReason = insight.reason || (model.stock === null ? 'Stock on hand is not available for this product.' : `${num(model.stock)} units in stock${cover === null ? '' : `, enough for about ${num(Math.round(cover))} days`}.`);
  // Days of stock left uses the same pace as the server's priority and recommendation.
  const RUNWAY = {
    ORDER_NOW: ['Order now', '#ef4444', '#fee2e2'], ORDER_SOON: ['Order soon', '#f59e0b', '#fef3c7'], WAIT_FOR_PO: ['Wait for the delivery', '#f59e0b', '#fef3c7'],
    HOLD: ['Enough stock for now', '#16a34a', '#dcfce7'], OVERSTOCK: ['More stock than needed', '#2563eb', '#dbeafe']
  };
  const runway = type === 'inventory' && !needsReview && RUNWAY[insight.actionCode] ? RUNWAY[insight.actionCode] : null;
  const coverUsual = Number.isFinite(Number(insight.daysOfCoverUsual)) && insight.daysOfCoverUsual !== null ? Number(insight.daysOfCoverUsual) : null;
  const runwayDays = model.stock === 0 ? '0' : perDay === null ? 'N/A' : cover === null || cover > 90 ? '90+' : cover < 1 ? '<1' : num(Math.round(cover));
  const runwayFill = model.stock === 0 ? 100 : perDay === null ? 70 : cover === null ? 4 : Math.max(4, Math.round(100 - Math.min(cover, 30) / 30 * 100));
  const runwayDate = insight.stockoutDate ? new Date(`${insight.stockoutDate}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : null;
  const runwayBasis = model.stock === 0 ? 'Nothing is left to sell.'
    : perDay === null ? 'There are too few recent sales to estimate how long this stock will last.'
    : !runwayDate ? 'It is not expected to run out at the current pace.'
      : cover !== null && cover > 90 ? 'It is not expected to run out in the next 3 months.'
      : `At the ${insight.recentSurge ? 'recent' : 'current'} pace it runs out around ${runwayDate}.${insight.recentSurge && coverUsual !== null ? ` At the usual pace it would last about ${num(Math.round(coverUsual))} days.` : ''}`;
  const leadDays = insight.leadTimeDays ? Number(insight.leadTimeDays) : null;
  // An open purchase order with a delivery date answers "when does stock arrive" better than a missing supplier setting.
  const expectedOn = insight.supply?.nextExpectedDate ? new Date(`${insight.supply.nextExpectedDate}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : null;
  const orderNote = onOrder > 0 ? `${num(onOrder)} ${onOrder === 1 ? 'unit is' : 'units are'} already on order${expectedOn ? `, expected on ${expectedOn}` : ', with no delivery date set'}.` : '';
  const leadNote = leadDays === null ? (onOrder > 0 ? '' : 'Supplier delivery time is not known yet, so order timing follows the reorder point. It is worked out after three received orders.')
    : cover !== null && cover < leadDays ? `The supplier needs about ${num(leadDays)} days to deliver, which is longer than the stock will last.`
      : `The supplier usually needs about ${num(leadDays)} days to deliver.`;
  const runwayNote = [orderNote, leadNote].filter(Boolean).join(' ');
  const stockRunway = runway && <section className="pi-risk pi-runway"><h3><ShieldCheck /> Days of Stock Left</h3><div className="pi-ring" style={{ background: `conic-gradient(${runway[1]} ${runwayFill}%, ${runway[2]} 0)` }}><strong>{runwayDays}{runwayDays !== 'N/A' && <small>{runwayDays === '1' ? 'day' : 'days'}</small>}</strong></div><h4>{runway[0]}</h4><p className="pi-risk-caveat">{runwayBasis}</p><p className="pi-risk-note"><Truck size={22} /><span>{runwayNote}</span></p></section>;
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
      await exportWorkbook({ filename: name, title: `${type === 'sales' ? 'Sales' : 'Inventory'} Insight: ${insight.productName}`, details: [['Product code', insight.sku || '']], columns: FIELD_COLUMNS, rows: [['Product', insight.productName], ['Supplier', model.supplier], ...(type === 'sales' ? [['Stock Check', stockCheck], ...(seasonal ? [['Seasonal Pattern', seasonal.lines.join(' ')]] : []), ...(quality ? [['Replacements and Damage', quality.lines.join(' ')]] : []), ...salesStats.map(([label, value]) => [label, value])] : [['Why This Action', actionReason], ['Watch Out', insight.watchOut || 'Nothing flagged'], ...stockStats]), ['Data source', insight.demoForecast ? 'LOCAL DEMO — synthetic sales; do not use for purchasing' : 'Recorded sales'], type === 'inventory' ? ['Suggested order covers', `${model.horizon} days of sales after delivery`] : ['Forecast period', `${model.forecastDates[0]} to ${model.forecastDates.at(-1)}`], ...details, ...(type === 'sales' ? [['Forecast Confidence', confidence === null ? 'Not available' : `${confidence}%`], ['Confidence Basis', confidenceBasis], ['Expected Sales', expectedSales]] : runway ? [['Days of Stock Left', `${runwayDays} ${runwayDays === '1' ? 'day' : 'days'}`], ['Status', runway[0]], ['Basis', runwayBasis], ['Delivery', runwayNote]] : [['Stockout Risk', insight.riskLevel ? insight.riskLevel : model.risk === null ? 'Not available' : `${model.risk}%`], ['Stockout Risk Analysis', insight.stockoutAnalysis || 'AI interpretation unavailable'], ['Risk Limitation', insight.riskCaveat || 'Stockout risk is an estimate, not a guarantee.']]), ...(type === 'sales' ? [['Demand Forecast Analysis', insight.demandAnalysis || 'AI interpretation unavailable']] : []), ['Evidence Check', insight.evidenceWarning || 'No concentration warning recorded'], ...summaries.map(([title, text]) => [title, text]), ...(historyOnly ? [['Day', 'Historical Sales'], ...chartPoints.map(point => [point.day, point.historical])] : [['Day', 'Historical Sales', 'Forecasted Demand'], ...model.points.map(point => [point.day, point.historical, point.forecast])])] });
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
    <article ref={root} className={`pi-dialog${type === 'inventory' ? ' pi-inventory-dialog' : ''}`} role="dialog" aria-modal="true" aria-label={`${insight.productName} ${type} insight`} tabIndex={-1} onClick={event => event.stopPropagation()} onKeyDown={event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const controls = [...root.current.querySelectorAll('button:not(:disabled), select:not(:disabled)')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <button className="pi-close" data-no-export aria-label="Close insight" onClick={onClose}><X /></button>
      <header className="pi-header"><div><span className={`pi-badge ${priority?.tone || ''}`}>{insight.demoForecast ? 'LOCAL DEMO — synthetic sales' : priority?.label || 'Product Insight'}</span><h2>{insight.productName}</h2><p className="pi-meta"><Tag size={14} />{insight.sku || 'No SKU'} <b>·</b> <Layers size={15} />{model.category} <b>·</b> <Store size={15} />{model.supplier}</p></div><div className="pi-period"><CalendarClock size={34} /><div><span>{type === 'inventory' ? 'Suggested Order Covers' : 'Forecast Period'}</span><strong>{type === 'inventory' ? `${model.horizon} days of sales` : `Next ${model.horizon} days`}</strong><small>{type === 'inventory' ? 'after the delivery arrives' : null}{type !== 'inventory' && <>{model.forecastDates[0]?.startsWith('D') ? 'Generate again to refresh dates' : `${new Date(model.forecastDates[0] + 'T12:00:00').toLocaleDateString('en-PH', {month:'short', day:'numeric', year:'numeric'})} - ${new Date(model.forecastDates.at(-1) + 'T12:00:00').toLocaleDateString('en-PH', {month:'short', day:'numeric', year:'numeric'})}`}</>}</small></div></div></header>
      <div className="pi-top">
        <section className="pi-summary"><h3><Sparkles /> {summaryIsAi ? 'AI Insight Summary' : 'Insight Summary'} <span className="pi-priority">{priority?.tone === 'danger' ? 'High Priority' : priority?.label || 'Review'}</span></h3>{summaries.map(([title, text, Icon]) => <div className="pi-summary-item" key={title}><span>{createElement(Icon, { size: 28 })}</span><div><h4>{title}</h4><p>{text}</p></div></div>)}</section>
        <section className="pi-chart"><div className="pi-chart-heading"><h3><TrendingUp /> {historyOnly ? 'Historical Sales' : 'Demand Forecast'}</h3><div className="pi-legend"><span>▰ Historical Sales</span>{!historyOnly && <span>● Forecasted Demand</span>}</div></div><p>{type === 'inventory' ? (historyOnly ? 'Actual recorded sales for the last 7 completed days.' : `Recorded sales for the last 7 completed days and estimated daily sales for the next ${model.horizon} days.`) : insight.demandAnalysis || `Estimated daily sales for the next ${model.horizon} days, based on your sales records.`}</p>
          {(model.enoughHistory || (historyOnly && model.history.length > 0)) ? <div className="pi-chart-canvas"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartPoints} margin={{ top: 28, right: 20, left: 0, bottom: 12 }}><CartesianGrid stroke="#e9edf5" /><XAxis dataKey="day" tickFormatter={value => /^\d{4}-/.test(value) ? new Date(`${value}T12:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : value} tick={{ fontSize: 13 }} minTickGap={20} /><YAxis label={{ value: 'Units', angle: -90, position: 'insideLeft', fill: '#738096', fontSize: 13 }} width={54} tick={{ fontSize: 13 }} domain={[0, 'auto']} /><Tooltip contentStyle={{ fontSize: 14 }} formatter={(value, name) => [name === 'Forecasted Demand' ? insightDailyUnits(value) : `${num(value)} units`, name]} />{!historyOnly && <ReferenceLine x={model.forecastDates[0]} stroke="#1765ea" strokeDasharray="5 4" label={{ value: 'Forecast →', position: 'insideTopRight', fill: '#1765ea' }} />}<Bar name="Historical Sales" dataKey="historical" fill="#adcdfc" isAnimationActive={false} />{!historyOnly && <Line name="Forecasted Demand" dataKey="forecast" stroke="#0964ef" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3, fill: '#0964ef' }} isAnimationActive={false} />}</ComposedChart></ResponsiveContainer></div> : <SystemState compact state="empty" title="Not enough sales history" message="Record sales for this product, then generate insights again." />}
          <small>{insight.demoForecast ? 'LOCAL DEMO: bars and forecast use sample FLOOR DRAIN sales. No real transactions or stock changed.' : historyOnly ? 'Each bar shows the number of units sold that day.' : `Bars show actual units sold. ${insight.historySummary?.dailyShapeReason || 'The dotted line is the estimated daily sales for this product.'}`}</small>
        </section>
        {type === 'sales' ? salesConfidence : stockRunway || <section className="pi-risk"><h3><ShieldCheck /> Stockout Risk</h3><div className="pi-ring" style={{ background: needsReview || model.risk === null ? '#e7edf5' : `conic-gradient(#ff526c ${model.risk}%, #ffe6eb 0)` }}><strong>{needsReview || model.risk === null ? 'N/A' : `${num(model.risk)}%`}</strong></div><h4>{needsReview ? 'Risk cannot be rated yet' : type === 'inventory' && insight.riskLevel ? `${insight.riskLevel}${insight.riskLevel === 'Insufficient Data' ? '' : ' estimated stockout risk'}` : model.risk === null ? 'Risk estimate unavailable' : `${model.risk >= 70 ? 'High' : model.risk >= 40 ? 'Moderate' : 'Low'} risk of stockout in the next ${model.horizon} days.`}</h4><p className="pi-risk-caveat">{needsReview ? 'There is not enough sales data to rate this risk yet.' : 'This is an estimate based on current stock and expected sales, not a guarantee.'}</p><p className="pi-risk-note"><AlertTriangle size={23} /><span>{(needsReview ? (model.stock === 0 ? 'Currently out of stock.' : `${num(model.stock)} units currently on hand. Check if these sales will repeat before restocking.`) : insight.stockoutAnalysis) || (model.stock === 0 ? 'Currently out of stock. Restock as soon as possible.' : model.coverage === null ? 'There is not enough data to tell how long the stock will last.' : `Current stock should last ${model.coverage < 1 ? 'less than a day' : `about ${num(Math.round(model.coverage))} ${Math.round(model.coverage) === 1 ? 'day' : 'days'}`} if sales continue as expected, not counting incoming deliveries.`)}</span></p></section>}
      </div>
      {type === 'sales' ? <div className="pi-bottom">
        <section className="pi-next pi-stock-check"><h3><Package /> Stock Check</h3><p>{stockCheck}</p><p className="pi-stock-note">Ordering is handled in Inventory Insights, which uses the same sales records.</p>
          {qualityBox}
          {seasonal && <div className="pi-seasonal"><h4><CalendarClock size={16} /> Seasonal Pattern{insight.seasonality?.category?.scope ? ` · ${insight.seasonality.category.scope}` : ''}</h4>{seasonal.lines.map((line) => <p key={line}>{line}</p>)}</div>}
        </section>
        <section className="pi-details pi-forecast-details"><h3><FileText /> Forecast Details</h3><div className="pi-stats">{salesStats.map(([label, value, tone]) => <div key={label}><span>{label}</span><strong className={tone ? `pi-trend-${tone}` : undefined}>{value}</strong></div>)}</div></section>
      </div> : <div className="pi-bottom">
        <section className="pi-next pi-stock-check"><h3><Lightbulb /> Why This Action</h3><p>{actionReason}</p>{insight.watchOut && <p className="pi-watch"><AlertTriangle size={18} /><span>{insight.watchOut}</span></p>}{qualityBox}</section>
        <section className="pi-details pi-forecast-details"><h3><Package /> Stock Details</h3><div className="pi-stats">{stockStats.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></section>
      </div>}
      <footer className="pi-footer" data-no-export><div className="pi-export-control">{canExport && <><button aria-expanded={exportMenu} disabled={exporting.processing} onClick={() => setExportMenu(!exportMenu)}><FileText size={21} />{exporting.processing ? 'Preparing report...' : 'Export Report'}<ChevronDown size={18} /></button>{exportMenu && <div className="pi-export-menu"><button onClick={() => exportReport('html')}>Report with graph (HTML / Print to PDF)</button><button onClick={() => exportReport('csv')}>Data spreadsheet (Excel)</button></div>}</>}</div><div><button onClick={onClose}>Close</button>{type === 'inventory' && action.kind !== 'movement' && <button className="pi-primary" disabled={!available || (typeof navigator !== 'undefined' && !navigator.onLine)} title={insight.demoForecast ? 'Demo forecast cannot create a real order' : !available ? 'Product access or permission is required' : ''} onClick={() => runInsightNextStep(navigate, action, product, insight)}><ShoppingCart size={19} />{action.label}{action.kind === 'purchase' ? ` (${num(action.quantity)} units)` : ''}</button>}</div></footer>
      {message && <p className="pi-status" role="status" data-no-export>{message}</p>}
      {exporting.error && <div data-no-export><SystemState compact state="error" title="Report could not be exported" message={getErrorMessage(exporting.error, 'Your insight is still available. Try exporting again.')} actionLabel="Retry export" onAction={() => exportReport()} /></div>}
    </article>
  </div></div>, document.body);
}
