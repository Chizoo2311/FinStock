import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart as RechartsLineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  Activity,
  Calendar,
  ChevronDown,
  Upload,
  TrendingUp,
  TrendingDown,
  ShoppingCart,
  DollarSign,
  RotateCcw,
  Lightbulb,
  AlertTriangle,
  BarChart3,
  Clock,
  Package,
  Sparkles,
  Eye,
  FileText,
  Download,
  X
} from 'lucide-react';
import '../CSS/SalesReport.css';
import { productAPI, salesAPI, insightsAPI } from '../../../services/api';
import DailySalesDashboard from './DailySalesDashboard';

const toDateInputValue = (date) => date.toISOString().slice(0, 10);

const SalesReport = ({ setHeaderActions }) => {
  const [activeTab, setActiveTab] = useState('daily-sales');
  const [dateFilter, setDateFilter] = useState('Last 7 Day Horizon');
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [customDateRange, setCustomDateRange] = useState(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    return {
      start: toDateInputValue(start),
      end: toDateInputValue(end)
    };
  });
  const [customDateDraft, setCustomDateDraft] = useState(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    return {
      start: toDateInputValue(start),
      end: toDateInputValue(end)
    };
  });
  const [isCustomRangeModalOpen, setIsCustomRangeModalOpen] = useState(false);
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [forecastHorizon, setForecastHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  const modalRef = useRef(null);
  const [hoveredMonthlyIndex, setHoveredMonthlyIndex] = useState(null);
  const [hoveredCategoryIndex, setHoveredCategoryIndex] = useState(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setIsLoading(true);
        setLoadError('');
        const [salesData, productData] = await Promise.all([
          salesAPI.getAll(),
          productAPI.getAll()
        ]);
        if (!mounted) return;
        setSales(salesData || []);
        setProducts(productData || []);
      } catch (err) {
        console.error('Failed to load sales report data', err);
        if (!mounted) return;
        setSales([]);
        setProducts([]);
        setLoadError('Failed to load sales report data.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!selectedInsight || !modalRef.current) return;
    modalRef.current.scrollTop = 0;
  }, [selectedInsight]);

  const resolveRange = (filter) => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    const cleanStart = () => start.setHours(0, 0, 0, 0);

    if (filter === 'Custom Range') {
      const customStart = customDateRange.start ? new Date(`${customDateRange.start}T00:00:00`) : null;
      const customEnd = customDateRange.end ? new Date(`${customDateRange.end}T23:59:59.999`) : null;
      const hasValidCustomRange =
        customStart
        && customEnd
        && !Number.isNaN(customStart.getTime())
        && !Number.isNaN(customEnd.getTime())
        && customStart <= customEnd;

      if (hasValidCustomRange) {
        return { start: customStart, end: customEnd };
      }
    }

    switch (filter) {
      case 'Last 7 Day Horizon':
        start.setDate(end.getDate() - 6);
        cleanStart();
        break;
      case 'Last 30 Day Horizon':
        start.setDate(end.getDate() - 29);
        cleanStart();
        break;
      case 'Last 3 Months':
        start.setMonth(end.getMonth() - 2, 1);
        cleanStart();
        break;
      case 'Last 6 Months':
        start.setMonth(end.getMonth() - 5, 1);
        cleanStart();
        break;
      case 'Last Year':
        start.setMonth(end.getMonth() - 11, 1);
        cleanStart();
        break;
      default:
        start.setDate(end.getDate() - 6);
        cleanStart();
        break;
    }

    return { start, end };
  };

  const forecastOptions = [
    { value: '7', label: '7 Day Horizon' },
    { value: '14', label: '14 Day Horizon' },
    { value: '30', label: '30 Day Horizon' }
  ];
  const dateFilterOptions = [
    'Last 7 Day Horizon',
    'Last 30 Day Horizon',
    'Last 3 Months',
    'Last 6 Months',
    'Last Year',
    'Custom Range'
  ];
  const selectedForecastLabel =
    forecastOptions.find((option) => option.value === forecastHorizon)?.label || '7 Day Horizon';
  const hasSelectedForecast = Boolean(forecastHorizon);
  const todayInputValue = toDateInputValue(new Date());
  const customRangeLabel = customDateRange.start && customDateRange.end
    ? `${customDateRange.start} to ${customDateRange.end}`
    : 'Set date range';

  const openCustomRangeModal = () => {
    setCustomDateDraft(customDateRange);
    setIsCustomRangeModalOpen(true);
  };

  const applyCustomRange = () => {
    if (!customDateDraft.start || !customDateDraft.end) return;
    const start = new Date(`${customDateDraft.start}T00:00:00`);
    const end = new Date(`${customDateDraft.end}T23:59:59.999`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return;
    setCustomDateRange(customDateDraft);
    setDateFilter('Custom Range');
    setIsCustomRangeModalOpen(false);
  };

  const isCompletedSale = (sale) => {
    const status = String(sale?.status || '').trim().toLowerCase();
    const hasReplacementItems = Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0;
    const hasIssuedReplacementItems = Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0;
    const isReplacementSale = hasReplacementItems || hasIssuedReplacementItems;
    return ['completed', 'complete', 'paid', 'success', 'successful', 'done'].includes(status)
      || (isReplacementSale && ['approved', 'returned', 'partial return', 'partial-return', 'pending', 'rejected', 'cancelled'].includes(status));
  };

  const normalizeForecast = (forecast) => {
    if (!forecast) return null;
    if (forecast.groups) return forecast;
    const items = Array.isArray(forecast.items) ? forecast.items : [];
    const groups = {
      highDemand: [],
      mediumDemand: [],
      lowDemand: []
    };
    items.forEach((item) => {
      const demandLevel = String(item?.demandLevel || '').toLowerCase();
      if (demandLevel === 'high') groups.highDemand.push(item);
      else if (demandLevel === 'low') groups.lowDemand.push(item);
      else groups.mediumDemand.push(item);
    });
    return { ...forecast, groups };
  };

  const handleGenerateInsights = async () => {
    if (!forecastHorizon) {
      setForecastError('Select an insights horizon to continue.');
      return;
    }

    setForecastLoading(true);
    setForecastError('');

    try {
      const { start, end } = resolveRange(dateFilter);

      // 1. Establish a 14-day history window for the statistical formulas
      const historyDays = 14;
      const historyStart = new Date(end);
      historyStart.setDate(end.getDate() - historyDays + 1);
      historyStart.setHours(0, 0, 0, 0);

      const inRange = sales.filter((s) => {
        const createdAt = s.createdAt ? new Date(s.createdAt) : null;
        return createdAt && createdAt >= start && createdAt <= end && isCompletedSale(s);
      });

      const historyRange = sales.filter((s) => {
        const createdAt = s.createdAt ? new Date(s.createdAt) : null;
        return createdAt && createdAt >= historyStart && createdAt <= end && isCompletedSale(s);
      });

      const productMap = new Map();

      // 2. Initialize the products and attach a blank 14-day array
      inRange.forEach((s) => {
        (s.items || []).forEach((item) => {
          const key = `${item.sku || item.name}`;
          if (!productMap.has(key)) {
            productMap.set(key, {
              productName: item.name || 'Unnamed',
              sku: item.sku || '-',
              unitsSold: 0,
              revenue: 0,
              recentDailySales: Array(historyDays).fill(0) // Initialize with zeros
            });
          }
          const entry = productMap.get(key);
          entry.unitsSold += Number(item.quantity) || 0;
          entry.revenue += Number(item.total) || 0;
        });
      });

      // 3. Populate the 14-day array with actual daily unit sales
      historyRange.forEach((s) => {
        const saleDate = new Date(s.createdAt);
        const dayIndex = Math.floor((saleDate - historyStart) / (1000 * 60 * 60 * 24));

        (s.items || []).forEach((item) => {
          const key = `${item.sku || item.name}`;
          if (productMap.has(key) && dayIndex >= 0 && dayIndex < historyDays) {
            const entry = productMap.get(key);
            entry.recentDailySales[dayIndex] += (Number(item.quantity) || 0);
          }
        });
      });

      // 4. Send the top 20 items to the AI backend
      const reportDataPayload = Array.from(productMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 20);

      const rawData = await insightsAPI.generate({
        horizon: forecastHorizon,
        type: 'sales',
        reportData: reportDataPayload
      });

      const processedForecast = normalizeForecast(rawData);
      setForecastData(processedForecast);
    } catch (error) {
      console.error("AI Insight Error:", error);
      setForecastError('Failed to generate insights. Please check your connection and try again.');
      setForecastData(null);
    } finally {
      setForecastLoading(false);
    }
  };

  const normalizeLookupValue = (value) => String(value || '').trim().toLowerCase();

  const getTrendSeries = (item, horizonOverride) => {
    const horizon = Number(horizonOverride || forecastData?.forecastDays || forecastHorizon || 7);
    if (Array.isArray(item?.trend) && item.trend.length) return item.trend.slice(0, horizon);
    const base = Number(item?.probability || 50);
    const drift = item?.demandLevel === 'High' ? 0.7 : item?.demandLevel === 'Low' ? -0.2 : 0.35;
    return Array.from({ length: horizon }, (_, idx) => {
      const wave = Math.sin((idx / Math.max(horizon - 1, 1)) * Math.PI * 2) * 2;
      return Math.max(1, Math.min(99, Math.round(base + (idx - horizon / 2) * drift + wave)));
    });
  };

  const getTrendBarClass = (value) => {
    if (value >= 80) return 'critical';
    if (value >= 60) return 'elevated';
    return 'stable';
  };

  const getTrendTooltipText = (value, index) => {
    const safeValue = Math.round(Number(value) || 0);
    const band = safeValue >= 80
      ? 'Strong demand'
      : safeValue >= 60
        ? 'Elevated demand'
        : 'Lower demand';
    return `Day ${index + 1}: ${safeValue}% - ${band}`;
  };

  const buildDemandEvolutionData = (item, horizonOverride) => {
    const series = getTrendSeries(item, horizonOverride);
    return series.map((value, index) => ({
      day: `Day ${index + 1}`,
      probability: Number(value) || 0
    }));
  };

  const buildRecentSalesHistoryData = (item, horizonOverride) => {
    const horizon = Number(horizonOverride || forecastData?.forecastDays || forecastHorizon || 7);
    const rawHistory = Array.isArray(item?.recentDailySales) ? item.recentDailySales : [];
    const trimmedHistory = rawHistory.slice(-horizon);
    const paddedHistory = [
      ...Array(Math.max(horizon - trimmedHistory.length, 0)).fill(0),
      ...trimmedHistory
    ];

    return paddedHistory.slice(0, horizon).map((value, index) => ({
      day: `Day ${index + 1}`,
      units: Number(value) || 0
    }));
  };

  const formatChartTooltipLabel = (label) => String(label || '');

  const renderDemandTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload;
    return (
      <div className="insight-inline-tooltip">
        <div className="insight-chart-tooltip-title">{formatChartTooltipLabel(label)}</div>
        <div className="insight-chart-tooltip-line">
          Demand confidence: <strong>{point?.probability ?? 0}%</strong>
        </div>
      </div>
    );
  };

  const renderHistoryTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload;
    return (
      <div className="insight-inline-tooltip">
        <div className="insight-chart-tooltip-title">{formatChartTooltipLabel(label)}</div>
        <div className="insight-chart-tooltip-line">
          Units sold: <strong>{point?.units ?? 0}</strong>
        </div>
      </div>
    );
  };

  const toCsvSafe = (value) => {
    const text = String(value ?? '');
    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  };

  const downloadTextFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadItemReport = (item) => {
    const rows = [
      ['Product', item.productName],
      ['SKU', item.sku || 'N/A'],
      ['Unit', item.unit || 'unit'],
      ['Demand Level', item.demandLevel || 'Moderate'],
      ['Urgency', item.urgencyLabel || 'Soon'],
      ['Expected Total', item.expectedTotal || 0],
      ['Range Low', item.rangeLow || 0],
      ['Range High', item.rangeHigh || 0],
      ['Probability', `${item.probability || 0}%`],
      ['Narrative', item.narrative || ''],
      ['Recommendation', item.recommendation || '']
    ];
    const csv = rows.map((row) => row.map((cell) => toCsvSafe(cell)).join(',')).join('\n');
    downloadTextFile(`sales-insight-${item.sku || item.productId || 'report'}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const downloadForecastReport = () => {
    const items = forecastData?.items || [];
    if (!items.length) return;
    const headers = [
      'Product',
      'SKU',
      'Unit',
      'Demand Level',
      'Urgency',
      'Expected Total',
      'Range Low',
      'Range High',
      'Probability',
      'Recommendation'
    ];
    const rows = items.map((item) => ([
      item.productName,
      item.sku || '',
      item.unit || 'unit',
      item.demandLevel || 'Moderate',
      item.urgencyLabel || 'Soon',
      item.expectedTotal || 0,
      item.rangeLow || 0,
      item.rangeHigh || 0,
      item.probability || 0,
      item.recommendation || ''
    ]));
    const csv = [headers, ...rows].map((row) => row.map((cell) => toCsvSafe(cell)).join(',')).join('\n');
    const horizon = forecastData?.forecastDays || forecastHorizon || '7';
    downloadTextFile(`sales-insights-${horizon}d.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const { summaryStats, dailySalesData, monthlySalesData, categoryData, topProducts, returnsByReason, returnsMetrics } = useMemo(() => {
    const productsById = new Map();
    const productsBySku = new Map();
    const productsByName = new Map();

    (products || []).forEach((product) => {
      const normalizedId = normalizeLookupValue(product?._id);
      const normalizedSku = normalizeLookupValue(product?.sku);
      const normalizedName = normalizeLookupValue(product?.name || product?.productName);

      if (normalizedId) productsById.set(normalizedId, product);
      if (normalizedSku) productsBySku.set(normalizedSku, product);
      if (normalizedName) productsByName.set(normalizedName, product);
    });

    const resolveItemCategory = (item) => {
      const directCategory = item?.category || item?.product?.category;
      if (directCategory) return directCategory;

      const byId = productsById.get(normalizeLookupValue(item?.productId));
      if (byId?.category) return byId.category;

      const bySku = productsBySku.get(normalizeLookupValue(item?.sku));
      if (bySku?.category) return bySku.category;

      const byName = productsByName.get(normalizeLookupValue(item?.name || item?.productName));
      if (byName?.category) return byName.category;

      return 'Uncategorized';
    };

    const { start, end } = resolveRange(dateFilter);
    const inRange = sales.filter((s) => {
      const createdAt = s.createdAt ? new Date(s.createdAt) : null;
      if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
      return createdAt >= start && createdAt <= end;
    });

    const durationDays = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevEnd.getDate() - (durationDays - 1));
    prevStart.setHours(0, 0, 0, 0);

    const prevRange = sales.filter((s) => {
      const createdAt = s.createdAt ? new Date(s.createdAt) : null;
      if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
      return createdAt >= prevStart && createdAt <= prevEnd;
    });

    const completed = inRange.filter((s) => isCompletedSale(s));
    const refunded = inRange.filter((s) => !isCompletedSale(s));
    const prevCompleted = prevRange.filter((s) => isCompletedSale(s));
    const prevRefunded = prevRange.filter((s) => !isCompletedSale(s));

    const totalSales = completed.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const prevTotalSales = prevCompleted.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const transactions = completed.length;
    const prevTransactions = prevCompleted.length;
    const avgOrderValue = transactions ? totalSales / transactions : 0;
    const prevAvgOrder = prevTransactions ? prevTotalSales / prevTransactions : 0;
    const returns = refunded.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const prevReturns = prevRefunded.reduce((sum, s) => sum + (Number(s.total) || 0), 0);

    const pctChange = (current, previous) => (previous ? ((current - previous) / previous) * 100 : 0);

    const summary = {
      totalSales,
      salesChange: Number(pctChange(totalSales, prevTotalSales).toFixed(1)),
      transactions,
      transactionsChange: Number(pctChange(transactions, prevTransactions).toFixed(1)),
      avgOrderValue,
      avgOrderChange: Number(pctChange(avgOrderValue, prevAvgOrder).toFixed(1)),
      returns,
      returnsChange: Number(pctChange(returns, prevReturns).toFixed(1))
    };

    const completedAll = sales.filter((s) => isCompletedSale(s));

    const buildDailySeries = () => {
      const series = [];
      const rangeEnd = new Date();
      rangeEnd.setHours(23, 59, 59, 999);
      const rangeStart = new Date(rangeEnd);
      rangeStart.setDate(rangeEnd.getDate() - 6);
      rangeStart.setHours(0, 0, 0, 0);

      const dayCursor = new Date(rangeStart);
      while (dayCursor <= rangeEnd) {
        const dayStart = new Date(dayCursor);
        const dayEnd = new Date(dayCursor);
        dayEnd.setHours(23, 59, 59, 999);
        const daySales = completedAll
          .filter((s) => {
            const createdAt = new Date(s.createdAt);
            return createdAt >= dayStart && createdAt <= dayEnd;
          })
          .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
        series.push({
          date: dayStart.toLocaleString('en-US', { month: 'short', day: 'numeric' }),
          sales: daySales
        });
        dayCursor.setDate(dayCursor.getDate() + 1);
      }
      return series;
    };

    const buildMonthlySeries = () => {
      const series = [];
      const rangeEnd = new Date();
      rangeEnd.setHours(23, 59, 59, 999);
      const monthCursor = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth() - 5, 1);

      for (let index = 0; index < 6; index += 1) {
        const monthStart = new Date(monthCursor);
        const monthEnd = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0, 23, 59, 59, 999);
        const monthSales = completedAll
          .filter((s) => {
            const createdAt = new Date(s.createdAt);
            return createdAt >= monthStart && createdAt <= monthEnd;
          })
          .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
        series.push({
          month: monthStart.toLocaleString('en-US', { month: 'short' }),
          sales: monthSales
        });
        monthCursor.setMonth(monthCursor.getMonth() + 1);
      }
      return series;
    };

    const daily = buildDailySeries();
    const monthly = buildMonthlySeries();

    const categoryTotals = new Map();
    completed.forEach((s) => {
      (s.items || []).forEach((item) => {
        const category = resolveItemCategory(item);
        const amount = Number(item.total) || (Number(item.price) || 0) * (Number(item.quantity) || 0);
        categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
      });
    });
    const categoryPalette = ['#1d3b68', '#f3bb1c', '#27c05a', '#3f7ee8', '#f97316', '#8b5cf6', '#14b8a6'];
    const sortedCategoryEntries = Array.from(categoryTotals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const categoryTotalAmount = sortedCategoryEntries.reduce((sum, c) => sum + c.amount, 0);
    const categories = sortedCategoryEntries.length
      ? sortedCategoryEntries.map((c, index) => ({
        ...c,
        color: categoryPalette[index % categoryPalette.length],
        percentage: categoryTotalAmount ? Math.round((c.amount / categoryTotalAmount) * 100) : 0
      }))
      : [{ name: 'Uncategorized', amount: 0, percentage: 0, color: categoryPalette[0] }];

    const productMap = new Map();
    completed.forEach((s) => {
      (s.items || []).forEach((item) => {
        const key = `${item.sku || item.name}`;
        const entry = productMap.get(key) || { product: item.name || 'Unnamed', sku: item.sku || '-', unitsSold: 0, revenue: 0 };
        entry.unitsSold += Number(item.quantity) || 0;
        entry.revenue += Number(item.total) || 0;
        productMap.set(key, entry);
      });
    });
    const top = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
      .map((item, index) => ({ ...item, rank: index + 1, trend: 'stable' }));

    const returnMap = new Map();
    refunded.forEach((s) => {
      const reason = s.returnReason ? String(s.returnReason) : 'Unspecified';
      const entry = returnMap.get(reason) || { reason, count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += Number(s.total) || 0;
      returnMap.set(reason, entry);
    });
    const returnsList = Array.from(returnMap.values());
    const returnsMetrics = {
      count: refunded.length,
      amount: refunded.reduce((sum, s) => sum + (Number(s.total) || 0), 0),
      rate: inRange.length ? (refunded.length / inRange.length) * 100 : 0
    };

    return {
      summaryStats: summary,
      dailySalesData: daily,
      monthlySalesData: monthly,
      categoryData: categories,
      topProducts: top,
      topProductsTotal: productMap.size,
      returnsByReason: returnsList,
      returnsMetrics
    };
  }, [customDateRange.end, customDateRange.start, dateFilter, products, sales]);

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <div className="sales-header-actions">
        <div className="filter-dropdown-container sales-report-header-dropdown">
          <button
            type="button"
            className={`filter-dropdown-btn sales-report-header-filter ${dateFilter !== 'Last 7 Day Horizon' || isDateMenuOpen ? 'active' : ''}`}
            onClick={() => setIsDateMenuOpen((open) => !open)}
          >
            <Calendar size={16} />
            <span>{dateFilter}</span>
            <ChevronDown size={16} className="chevron-icon" />
          </button>
          {isDateMenuOpen && (
            <div className="filter-dropdown-menu">
              {dateFilterOptions.map((option) => (
                <button
                  type="button"
                  key={option}
                  className={`filter-dropdown-item ${dateFilter === option ? 'active' : ''}`}
                  onClick={() => {
                    setIsDateMenuOpen(false);
                    if (option === 'Custom Range') {
                      openCustomRangeModal();
                      return;
                    }
                    setDateFilter(option);
                  }}
                >
                  <span>{option}</span>
                  {dateFilter === option && <span className="checkmark">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="export-report-btn sales-header-action" type="button" onClick={downloadForecastReport}>
          <Upload size={18} />
          <span>Export Report</span>
        </button>
      </div>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    setHeaderActions,
    dateFilter,
    isDateMenuOpen,
    customDateRange.start,
    customDateRange.end,
    customDateDraft,
    isCustomRangeModalOpen,
    forecastData,
    forecastHorizon
  ]);

  const toNiceMax = (value) => {
    if (!Number.isFinite(value) || value <= 0) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    return Math.ceil(value / magnitude) * magnitude;
  };

  const maxMonthlySales = toNiceMax(Math.max(1, ...monthlySalesData.map((d) => d.sales || 0)));
  const monthlyAxisTicks = [maxMonthlySales, maxMonthlySales * 0.75, maxMonthlySales * 0.5, maxMonthlySales * 0.25, 0];
  const hasCategorySales = categoryData.some((category) => (Number(category.amount) || 0) > 0);

  return (
    <div className="sales-report-container">
      {isLoading && !loadError && <div className="report-empty">Loading report...</div>}
      {loadError && <div className="report-empty">{loadError}</div>}

      {/* Summary Stats Cards */}
      <div className="summary-stats-grid">
        <div className="stat-card primary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Total Sales</div>
              <div className="stat-value">₱{summaryStats.totalSales.toLocaleString()}</div>
              <div className="stat-change positive">
                <TrendingUp size={14} />
                +{summaryStats.salesChange}% vs last period
              </div>
            </div>
            <div className="stat-icon icon-primary">
              <ShoppingCart size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card secondary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Transactions</div>
              <div className="stat-value">{summaryStats.transactions.toLocaleString()}</div>
              <div className="stat-change positive">
                <TrendingUp size={14} />
                +{summaryStats.transactionsChange}% vs last period
              </div>
            </div>
            <div className="stat-icon icon-secondary">
              <BarChart3 size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card tertiary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Avg. Order Value</div>
              <div className="stat-value">₱{summaryStats.avgOrderValue.toLocaleString()}</div>
              <div className="stat-change positive">
                <TrendingUp size={14} />
                +{summaryStats.avgOrderChange}% vs last period
              </div>
            </div>
            <div className="stat-icon icon-tertiary">
              <DollarSign size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card quaternary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Returns</div>
              <div className="stat-value">₱{summaryStats.returns.toLocaleString()}</div>
              <div className="stat-change negative">
                <TrendingDown size={14} />
                {summaryStats.returnsChange}% vs last period
              </div>
            </div>
            <div className="stat-icon icon-quaternary">
              <RotateCcw size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Smart Insights */}
      <div className="smart-insights-section">
        <div className="insights-header">
          <div className="insights-title-row">
            <div className="insights-title">
              <Lightbulb size={20} />
              Sales Insights
            </div>
          </div>
          <p className="insights-subtitle">
            Sales analysis for the selected horizon.
          </p>
          <div className="insights-controls">
            <div className={`insights-dropdown ${isForecastMenuOpen ? 'open' : ''}`}>
              <button
                type="button"
                className="insights-dropdown-trigger"
                onClick={() => setIsForecastMenuOpen((prev) => !prev)}
              >
                <span>{selectedForecastLabel}</span>
                <ChevronDown size={16} />
              </button>
              {isForecastMenuOpen && (
                <div className="insights-dropdown-menu">
                  {forecastOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`insights-dropdown-item ${
                        option.value === forecastHorizon ? 'active' : ''
                      }`}
                      onClick={() => {
                        setForecastHorizon(option.value);
                        setIsForecastMenuOpen(false);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className={`insights-generate-btn ${hasSelectedForecast ? 'active' : ''}`}
              disabled={!hasSelectedForecast || forecastLoading}
              onClick={handleGenerateInsights}
            >
              <Sparkles size={16} />
              {forecastLoading ? 'Generating...' : 'Generate Insights'}
            </button>
          </div>
        </div>

        {forecastError && <div className="insights-error">{forecastError}</div>}

        {forecastLoading ? (
          <div className="insights-loading">
            <div className="insights-loading-icon">
              <Activity size={26} />
            </div>
            <div className="insights-loading-text">
              Running Agentic AI analysis on historical transactions...
            </div>
          </div>
        ) : forecastData?.items?.length ? (
          <div className="forecast-results">
            {[
              {
                key: 'highDemand',
                title: 'High Demand',
                dotClass: 'high',
                items: forecastData?.groups?.highDemand || []
              },
              {
                key: 'mediumDemand',
                title: 'Moderate Demand',
                dotClass: 'medium',
                items: forecastData?.groups?.mediumDemand || []
              },
              {
                key: 'lowDemand',
                title: 'Low Demand',
                dotClass: 'low',
                items: forecastData?.groups?.lowDemand || []
              }
            ]
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <div key={group.key} className="forecast-group">
                  <div className="forecast-group-header">
                    <span className={`forecast-group-dot ${group.dotClass}`}></span>
                    <h4>{group.title}</h4>
                    <span className="forecast-group-count">({group.items.length})</span>
                  </div>
                  <div className="forecast-group-grid">
                    {group.items.map((item) => {
                      const trend = getTrendSeries(item);
                      const horizon = Number(forecastData?.forecastDays || forecastHorizon || trend.length || 7);
                      return (
                        <div key={item.productId} className={`forecast-card ${item.demandLevel.toLowerCase()}`}>
                          <div className="forecast-badge">{item.demandLevel} Demand</div>
                          <div className="forecast-title">{item.productName}</div>
                          <div className="forecast-subtitle">
                            {item.subtitle || (
                              item.demandLevel === 'High'
                                ? 'High Sales Demand \u2014 anticipate stock needs'
                                : item.demandLevel === 'Low'
                                  ? 'Low Demand \u2014 consider promotions'
                                  : 'Consistent Demand \u2014 maintain monitoring'
                            )}
                          </div>
                          <p className="forecast-description">{item.narrative}</p>
                          <div className="forecast-trend-label">{horizon}-Day Demand Trend</div>
                          <div
                            className="forecast-trend-strip"
                            style={{ gridTemplateColumns: `repeat(${Math.max(horizon, 1)}, minmax(0, 1fr))` }}
                          >
                            {trend.slice(0, horizon).map((point, idx) => (
                              <span
                                key={`${item.productId}-${idx}`}
                                className={`trend-segment ${getTrendBarClass(point)}`}
                                title={getTrendTooltipText(point, idx)}
                                aria-label={getTrendTooltipText(point, idx)}
                              ></span>
                            ))}
                          </div>
                          <div className="forecast-trend-legend" aria-label="Demand trend legend">
                            <span className="forecast-trend-legend-item">
                              <span className="forecast-trend-legend-dot stable"></span>
                              Lower demand
                            </span>
                            <span className="forecast-trend-legend-item">
                              <span className="forecast-trend-legend-dot elevated"></span>
                              Elevated demand
                            </span>
                            <span className="forecast-trend-legend-item">
                              <span className="forecast-trend-legend-dot critical"></span>
                              Strong demand
                            </span>
                          </div>
                          <div className={`forecast-reco ${item.demandLevel.toLowerCase()}`}>
                            <Sparkles size={14} />
                            <span>
                              <strong>Recommendation:</strong> {item.recommendation}
                            </span>
                          </div>
                          <div className="forecast-actions">
                            <button
                              type="button"
                              className="forecast-btn ghost"
                              onClick={() => setSelectedInsight(item)}
                            >
                              <Eye size={15} />
                              View Details
                            </button>
                            <button
                              type="button"
                              className="forecast-btn"
                              onClick={() => downloadItemReport(item)}
                            >
                              <FileText size={15} />
                              Generate Report
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            {forecastData.summary && (
              <div className="forecast-summary">{forecastData.summary}</div>
            )}
            <div className="forecast-summary">
              Other Home Finishing Supplies remain within normal demand ranges and do not require immediate action over the next {forecastData?.forecastDays || forecastHorizon || 7} days.
            </div>
          </div>
        ) : (
          <div className="insights-empty">
            <div className="insights-empty-icon">
              <Activity size={22} />
            </div>
            <p>
              Select a forecast horizon and click "Generate Insights" to see
              sales performance predictions for Home Finishing Supplies.
            </p>
            <p className="insights-empty-note">
              All products are currently unprocessed. No sales insights have been generated yet.
            </p>
          </div>
        )}
      </div>

      {/* Report Tabs */}
      <div className="report-tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'daily-sales' ? 'active' : ''}`}
          onClick={() => setActiveTab('daily-sales')}
        >
          <Clock size={16} />
          Daily Sales
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'monthly-sales' ? 'active' : ''}`}
          onClick={() => setActiveTab('monthly-sales')}
        >
          <Calendar size={16} />
          Monthly Trend
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'by-category' ? 'active' : ''}`}
          onClick={() => setActiveTab('by-category')}
        >
          <Package size={16} />
          By Category
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'top-products' ? 'active' : ''}`}
          onClick={() => setActiveTab('top-products')}
        >
          <TrendingUp size={16} />
          Top Products
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'returns-summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('returns-summary')}
        >
          <RotateCcw size={16} />
          Returns Summary
        </button>
      </div>

      {/* Tab Content */}
      <div className={`tab-content ${activeTab === 'by-category' ? 'tab-content--auto' : ''}`.trim()}>
        {activeTab === 'daily-sales' && (
          <DailySalesDashboard
            showTabs={false}
            data={dailySalesData.map((d) => ({
              date: d.date,
              value: Math.round(Number(d.sales || 0))
            }))}
          />
        )}

        {/* Monthly Sales Bar Chart */}
        {activeTab === 'monthly-sales' && (
          <div className="chart-container">
            <h3 className="chart-title">Monthly Sales Trend</h3>
            {monthlySalesData.length === 0 ? (
              <div className="report-empty">No monthly sales data for this range.</div>
            ) : (
              <div className="ms-bar-chart">
                <div className="ms-chart-y">
                  {monthlyAxisTicks.map((tick, idx) => (
                    <span key={idx}>{Math.round(tick).toLocaleString('en-PH')}</span>
                  ))}
                </div>
                <div className="ms-chart-main">
                  <div className="ms-bar-area">
                    {monthlySalesData.map((d, i) => (
                      <div key={i} className={`ms-bar-col ${hoveredMonthlyIndex === i ? 'highlight' : ''}`}>
                        <div
                          className="ms-bar-wrap"
                          onMouseEnter={() => setHoveredMonthlyIndex(i)}
                          onMouseLeave={() => setHoveredMonthlyIndex(null)}
                        >
                          <div
                            className="ms-bar"
                            style={{
                              height: `${(d.sales / maxMonthlySales) * 100}%`,
                            }}
                          />
                          {hoveredMonthlyIndex === i && (
                            <div className="ms-tooltip">
                              <div>{d.month}</div>
                              <div>Sales : ₱{d.sales.toLocaleString()}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="ms-bar-label-row">
                    {monthlySalesData.map((d, i) => (
                      <div key={`${d.month}-${i}`} className="ms-bar-label">
                        {d.month}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* By Category */}
        {activeTab === 'by-category' && (
          <div className="chart-container category-chart-container">
            <h3 className="chart-title">Sales by Category</h3>
            {hasCategorySales ? (
              <div className="category-bars-section">
                <div className="category-bars-list">
                  {categoryData.map((cat, i) => (
                    <div
                      key={cat.name}
                      className={`category-bar-card ${hoveredCategoryIndex === i ? 'active' : ''}`}
                      onMouseEnter={() => setHoveredCategoryIndex(i)}
                      onMouseLeave={() => setHoveredCategoryIndex(null)}
                    >
                      <div className="category-bar-header">
                        <div className="category-bar-title">
                          <div className="legend-color" style={{ background: cat.color }}></div>
                          <span className="category-legend-name">{cat.name}</span>
                        </div>
                        <div className="category-bar-metrics">
                          <span className="category-bar-percent">{cat.percentage}%</span>
                          <span className="category-bar-sales-label">Sales</span>
                          <span className="category-legend-amount">₱{cat.amount.toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="category-bar-track">
                        <div
                          className="category-bar-fill"
                          style={{ width: `${Math.max(cat.percentage, 4)}%`, background: cat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="report-empty">No category sales found for the selected date range.</div>
            )}
          </div>
        )}

        {/* Top Products Table */}
        {activeTab === 'top-products' && (
          <div className="table-container">
            <h3 className="table-title">Top Selling Products</h3>
            <div className="reports-table-wrapper">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>RANK</th>
                    <th>PRODUCT</th>
                    <th>SKU</th>
                    <th>UNITS SOLD</th>
                    <th>REVENUE</th>
                    <th>TREND</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="report-empty">No product sales in this range.</td>
                    </tr>
                  ) : (
                    topProducts.map((product) => (
                      <tr key={product.rank}>
                      <td>
                        <div className="rank-badge">#{product.rank}</div>
                      </td>
                      <td>
                        <div className="product-cell">
                          <span className="product-name">{product.product}</span>
                        </div>
                      </td>
                      <td>
                        <span className="sku-text">{product.sku}</span>
                      </td>
                      <td>{product.unitsSold}</td>
                      <td className="revenue">₱{product.revenue.toLocaleString()}</td>
                      <td>
                        {product.trend === 'up' && (
                          <span className="trend-badge up">
                            <TrendingUp size={14} />
                            Up
                          </span>
                        )}
                        {product.trend === 'down' && (
                          <span className="trend-badge down">
                            <TrendingDown size={14} />
                            Down
                          </span>
                        )}
                        {product.trend === 'stable' && (
                          <span className="trend-badge stable">Stable</span>
                        )}
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

                {/* Returns Summary */}
        {activeTab === 'returns-summary' && (
          <div className="returns-summary-grid">
            <div className="returns-table-section">
              <h3 className="section-title">Returns by Reason</h3>
              <div className="reports-table-wrapper">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>REASON</th>
                      <th>COUNT</th>
                      <th>AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returnsByReason.length === 0 ? (
                      <tr>
                        <td colSpan="3" className="report-empty">No returns in this range.</td>
                      </tr>
                    ) : (
                      returnsByReason.map((item, i) => (
                        <tr key={i}>
                          <td>{item.reason}</td>
                          <td>{item.count}</td>
                          <td className="amount-red">-₱{item.amount.toLocaleString()}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="returns-analysis-section">
              <h3 className="section-title">Returns Analysis</h3>
              <div className="returns-stats">
                <div className="returns-stat">
                  <div className="stat-label">Total Returns</div>
                  <div className="stat-value red">{returnsMetrics.count}</div>
                </div>
                <div className="returns-stat">
                  <div className="stat-label">Total Refunded</div>
                  <div className="stat-value red">-₱{returnsMetrics.amount.toLocaleString()}</div>
                </div>
                <div className="returns-stat">
                  <div className="stat-label">Return Rate</div>
                  <div className="stat-value red">{returnsMetrics.rate.toFixed(1)}%</div>
                </div>
              </div>
              <div className="quality-alert">
                <AlertTriangle size={18} />
                <div className="alert-content">
                  <div className="alert-title">Quality Alert</div>
                  <div className="alert-description">
                    "Defective product" returns are 35% higher than last month. Review supplier quality control processes.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {isCustomRangeModalOpen && (
        <div className="sales-date-modal-overlay" onClick={() => setIsCustomRangeModalOpen(false)}>
          <div className="sales-date-modal" onClick={(event) => event.stopPropagation()}>
            <div className="sales-date-modal-header">
              <div className="sales-date-modal-icon">
                <Calendar size={20} />
              </div>
              <div>
                <h3>Custom Range</h3>
                <p>{customRangeLabel}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn5 sales-date-modal-close"
                onClick={() => setIsCustomRangeModalOpen(false)}
                title="Close"
                aria-label="Close custom range"
              >
                <X size={18} />
              </button>
            </div>

            <div className="sales-date-modal-body">
              <label className="sales-date-modal-field">
                <span>Start date</span>
                <input
                  type="date"
                  value={customDateDraft.start}
                  max={customDateDraft.end || todayInputValue}
                  onChange={(event) => setCustomDateDraft((range) => ({
                    ...range,
                    start: event.target.value
                  }))}
                />
              </label>
              <label className="sales-date-modal-field">
                <span>End date</span>
                <input
                  type="date"
                  value={customDateDraft.end}
                  min={customDateDraft.start}
                  max={todayInputValue}
                  onChange={(event) => setCustomDateDraft((range) => ({
                    ...range,
                    end: event.target.value
                  }))}
                />
              </label>
            </div>

            <div className="sales-date-modal-actions">
              <button type="button" className="sales-date-action-btn secondary" onClick={() => setIsCustomRangeModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="sales-date-action-btn primary" onClick={applyCustomRange}>
                Apply Date Range
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedInsight && (
        (() => {
          const modalHorizon = Number(forecastData?.forecastDays || forecastHorizon || 7);
          const demandEvolutionData = buildDemandEvolutionData(selectedInsight, modalHorizon);
          const recentSalesHistoryData = buildRecentSalesHistoryData(selectedInsight, modalHorizon);
          const maxDemandValue = Math.max(...demandEvolutionData.map((point) => point.probability), 100);
          const maxSalesValue = Math.max(...recentSalesHistoryData.map((point) => point.units), 1);

          return (
            <div className="insight-modal-overlay" onClick={() => {
              setSelectedInsight(null);
            }}>
              <div
                ref={modalRef}
                className="insight-modal insight-modal--sales"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="insight-modal-header insight-modal-header--sales">
                  <div>
                    <div className="insight-modal-title-row">
                      <h3>{selectedInsight.productName}</h3>
                      <span className={`insight-demand-pill ${String(selectedInsight.demandLevel || 'Moderate').toLowerCase()}`}>
                        {selectedInsight.demandLevel || 'Moderate'} Demand
                      </span>
                    </div>
                    <p>{selectedInsight.sku || 'No SKU'} • {selectedInsight.unit || 'unit'}</p>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn5"
                    title="Close"
                    onClick={() => {
                      setSelectedInsight(null);
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="insight-modal-grid">
                  <div className="insight-modal-metric">
                    <span>Probability</span>
                    <strong>{selectedInsight.probability || 0}%</strong>
                  </div>
                  <div className="insight-modal-metric">
                    <span>Expected Total</span>
                    <strong>{selectedInsight.expectedTotal || 0}</strong>
                  </div>
                  <div className="insight-modal-metric">
                    <span>Range</span>
                    <strong>{selectedInsight.rangeLow || 0}–{selectedInsight.rangeHigh || 0}</strong>
                  </div>
                  <div className="insight-modal-metric">
                    <span>Demand Level</span>
                    <strong>{selectedInsight.demandLevel || 'Moderate'}</strong>
                  </div>
                  <div className="insight-modal-metric">
                    <span>Urgency</span>
                    <strong>{selectedInsight.urgencyLabel || 'Soon'}</strong>
                  </div>
                  <div className="insight-modal-metric">
                    <span>Horizon</span>
                    <strong>{modalHorizon} days</strong>
                  </div>
                </div>

                <p className="insight-modal-text">{selectedInsight.narrative}</p>

                <div className="insight-modal-chart-grid">
                  <div className="insight-chart-card insight-chart-card--line">
                    <div className="insight-chart-head">
                      <div>
                        <p className="insight-chart-kicker">Demand Evolution ({modalHorizon} days)</p>
                        <p className="insight-chart-subtitle">
                          Statistical demand confidence across the selected sales horizon.
                        </p>
                      </div>
                      <span className="insight-chart-microstat">{selectedInsight.probability || 0}% peak</span>
                    </div>
                    <div className="insight-line-chart-shell">
                      <div className="insight-line-yaxis">
                        <span>{Math.max(100, Math.ceil(maxDemandValue / 10) * 10)}%</span>
                        <span>50%</span>
                        <span>0%</span>
                      </div>
                      <div className="insight-line-plot">
                        <ResponsiveContainer width="100%" height={220}>
                          <AreaChart data={demandEvolutionData} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                            <defs>
                              <linearGradient id="salesDemandFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2563eb" stopOpacity={0.2} />
                                <stop offset="100%" stopColor="#2563eb" stopOpacity={0.03} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid stroke="#d6deeb" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                            <YAxis
                              domain={[0, Math.max(100, Math.ceil(maxDemandValue / 10) * 10)]}
                              hide
                            />
                            <RechartsTooltip content={renderDemandTooltip} cursor={{ stroke: '#93c5fd', strokeDasharray: '4 4' }} />
                            <Area type="monotone" dataKey="probability" stroke="none" fill="url(#salesDemandFill)" />
                            <Line type="monotone" dataKey="probability" stroke="#1e40af" strokeWidth={2.2} dot={{ r: 3, strokeWidth: 2, fill: '#ffffff' }} activeDot={{ r: 5 }} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="insight-chart-card insight-chart-card--line">
                    <div className="insight-chart-head">
                      <div>
                        <p className="insight-chart-kicker">Recent Sales History ({modalHorizon} days)</p>
                        <p className="insight-chart-subtitle">
                          Actual daily units sold used to support the sales insight.
                        </p>
                      </div>
                      <span className="insight-chart-microstat">{selectedInsight.expectedTotal || 0} expected units</span>
                    </div>
                    <div className="insight-line-chart-shell">
                      <div className="insight-line-yaxis">
                        <span>{Math.max(1, Math.ceil(maxSalesValue))}</span>
                        <span>{Math.max(1, Math.ceil(maxSalesValue / 2))}</span>
                        <span>0</span>
                      </div>
                      <div className="insight-line-plot">
                        <ResponsiveContainer width="100%" height={220}>
                          <RechartsLineChart data={recentSalesHistoryData} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke="#d6deeb" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                            <YAxis
                              domain={[0, Math.max(1, Math.ceil(maxSalesValue))]}
                              hide
                            />
                            <RechartsTooltip content={renderHistoryTooltip} cursor={{ stroke: '#86efac', strokeDasharray: '4 4' }} />
                            <Line type="monotone" dataKey="units" stroke="#16a34a" strokeWidth={2.2} dot={{ r: 3, strokeWidth: 2, fill: '#ffffff' }} activeDot={{ r: 5 }} />
                          </RechartsLineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="insight-modal-recommendation">
                  <Sparkles size={14} />
                  <span>{selectedInsight.recommendation}</span>
                </div>
                <div className="insight-modal-actions">
                  <button type="button" className="forecast-btn ghost" onClick={() => {
                    setSelectedInsight(null);
                  }}>
                    Close
                  </button>
                  <button type="button" className="forecast-btn" onClick={() => downloadItemReport(selectedInsight)}>
                    <Download size={15} />
                    Generate Report
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
};

export default SalesReport;
