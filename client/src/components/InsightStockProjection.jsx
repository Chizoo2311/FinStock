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
    <ResponsiveContainer width="100%" height={170}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="#edf2f7" />
        <XAxis dataKey="day" tick={{ fontSize: 10 }} minTickGap={20} axisLine={false} tickLine={false} />
        <YAxis width={38} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, (max) => Math.max(max, Number(reorder) || 0, 1)]} />
        <Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
        <ReferenceLine y={Number(reorder) || 0} stroke="#ffba22" strokeDasharray="5 4" />
        <Line name="Forecast daily demand" dataKey="demand" stroke="#3985f7" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line name="Projected stock" dataKey="stock" stroke="#f45d70" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
    <small>Dashed line: reorder point ({reorder || 0})</small>
  </section>;
}
