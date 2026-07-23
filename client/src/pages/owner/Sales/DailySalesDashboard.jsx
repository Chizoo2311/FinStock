import React, { useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import '../CSS/SalesReport.css';

const TABS = [
  'Daily Sales',
  'Monthly Trend',
  'By Category',
  'Top Products',
  'Returns Summary',
  'Cash Summary'
];

const mockDailySales = [
  { date: 'Jan 10', value: 12500 },
  { date: 'Jan 11', value: 18200 },
  { date: 'Jan 12', value: 15200 },
  { date: 'Jan 13', value: 22100 },
  { date: 'Jan 14', value: 19500 },
  { date: 'Jan 15', value: 24800 }
];

const formatPeso = (value) => Number(value || 0).toLocaleString('en-PH');

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const { date, value } = payload[0].payload || {};
  return (
    <div className="daily-sales-tooltip">
      <div className="daily-sales-tooltip-date">{date}</div>
      <div className="daily-sales-tooltip-value">Sales (₱) : {value}</div>
    </div>
  );
};

const CustomLegend = () => (
  <div className="daily-sales-legend">
    <span className="daily-sales-legend-line">
      <span className="daily-sales-legend-dot" />
    </span>
    <span>Sales (₱)</span>
  </div>
);

const DailySalesDashboard = ({ data, showTabs = true }) => {
  const [activeTab, setActiveTab] = useState('Daily Sales');
  const chartData = useMemo(() => (Array.isArray(data) && data.length ? data : mockDailySales), [data]);
  const dataMax = useMemo(
    () => Math.max(0, ...chartData.map((item) => Number(item?.value || 0))),
    [chartData]
  );
  const axisMax = dataMax;
  const yTicks = useMemo(() => {
    if (!axisMax) return [0];
    return [0, axisMax * 0.25, axisMax * 0.5, axisMax * 0.75, axisMax];
  }, [axisMax]);

  return (
    <div className="sales-dashboard">
      {showTabs && (
        <div className="report-tabs">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      )}

      <div className="daily-sales-card">
        <div className="daily-sales-card-title">Daily Sales Trend</div>
        <div className="daily-sales-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 12, right: 32, left: 16, }}>
              <CartesianGrid stroke="#d5dbe6" strokeDasharray="4 6" vertical={false} />
              <XAxis
                dataKey="date"
                axisLine={{ stroke: '#94a3b8' }}
                tickLine={{ stroke: '#94a3b8' }}
                tick={{ fill: '#64748b', fontSize: 12 }}
                padding={{ left: 8, right: 16 }}
                tickMargin={12}
              />
              <YAxis
                ticks={yTicks}
                domain={[0, axisMax || 0]}
                axisLine={{ stroke: '#94a3b8' }}
                tickLine={{ stroke: '#94a3b8' }}
                tick={{ fill: '#64748b', fontSize: 12 }}
                interval={0}
                allowDecimals={false}
                tickFormatter={formatPeso}
                width={82}
              />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ stroke: '#cbd5e1', strokeWidth: 1 }}
              />
              <Line
                type="monotone"
                dataKey="value"
                name="Sales (₱)"
                stroke="#0f2f66"
                strokeWidth={3}
                dot={{ r: 4, fill: '#0f2f66', stroke: '#0f2f66', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: '#0f2f66', stroke: '#0f2f66', strokeWidth: 2 }}
              />
              <Legend
                verticalAlign="bottom"
                align="center"
                content={<CustomLegend />}
                wrapperStyle={{ width: '100%', display: 'flex', justifyContent: 'center', paddingTop: '8px' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default DailySalesDashboard;
