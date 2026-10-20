import '../../../components/ReportHeaderActions.css';
import { createElement, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewIcon from '../../../components/ViewIcon';
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ChevronRight, X, Package, Wallet, AlertTriangle, ArrowDown, ArrowUpRight, Layers, Download, CircleAlert, Truck, List, ShoppingBag, Clock, ArrowLeftRight, ChartNoAxesColumnIncreasing, Lightbulb } from 'lucide-react';
import { InlineEmptyState, TableStateRow } from '../../../components/SystemState';
import useOutsidePieTooltip from '../../../hooks/useOutsidePieTooltip';
import '../../../styles/pages/InventorySummary.css';

const money = (value) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(Number(value) || 0);
const number = (value) => Number(value || 0).toLocaleString();
const plural = (count, word) => `${number(count)} ${word}${Number(count) === 1 ? '' : 's'}`;
// Supplier quality detail: the server sends one entry per product and case type; show one line per product.
const itemsByProduct = (entries) => {
  const products = new Map();
  for (const entry of entries) {
    const key = entry.sku || entry.product;
    const row = products.get(key) || { product: entry.product, sku: entry.sku, Replacement: null, Exchange: null, reasons: [], likely: false, units: 0, caseList: [] };
    row.caseList.push(...(Array.isArray(entry.caseList) ? entry.caseList : []));
    row[entry.type] = { units: entry.units, cases: entry.cases };
    if (entry.mainReason && !row.reasons.includes(entry.mainReason)) row.reasons.push(entry.mainReason);
    row.likely = row.likely || entry.likely;
    row.units += entry.units;
    products.set(key, row);
  }
  for (const row of products.values()) row.caseList.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  return [...products.values()].sort((a, b) => b.units - a.units);
};

// The replacement and exchange cases behind one product's numbers, each linking to Item Replacements.
function SupplierCasesDialog({ view, onClose }) {
  const ref = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  const { item, supplier } = view;
  return <dialog ref={ref} className="sq-cases-dialog" aria-labelledby="sq-cases-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header>
      <div><h3 id="sq-cases-title">{item.product}</h3><p>{item.sku ? `SKU ${item.sku} · ` : ''}Supplier: {supplier}</p></div>
      <button type="button" className="sq-cases-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
    </header>
    <div className="sq-cases-body">
      {item.caseList.length ? <table>
        <thead><tr><th>Case</th><th>Date</th><th>Type</th><th>Units</th><th>Reason</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
        <tbody>{item.caseList.map((entry) => <tr key={`${entry.id}-${entry.type}`}>
          <td><strong>{entry.code}</strong></td>
          <td>{entry.date ? new Date(entry.date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td>
          <td><span className={`sq-chip ${entry.type === 'Exchange' ? 'exchange' : 'replacement'}`}>{entry.type}</span></td>
          <td>{number(entry.units)}</td>
          <td>{entry.reasons?.length ? entry.reasons.join(', ') : '—'}</td>
          <td>{entry.status || '—'}</td>
          <td><button type="button" className="sq-cases-open" onClick={() => navigate(`/sales/returns-refunds?replacement=${encodeURIComponent(entry.id)}`)}>Open</button></td>
        </tr>)}</tbody>
      </table> : <InlineEmptyState title="No case details" />}
    </div>
  </dialog>;
}

export default function InventorySummary({ access, items, value, health, categories, attention, movement, trend, fastest, valueProducts, procurement, period, periodControls, onProduct, onOrder, onExport }) {
  const [attentionLimit, setAttentionLimit] = useState(5);
  // Supplier quality: suppliers whose replaced and exchanged items are listed under their rows (several can be open).
  const [openSuppliers, setOpenSuppliers] = useState(() => new Set());
  const [caseView, setCaseView] = useState(null);
  const toggleSupplier = (supplier) => setOpenSuppliers((current) => {
    const next = new Set(current);
    if (next.has(supplier)) next.delete(supplier); else next.add(supplier);
    return next;
  });
  const { pieEvents, tooltipProps: pieTooltipProps } = useOutsidePieTooltip();
  const activeTrend = trend.filter((day) => day.stockIn || day.stockOut || day.adjustment);
  const peakDailyVolume = activeTrend.reduce((peak, day) => Math.max(peak, day.stockIn + day.stockOut + day.adjustment), 0);
  const orders = procurement?.orderReports || [];
  const outstanding = orders.filter((order) => order.outstanding);
  const delayed = outstanding.filter((order) => order.delayed);
  const upcoming = outstanding.filter((order) => order.daysUntil != null && order.daysUntil >= 0 && order.daysUntil <= 7);
  const priorityOrders = [...outstanding].sort((a, b) => Number(b.delayed) - Number(a.delayed) || (a.daysUntil ?? Infinity) - (b.daysUntil ?? Infinity)).slice(0, 5);
  const categoryRows = [...categories].sort((a, b) => b.units - a.units);
  const unitsInStock = categories.reduce((total, row) => total + row.units, 0);
  const healthRows = [
    { key: 'good', name: 'Sufficient', label: 'Sufficient', color: '#00ad60', value: health.good },
    { key: 'low', name: 'Low Stock', label: 'Low Stock', color: '#e99a00', value: health.low },
    { key: 'out', name: 'Out of Stock', label: 'Out of Stock', color: '#ed0030', value: health.out },
  ];
  const cards = [
    { label: 'Total Products', value: number(items.length), note: 'Active SKUs', icon: Package, tone: 'products' },
    { label: 'Units in Stock', value: number(unitsInStock), note: 'All categories', icon: Layers, tone: 'units' },
    { label: 'Total Inventory Value', value: money(value), note: 'At cost price', icon: Wallet, tone: 'value' },
    ...(access.movement ? [{ label: 'Stock In (Received)', value: number(movement.stockInUnits), note: 'units', icon: ArrowDown, tone: 'received' },
    { label: 'Stock Out (Issued)', value: number(movement.stockOutUnits), note: 'units', icon: ArrowUpRight, tone: 'danger' }] : []),
  ];
  return <div className="inventory-summary-dashboard inventory-overview inventory-reference">
    <section className="ir-summary-panel inventory-reference-snapshot"><header className="inventory-overview-heading"><div><h2>Inventory Summary</h2><p>Overview of current inventory position and movement for the selected period.</p></div><div className="report-header-actions report-heading-actions"><div className="inventory-summary-actions">{periodControls}{access.export && (<button type="button" className="inventory-summary-export" onClick={onExport}><Download size={16} /> Export summary</button>)}</div></div></header>
    {!items.length && <InlineEmptyState icon={Package} title="No active inventory products" message="Add products in Product Catalog to build your inventory overview." />}
    {access.overview && (<div className="inventory-overview-cards">{cards.map(({ label, value: displayValue, note, icon, tone }) => <section className={`inventory-overview-card ${tone || ''}`} key={label}><div>{createElement(icon, { size: 19, "aria-hidden": true })}<span>{label}</span></div><strong>{displayValue}</strong><p>{note}</p></section>)}</div>)}
    </section>
    {(access.category || access.health) && (<details className="inventory-reference-breakdown"><summary>Category &amp; health breakdown</summary><div className="inventory-overview-grid inventory-snapshot-charts">
      {access.category && (<section className="ir-summary-panel">
        <h3>Inventory by Category</h3>
        <p>Stock quantity per category, showing where inventory is concentrated.</p>
        {categoryRows.length ? <div className="inventory-category-scroll" tabIndex={0} role="region" aria-label="Inventory quantity by category">
          <div className="inventory-category-chart" style={{ minWidth: Math.max(450, categoryRows.length * 75) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryRows} margin={{ top: 20, right: 16, bottom: 5, left: 8 }}>
                <CartesianGrid strokeDasharray="0" vertical={false} stroke="#dce5ef" />
                <XAxis dataKey="category" interval={0} angle={-20} textAnchor="end" height={65} tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={number} width={65} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [number(v), 'Units in stock']} />
                <Bar dataKey="units" fill="#257cdb" radius={[3, 3, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div> : <InlineEmptyState title="No categories to show" message="Add products in Product Catalog to see stock by category." />}
      </section>)}
      {access.health && (<section className="ir-summary-panel">
        <h3>Inventory Health</h3>
        <p>Products by current stock status.</p>
        <div className="inventory-health-layout">
          <div className="inventory-health-doughnut">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart><Pie {...(items.length ? pieEvents : {})} data={items.length ? healthRows.filter((row) => row.value > 0) : [{ value: 1, color: '#e8edf5' }]} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="95%" startAngle={90} endAngle={-270} strokeWidth={1}>
                {(items.length ? healthRows.filter((row) => row.value > 0) : [{ key: 'empty', color: '#e8edf5' }]).map((row) => <Cell key={row.key} fill={row.color} />)}
              </Pie>{items.length > 0 && <Tooltip {...pieTooltipProps} formatter={(v, name) => [`${number(v)} ${Number(v) === 1 ? 'product' : 'products'}`, name]} contentStyle={{ borderRadius: 12, border: '1px solid #dbe4ef', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', maxWidth: 220, whiteSpace: 'normal', overflowWrap: 'anywhere' }} />}</PieChart>
            </ResponsiveContainer>
            <div className="inventory-health-center"><strong>{number(items.length)}</strong><span>products</span></div>
          </div>
          <div className="inventory-health-legend">{healthRows.map((row) => {
            const share = items.length ? row.value / items.length * 100 : 0;
            return <div key={row.key}><div className="inventory-health-label"><span><i style={{ background: row.color }} />{row.label}</span><span><strong>{number(row.value)}</strong> <small>{Math.round(share)}%</small></span></div><div className="inventory-health-track"><span style={{ width: share + '%', background: row.color }} /></div></div>;
          })}</div>
        </div>
      </section>)}
    </div></details>)}
    {(access.movement || access.procurement) && (<div className="inventory-section-title inventory-period-heading"><div><span className="inventory-eyebrow">PERIOD ACTIVITY</span><h3>{period}</h3><p>Movement dates and purchase order creation dates follow the selected period.</p></div></div>)}
    {access.movement && (<section className="ir-summary-panel inventory-trend-panel">
      <div className="inventory-section-title"><h3>Inventory Movement</h3><span className="inventory-peak-volume">Peak daily volume: {number(peakDailyVolume)}</span></div>
      <p>Daily totals for Stock In, Stock Out, and Adjustment.</p>
      <div className="inventory-reference-movement">{[
        [Package, movement.stockInUnits, 'Units received', 'received'],
        [ArrowUpRight, movement.stockOutUnits, 'Units issued', 'danger'],
        [ArrowLeftRight, movement.adjustmentCount, 'Adjustments', 'units'],
        [ChartNoAxesColumnIncreasing, movement.stockInUnits - movement.stockOutUnits, 'Net movement (in - out)', 'received'],
      ].map(([icon, amount, label, tone]) => <div className={tone} key={label}>{createElement(icon, { size: 19, 'aria-hidden': true })}<div><strong>{label.startsWith('Net') && amount > 0 ? '+' : ''}{number(amount)}</strong><span>{label}</span></div></div>)}</div>
      {activeTrend.length ? <div className="inventory-movement-chart"><ResponsiveContainer width="100%" height="100%">
        <AreaChart data={trend} margin={{ top: 20, right: 18, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#d5e2f3" />
          <XAxis dataKey="label" minTickGap={35} tick={{ fontSize: 12, fill: '#7186a5' }} tickLine={false} axisLine={{ stroke: '#d5e2f3' }} />
          <YAxis tickFormatter={number} tick={{ fontSize: 12, fill: '#7186a5' }} width={60} tickLine={false} axisLine={{ stroke: '#d5e2f3' }} />
          <Tooltip formatter={(v) => number(v)} />
          <Legend iconType="circle" wrapperStyle={{ paddingTop: 16 }} />
          <Area type="monotone" dataKey="adjustment" name="Adjustment" stroke="#326bff" fill="#326bff" fillOpacity={0.04} strokeWidth={2} dot={activeTrend.length === 1} />
          <Area type="monotone" dataKey="stockIn" name="Stock In" stroke="#00ad60" fill="#00ad60" fillOpacity={0.05} strokeWidth={2} dot={activeTrend.length === 1} />
          <Area type="monotone" dataKey="stockOut" name="Stock Out" stroke="#ed5b0b" fill="#ed5b0b" fillOpacity={0.03} strokeWidth={2} dot={activeTrend.length === 1} />
        </AreaChart>
      </ResponsiveContainer></div> : <InlineEmptyState title="No stock movements in this period" message="Choose another period to review earlier activity." />}

    </section>)}
    {access.attention && (<section className="ir-summary-panel"><div className="inventory-section-title"><div><h3>Stock Health & Exceptions</h3><p>Items that need attention based on current stock levels and incoming orders.</p></div><span className="inventory-count">{number(attention.length)} products</span></div><div className="inventory-reference-health">{[
      [AlertTriangle, attention.filter(row => row.statusTone === 'low').length, 'Low stock items', 'Need attention', 'warning'],
      [CircleAlert, attention.filter(row => row.statusTone === 'out').length, 'Out of stock items', 'Zero on hand', 'danger'],
      [Truck, attention.filter(row => row.statusTone === 'out' && row.pendingPurchaseOrderQty > 0).length, 'Incoming for OOS', 'Products with incoming stock', 'units'],
      [List, attention.length, 'Total requiring attention', 'Review items below', 'neutral'],
    ].map(([icon, amount, label, note, tone]) => <div className={tone} key={label}>{createElement(icon, { size: 20, 'aria-hidden': true })}<div><strong>{number(amount)}</strong><span>{label}</span><small>{note}</small></div></div>)}</div><div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Product</th><th>SKU</th><th>On hand</th><th>Reorder level</th><th>Incoming</th><th>Status</th><th>Details</th></tr></thead><tbody>{attention.slice(0, attentionLimit).map((row) => <tr key={row.productId || row.sku || row.name}><td><strong>{row.name}</strong></td><td>{row.sku || "Not set"}</td><td>{number(row.currentStock)}</td><td>{number(row.minimumLevel)}</td><td>{number(row.pendingPurchaseOrderQty)}</td><td><span className={`ir-attention-badge ${row.statusTone}`}>{row.statusLabel}</span></td><td><button type="button" className="inventory-text-button" onClick={() => onProduct(row)} aria-label={`Review ${row.name}`}>Review</button></td></tr>)}{!attention.length && <TableStateRow colSpan={7} state="empty" title={items.length ? 'Stock levels look healthy' : 'No products to review'} message={items.length ? 'All active products are above their reorder levels.' : 'Add products in Product Catalog to start tracking stock.'} />}</tbody></table></div>{attention.length > 0 && <div className="ir-attention-footer"><span>Showing {Math.min(attentionLimit, attention.length)} of {attention.length} products</span>{attention.length > attentionLimit && <button type="button" onClick={() => setAttentionLimit((limit) => limit + 5)}>Show 5 more</button>}</div>}</section>)}
    {access.procurement && (<section className="ir-summary-panel"><h3>Procurement Performance</h3><p>Orders created in this period; delivery status is current. Committed spend excludes cancelled orders.</p>{!procurement ? <InlineEmptyState title="Procurement data unavailable" message="Reload the report to retrieve purchase order information." /> : <><div className="inventory-reference-procurement">{[
      [ShoppingBag, money(procurement.procurementSpend), 'Committed spend', 'units'],
      [Clock, number(outstanding.length), 'Outstanding orders', 'warning'],
      [CircleAlert, number(delayed.length), 'Delayed orders', 'danger'],
      [Package, number(upcoming.length), 'Expected within 7 days', 'received'],
      [Clock, 'Unavailable', 'On-time delivery rate', 'value'],
    ].map(([icon, amount, label, tone]) => <div className={tone} key={label}>{createElement(icon, { size: 20, 'aria-hidden': true })}<div><span>{label}</span><strong>{amount}</strong></div></div>)}</div><div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Priority purchase orders</th><th>Supplier</th><th>Expected delivery</th><th>Status</th><th>Details</th></tr></thead><tbody>{priorityOrders.map((order) => <tr key={order.id || order.poNumber}><td><strong>{order.poNumber}</strong></td><td>{order.supplier}</td><td>{order.expectedDate ? new Date(order.expectedDate).toLocaleDateString() : 'Not set'}</td><td><span className={`ir-attention-badge ${order.delayed ? 'out' : 'low'}`}>{order.delayed ? `${Math.abs(order.daysUntil)} days overdue` : order.receivingStatus}</span></td><td><button type="button" disabled={!order.id} className="inventory-text-button" onClick={() => onOrder(order)} aria-label={`Review ${order.poNumber}`}>Review</button></td></tr>)}{!priorityOrders.length && <TableStateRow colSpan={5} state="empty" title="No outstanding orders in this period" message="Choose another period to review other purchase orders." />}</tbody></table></div>{priorityOrders.length > 0 && <p className="inventory-list-footnote">Showing {priorityOrders.length} of {outstanding.length} outstanding orders, with delayed deliveries first.</p>}
      {(procurement.supplierPerformance || []).length > 0 && <div className="supplier-quality">
        <h4>Supplier quality</h4>
        <p>Units replaced by customers in this period, by the supplier they came from, compared with the units received from that supplier on this period's orders.</p>
        <div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Supplier</th><th>Orders</th><th>Units received</th><th>Units replaced</th><th>Replacement rate</th></tr></thead><tbody>
          {[...procurement.supplierPerformance].sort((a, b) => (b.replacedUnits || 0) - (a.replacedUnits || 0) || b.spend - a.spend).map((row) => {
            const replacedItems = Array.isArray(row.replacedItems) ? row.replacedItems : [];
            const open = openSuppliers.has(row.supplier) && replacedItems.length > 0;
            const detailsId = `supplier-quality-items-${row.supplier.replace(/[^A-Za-z0-9]+/g, '-')}`;
            return [<tr key={row.supplier} className={open ? 'supplier-quality-open' : undefined}>
              <td>{replacedItems.length
                ? <button type="button" className="supplier-quality-toggle" aria-expanded={open} aria-controls={detailsId}
                  onClick={() => toggleSupplier(row.supplier)} title={open ? 'Hide replaced and exchanged items' : 'Show replaced and exchanged items'}>
                  <ChevronRight size={16} aria-hidden="true" /><strong>{row.supplier}</strong>
                </button>
                : <strong>{row.supplier}</strong>}</td>
              <td>{number(row.orders)}</td><td>{number(row.receivedUnits || 0)}</td>
              <td>{number(row.replacedUnits || 0)}{row.replacedUnits > 0 && row.replacementLikely ? <small className="supplier-quality-likely"> likely</small> : null}</td>
              <td>{row.replacementRate === null || row.replacementRate === undefined ? (row.replacedUnits > 0 ? 'No units received this period' : '—')
                : <span className={`ir-attention-badge ${row.replacementRate >= 10 ? 'out' : row.replacementRate >= 5 ? 'low' : 'ok'}`}>{row.replacementRate}%</span>}</td>
            </tr>,
            // One table row per product, in the same columns as the supplier rows: product under Supplier,
            // amounts across Orders to Units replaced, and the reason under Replacement rate.
            ...(open ? itemsByProduct(replacedItems).map((item, index) => <tr key={`${row.supplier}-${item.sku || item.product}`}
              id={index === 0 ? detailsId : undefined} className={`sq-item-row${index === 0 ? ' first' : ''}`}>
              <td className="sq-product"><strong>{item.product}</strong>{item.sku ? <small>SKU {item.sku}</small> : null}</td>
              <td colSpan={3}><div className="sq-counts">
                {item.Replacement && <span className="sq-chip replacement">Replaced: {plural(item.Replacement.units, 'unit')} ({plural(item.Replacement.cases, 'case')})</span>}
                {item.Exchange && <span className="sq-chip exchange">Exchanged: {plural(item.Exchange.units, 'unit')} ({plural(item.Exchange.cases, 'case')})</span>}
                {item.likely && <small className="supplier-quality-likely">likely supplier</small>}
              </div></td>
              <td><div className="sq-reason-cell">
                <div className="sq-reason"><span>Reason</span>{item.reasons.length ? item.reasons.join(', ') : 'Not recorded'}</div>
                <button type="button" className="sq-view" onClick={() => setCaseView({ item, supplier: row.supplier })}
                  aria-label={`View cases for ${item.product} from ${row.supplier}`} title="View cases"><ViewIcon /></button>
              </div></td>
            </tr>) : [])];
          })}
        </tbody></table></div>
        {caseView && <SupplierCasesDialog view={caseView} onClose={() => setCaseView(null)} />}
      </div>}</>}</section>)}
    {access.highlights && (<section className="ir-summary-panel inventory-extra-details"><div className="inventory-section-title"><h3>Product Highlights</h3><span>Top 5 by stock out and inventory value</span></div><div className="inventory-overview-grid"><section><h3>Most stock out</h3><p>Quantity issued in the selected period; includes non-sale stock outs.</p>{fastest.length ? <ol className="inventory-ranking">{fastest.slice(0, 5).map((row) => <li key={row.key}><div className="inventory-reference-ranked"><div><span>{row.product}</span><strong>{number(row.stockOut)}</strong></div><div className="inventory-value-track"><span style={{ width: `${row.stockOut / fastest.reduce((max, item) => Math.max(max, item.stockOut), 1) * 100}%` }} /></div></div></li>)}</ol> : <InlineEmptyState title="No stock out in this period" />}</section><section><h3>Highest inventory value</h3><p>Current on-hand stock at cost.</p>{valueProducts.some((row) => row.inventoryValue > 0) ? <ol className="inventory-ranking">{valueProducts.filter((row) => row.inventoryValue > 0).slice(0, 5).map((row) => <li key={row.productId || row.sku || row.name}><div className="inventory-reference-ranked"><div><button type="button" className="inventory-text-button" onClick={() => onProduct(row)}>{row.name}</button><strong>{money(row.inventoryValue)}</strong></div><div className="inventory-value-track"><span style={{ width: `${row.inventoryValue / valueProducts.reduce((max, item) => Math.max(max, item.inventoryValue), 1) * 100}%` }} /></div></div></li>)}</ol> : <InlineEmptyState title="No stock value to rank" />}</section></div></section>)}
    {(access.movement || access.attention || access.procurement) && <aside className="inventory-reference-insights"><Lightbulb size={24} aria-hidden="true" /><div><strong>Inventory Insights &amp; Exceptions</strong><p>{access.movement && <>Stock inflow {movement.stockInUnits >= movement.stockOutUnits ? 'met or exceeded' : 'was below'} stock outflow during {period}, with a net movement of {number(movement.stockInUnits - movement.stockOutUnits)} units (stock in minus stock out). </>}{access.attention && <>{number(attention.length)} products require attention, including {number(attention.filter(row => row.statusTone === 'out').length)} out-of-stock items. </>}{access.procurement && procurement && <>{number(delayed.length)} outstanding purchase orders are delayed. </>}{access.highlights && fastest[0] && <>{fastest[0].product} has the highest stock-out quantity.</>}</p></div></aside>}
  </div>;
}
