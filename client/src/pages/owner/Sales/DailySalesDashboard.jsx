import { useUrlTab } from '../../../hooks/useUrlTab';
import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import '../CSS/SalesReport.css';

const TABS = [
  'Daily Sales',
  'Monthly Trend',
  'By Category',
  'Top Products',
  'Replacements Summary'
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
      <div className="daily-sales-tooltip-value">Sales : ₱{formatPeso(value)}</div>
    </div>
  );
};

const DailySalesDashboard = ({ data, showTabs = true }) => {
  const [activeTab, setActiveTab] = useUrlTab('Daily Sales', TABS, 'salesChartTab');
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
        <div className="daily-sales-card-header">
          <div className="daily-sales-card-title">Daily Sales Trend</div>
          <p className="daily-sales-card-subtitle">Sales for the selected period</p>
        </div>
        <div className="daily-sales-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 12, right: 32, left: 16 }}>
              <defs>
                <linearGradient id="dailySalesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2f80c9" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#2f80c9" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#d8e0ea" strokeDasharray="4 5" vertical={false} />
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
                cursor={{ stroke: '#9db7d4', strokeDasharray: '4 4' }}
                wrapperStyle={{ outline: 'none' }}
              />
              <Area
                type="monotone"
                dataKey="value"
                name="Sales (₱)"
                stroke="#2f80c9"
                strokeWidth={3}
                fill="url(#dailySalesFill)"
                dot={{ r: 4, fill: '#2f80c9', stroke: '#ffffff', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: '#f5b51b', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default DailySalesDashboard;
