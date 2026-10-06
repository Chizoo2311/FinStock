import { createElement, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Package, Wallet, AlertTriangle, TrendingDown, BarChart3, Download } from 'lucide-react';
import { InlineEmptyState, TableStateRow } from '../../../components/SystemState';
import useOutsidePieTooltip from '../../../hooks/useOutsidePieTooltip';
import './InventorySummary.css';

const money = (value) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(Number(value) || 0);
const number = (value) => Number(value || 0).toLocaleString();

export default function InventorySummary({ access, items, value, health, categories, attention, movement, trend, fastest, valueProducts, procurement, period, periodControls, onProduct, onOrder, onExport }) {
  const [attentionLimit, setAttentionLimit] = useState(5);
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
    { label: 'Total products', value: number(items.length), note: 'Active SKUs', icon: Package, tone: 'products' },
    { label: 'Units in stock', value: number(unitsInStock), note: 'All categories', icon: BarChart3, tone: 'units' },
    { label: 'Total inventory value', value: money(value), note: 'At cost price', icon: Wallet, tone: 'value' },
    { label: 'Low stock items', value: number(health.low), note: 'Need attention', icon: AlertTriangle, tone: 'warning' },
    { label: 'Out of stock', value: number(health.out), note: 'Zero on hand', icon: TrendingDown, tone: 'danger' },
  ];
  return <div className="inventory-summary-dashboard inventory-overview">
    <header className="inventory-overview-heading"><div><h2>Inventory Summary</h2><p>Current stock health, inventory value, and the activity that needs your attention.</p></div><div className="inventory-summary-actions">{periodControls}{access.export && (<button type="button" className="inventory-summary-export" onClick={onExport}><Download size={16} /> Export summary</button>)}</div></header>
    {!items.length && <InlineEmptyState icon={Package} title="No active inventory products" message="Add products in Product Catalog to build your inventory overview." />}
    {access.overview && (<div className="inventory-overview-cards">{cards.map(({ label, value: displayValue, note, icon, tone }) => <section className={`inventory-overview-card ${tone || ''}`} key={label}><div><span>{label}</span>{createElement(icon, { size: 19 })}</div><strong>{displayValue}</strong><p>{note}</p></section>)}</div>)}
    {access.category || access.health && (<div className="inventory-overview-grid inventory-snapshot-charts">
      {access.category && (<section className="ir-summary-panel">
        <h3>Inventory by Category</h3>
        <p>Stock quantity per category, showing where inventory is concentrated.</p>
        {categoryRows.length ? <div className="inventory-category-scroll" tabIndex={0} role="region" aria-label="Inventory quantity by category">
          <div style={{ width: '100%', minWidth: Math.max(450, categoryRows.length * 75), height: 270 }}>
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
    </div>)}
    {access.movement || access.procurement && (<div className="inventory-section-title inventory-period-heading"><div><span className="inventory-eyebrow">PERIOD ACTIVITY</span><h3>{period}</h3><p>Movement dates and purchase order creation dates follow the selected period.</p></div></div>)}
    {access.movement && (<section className="ir-summary-panel inventory-trend-panel">
      <div className="inventory-section-title"><h3>Stock Movement Trend</h3><span className="inventory-peak-volume">Peak daily volume: {number(peakDailyVolume)}</span></div>
      <p>Daily totals for Stock In, Stock Out, and Adjustment. Showing dates with recorded activity.</p>
      {activeTrend.length ? <div className="inventory-movement-chart"><ResponsiveContainer width="100%" height="100%">
        <AreaChart data={activeTrend} margin={{ top: 20, right: 18, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#d5e2f3" />
          <XAxis dataKey="label" minTickGap={35} tick={{ fontSize: 12, fill: '#7186a5' }} tickLine={false} axisLine={{ stroke: '#d5e2f3' }} />
          <YAxis tickFormatter={number} tick={{ fontSize: 12, fill: '#7186a5' }} width={60} tickLine={false} axisLine={{ stroke: '#d5e2f3' }} />
          <Tooltip formatter={(v) => number(v)} />
          <Legend iconType="circle" wrapperStyle={{ paddingTop: 16 }} />
          <Area type="monotone" dataKey="adjustment" name="Adjustment" stroke="#326bff" fill="#326bff" fillOpacity={0.04} strokeWidth={3} dot={activeTrend.length === 1} />
          <Area type="monotone" dataKey="stockIn" name="Stock In" stroke="#00ad60" fill="#00ad60" fillOpacity={0.05} strokeWidth={3} dot={activeTrend.length === 1} />
          <Area type="monotone" dataKey="stockOut" name="Stock Out" stroke="#ed5b0b" fill="#ed5b0b" fillOpacity={0.03} strokeWidth={3} dot={activeTrend.length === 1} />
        </AreaChart>
      </ResponsiveContainer></div> : <InlineEmptyState title="No stock movements in this period" message="Choose another period to review earlier activity." />}
      <div className="inventory-trend-totals">Stock in: {number(movement.stockInUnits)} units ? Stock out: {number(movement.stockOutUnits)} units ? Adjustments: {number(movement.adjustmentCount)} records (absolute units in chart)</div>
    </section>)}
    {access.attention && (<section className="ir-summary-panel"><div className="inventory-section-title"><div><h3>Products Requiring Attention</h3><p>Out-of-stock products first. Check incoming stock before reordering.</p></div><span className="inventory-count">{number(attention.length)} products</span></div><div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Product</th><th>On hand</th><th>Reorder level</th><th>Incoming</th><th>Status</th><th>Details</th></tr></thead><tbody>{attention.slice(0, attentionLimit).map((row) => <tr key={row.productId || row.sku || row.name}><td><strong>{row.name}</strong><small className="inventory-cell-note">{row.sku}</small></td><td>{number(row.currentStock)}</td><td>{number(row.minimumLevel)}</td><td>{number(row.pendingPurchaseOrderQty)}</td><td><span className={`ir-attention-badge ${row.statusTone}`}>{row.statusLabel}</span></td><td><button type="button" className="inventory-text-button" onClick={() => onProduct(row)} aria-label={`Review ${row.name}`}>Review</button></td></tr>)}{!attention.length && <TableStateRow colSpan={6} state="empty" title={items.length ? 'Stock levels look healthy' : 'No products to review'} message={items.length ? 'All active products are above their reorder levels.' : 'Add products in Product Catalog to start tracking stock.'} />}</tbody></table></div>{attention.length > attentionLimit && <div className="ir-attention-footer"><span>Showing {attentionLimit} of {attention.length}</span><button type="button" onClick={() => setAttentionLimit((limit) => limit + 5)}>Show 5 more</button></div>}</section>)}
    {access.procurement && (<section className="ir-summary-panel"><h3>Procurement overview</h3><p>Orders created in this period; delivery status is current. Committed spend excludes cancelled orders.</p>{!procurement ? <InlineEmptyState title="Procurement data unavailable" message="Reload the report to retrieve purchase order information." /> : <><div className="inventory-inline-metrics inventory-procurement-metrics"><div><span>Committed spend</span><strong>{money(procurement.procurementSpend)}</strong></div><div><span>Outstanding orders</span><strong>{number(outstanding.length)}</strong></div><div><span>Delayed orders</span><strong className={delayed.length ? 'inventory-danger' : ''}>{number(delayed.length)}</strong></div><div><span>Expected within 7 days</span><strong>{number(upcoming.length)}</strong></div></div><div className="reports-table-wrapper"><table className="reports-table"><thead><tr><th>Priority purchase orders</th><th>Supplier</th><th>Expected delivery</th><th>Status</th><th>Details</th></tr></thead><tbody>{priorityOrders.map((order) => <tr key={order.id || order.poNumber}><td><strong>{order.poNumber}</strong></td><td>{order.supplier}</td><td>{order.expectedDate ? new Date(order.expectedDate).toLocaleDateString() : 'Not set'}</td><td><span className={`ir-attention-badge ${order.delayed ? 'out' : 'low'}`}>{order.delayed ? `${Math.abs(order.daysUntil)} days overdue` : order.receivingStatus}</span></td><td><button type="button" disabled={!order.id} className="inventory-text-button" onClick={() => onOrder(order)} aria-label={`Review ${order.poNumber}`}>Review</button></td></tr>)}{!priorityOrders.length && <TableStateRow colSpan={5} state="empty" title="No outstanding orders in this period" message="Choose another period to review other purchase orders." />}</tbody></table></div>{priorityOrders.length > 0 && <p className="inventory-list-footnote">Showing {priorityOrders.length} of {outstanding.length} outstanding orders, with delayed deliveries first.</p>}</>}</section>)}
    {access.highlights && (<details className="ir-summary-panel inventory-extra-details"><summary>Product highlights <span>Top 5 by stock out and inventory value</span></summary><div className="inventory-overview-grid"><section><h3>Most stock out</h3><p>Quantity issued in the selected period; includes non-sale stock outs.</p>{fastest.length ? <ol className="inventory-ranking">{fastest.slice(0, 5).map((row) => <li key={row.key}><span>{row.product}</span><strong>{number(row.stockOut)}</strong></li>)}</ol> : <InlineEmptyState title="No stock out in this period" />}</section><section><h3>Highest inventory value</h3><p>Current on-hand stock at cost.</p>{valueProducts.some((row) => row.inventoryValue > 0) ? <ol className="inventory-ranking">{valueProducts.filter((row) => row.inventoryValue > 0).slice(0, 5).map((row) => <li key={row.productId || row.sku || row.name}><button type="button" className="inventory-text-button" onClick={() => onProduct(row)}>{row.name}</button><strong>{money(row.inventoryValue)}</strong></li>)}</ol> : <InlineEmptyState title="No stock value to rank" />}</section></div></details>)}
  </div>;
}
