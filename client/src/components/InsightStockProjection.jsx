import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Legend } from 'recharts';

export default function InsightStockProjection({ stock, demand, reorder, days }) {
  const horizon = Math.max(1, Number(days) || 7);
  const daily = Math.max(0, Number(demand) || 0) / horizon;
  const data = Array.from({ length: horizon }, (_, index) => ({
    day: `Day ${index + 1}`,
    demand: Number(daily.toFixed(2)),
    stock: Number(Math.max(0, (Number(stock) || 0) - daily * (index + 1)).toFixed(2))
  }));
  return <section className="insight-stock-projection">
    <h4>Demand vs. Stock Forecast <small>(Next {horizon} days)</small></h4>
    <p>Projection assumes even daily demand and no incoming stock.</p>
    <ResponsiveContainer width="100%" height={210}>
      <LineChart data={data} margin={{ top: 16, right: 18, bottom: 8, left: 4 }}>
        <CartesianGrid vertical={false} stroke="#e8edf3" strokeDasharray="3 3" />
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={20} axisLine={false} tickLine={false} tickMargin={10} padding={{ left: 8, right: 8 }} />
        <YAxis width={48} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(value) => Intl.NumberFormat('en', { notation: 'compact' }).format(value)} axisLine={false} tickLine={false} tickCount={5} padding={{ bottom: 8 }} domain={[0, (max) => Math.ceil(Math.max(max, Number(reorder) || 0, 1) * 1.15)]} />
        <Tooltip formatter={(value, name) => [Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 }), name]} contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }} />
        <Legend iconType="plainline" iconSize={18} wrapperStyle={{ fontSize: 11, paddingTop: 12 }} />
        <ReferenceLine y={Number(reorder) || 0} stroke="#d99a16" strokeDasharray="5 4" />
        <Line name="Daily demand" dataKey="demand" stroke="#3985f7" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3, fill: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        <Line name="Projected stock" dataKey="stock" stroke="#f45d70" strokeWidth={2} dot={{ r: 2, fill: '#f45d70' }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
    <small>Amber dashed line: reorder point ({Number(reorder || 0).toLocaleString()}). Quantities in units.</small>
  </section>;
}
