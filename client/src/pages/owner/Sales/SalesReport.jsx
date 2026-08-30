import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart as RechartsLineChart,
  Line,
  BarChart,
  Bar,
  Cell,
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
  Wallet,
  ClipboardList,
  CheckCircle2,
  ShoppingCart,
  X
} from 'lucide-react';
import '../CSS/SalesReport.css';
import { cashAPI, productAPI, salesAPI, insightsAPI } from '../../../services/api';

const toDateInputValue = (date) => date.toISOString().slice(0, 10);
const formatCurrency = (value) => `₱${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatCount = (value) => Number(value || 0).toLocaleString('en-US');
const normalizeLookupValue = (value) => String(value || '').trim().toLowerCase();

const SalesReport = ({ setHeaderActions }) => {
  const [activeTab, setActiveTab] = useState('summary');
  const [summaryTrendView, setSummaryTrendView] = useState('day');
  const [showAllRecentTransactions, setShowAllRecentTransactions] = useState(false);
  const [showAllPerformanceTransactions, setShowAllPerformanceTransactions] = useState(false);
  const [topProductLimit, setTopProductLimit] = useState('5');
  const [productRankingSort, setProductRankingSort] = useState('revenue');
  const [showAllReplacementRecords, setShowAllReplacementRecords] = useState(false);
  const [selectedReplacement, setSelectedReplacement] = useState(null);
  const [showAllCashAdjustments, setShowAllCashAdjustments] = useState(false);
  const [selectedCashAdjustment, setSelectedCashAdjustment] = useState(null);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [dateFilter, setDateFilter] = useState('Last 30 Day Horizon');
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [customDateRange, setCustomDateRange] = useState(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 29);
    return { start: toDateInputValue(start), end: toDateInputValue(end) };
  });
  const [customDateDraft, setCustomDateDraft] = useState(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - 29);
    return { start: toDateInputValue(start), end: toDateInputValue(end) };
  });
  const [isCustomRangeModalOpen, setIsCustomRangeModalOpen] = useState(false);
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [cashBalance, setCashBalance] = useState(null);
  const [cashAdjustments, setCashAdjustments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [forecastHorizon, setForecastHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  const modalRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setIsLoading(true);
        setLoadError('');
        const [salesData, productData, balanceData, adjustmentsData] = await Promise.all([
          salesAPI.getAll(),
          productAPI.getAll(),
          cashAPI.getBalance(),
          cashAPI.getAdjustments()
        ]);
        if (!mounted) return;
        setSales(salesData || []);
        setProducts(productData || []);
        setCashBalance(balanceData || null);
        setCashAdjustments(adjustmentsData || []);
      } catch (err) {
        console.error('Failed to load sales report data', err);
        if (!mounted) return;
        setSales([]);
        setProducts([]);
        setCashBalance(null);
        setCashAdjustments([]);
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
      const hasValidCustomRange = customStart && customEnd
        && !Number.isNaN(customStart.getTime())
        && !Number.isNaN(customEnd.getTime())
        && customStart <= customEnd;
      if (hasValidCustomRange) return { start: customStart, end: customEnd };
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
        start.setDate(end.getDate() - 29);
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

  const isReplacementSale = (sale) => (
    (Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0)
    || (Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0)
  );

  const isLegacyReplacementCompletionStatus = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    return normalized === 'returned' || normalized === 'partial return' || normalized === 'partial-return';
  };

  const isCompletedSale = (sale) => {
    const status = String(sale?.status || '').trim().toLowerCase();
    return ['completed', 'complete', 'paid', 'success', 'successful', 'done'].includes(status)
      || (isReplacementSale(sale) && ['approved', 'returned', 'partial return', 'partial-return', 'pending', 'rejected', 'cancelled'].includes(status));
  };

  const hasSaleCashImpact = (sale) => {
    const normalized = String(sale?.status || '').trim().toLowerCase();
    return normalized === 'completed'
      || normalized === 'pending'
      || normalized === 'approved'
      || isLegacyReplacementCompletionStatus(normalized);
  };

  const normalizeForecast = (forecast) => {
    if (!forecast) return null;
    if (forecast.groups) return forecast;
    const items = Array.isArray(forecast.items) ? forecast.items : [];
    const groups = { highDemand: [], mediumDemand: [], lowDemand: [] };
    items.forEach((item) => {
      const demandLevel = String(item?.demandLevel || '').toLowerCase();
      if (demandLevel === 'high') groups.highDemand.push(item);
      else if (demandLevel === 'low') groups.lowDemand.push(item);
      else groups.mediumDemand.push(item);
    });
    return { ...forecast, groups };
  };

  const handleGenerateInsights = async () => {
    setForecastLoading(true);
    setForecastError('');

    try {
      const { start, end } = resolveRange(dateFilter);
      const historyDays = 14;
      const historyStart = new Date(end);
      historyStart.setDate(end.getDate() - historyDays + 1);
      historyStart.setHours(0, 0, 0, 0);

      const inRange = sales.filter((sale) => {
        const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
        return createdAt && createdAt >= start && createdAt <= end && isCompletedSale(sale);
      });

      const historyRange = sales.filter((sale) => {
        const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
        return createdAt && createdAt >= historyStart && createdAt <= end && isCompletedSale(sale);
      });

      const productMap = new Map();

      inRange.forEach((sale) => {
        (sale.items || []).forEach((item) => {
          const key = `${item.sku || item.name}`;
          if (!productMap.has(key)) {
            productMap.set(key, {
              productName: item.name || 'Unnamed',
              sku: item.sku || '-',
              unitsSold: 0,
              revenue: 0,
              recentDailySales: Array(historyDays).fill(0)
            });
          }
          const entry = productMap.get(key);
          entry.unitsSold += Number(item.quantity) || 0;
          entry.revenue += Number(item.total) || 0;
        });
      });

      historyRange.forEach((sale) => {
        const saleDate = new Date(sale.createdAt);
        const dayIndex = Math.floor((saleDate - historyStart) / 86400000);
        (sale.items || []).forEach((item) => {
          const key = `${item.sku || item.name}`;
          if (productMap.has(key) && dayIndex >= 0 && dayIndex < historyDays) {
            productMap.get(key).recentDailySales[dayIndex] += Number(item.quantity) || 0;
          }
        });
      });

      const rawData = await insightsAPI.generate({
        horizon: forecastHorizon,
        type: 'sales',
        reportData: Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 20)
      });

      setForecastData(normalizeForecast(rawData));
    } catch (error) {
      console.error('AI Insight Error:', error);
      setForecastError('Failed to generate insights. Please check your connection and try again.');
      setForecastData(null);
    } finally {
      setForecastLoading(false);
    }
  };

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

  const buildDemandEvolutionData = (item, horizonOverride) => (
    getTrendSeries(item, horizonOverride).map((value, index) => ({
      day: `Day ${index + 1}`,
      probability: Number(value) || 0
    }))
  );

  const buildRecentSalesHistoryData = (item, horizonOverride) => {
    const horizon = Number(horizonOverride || forecastData?.forecastDays || forecastHorizon || 7);
    const rawHistory = Array.isArray(item?.recentDailySales) ? item.recentDailySales : [];
    const trimmedHistory = rawHistory.slice(-horizon);
    const paddedHistory = [...Array(Math.max(horizon - trimmedHistory.length, 0)).fill(0), ...trimmedHistory];
    return paddedHistory.slice(0, horizon).map((value, index) => ({
      day: `Day ${index + 1}`,
      units: Number(value) || 0
    }));
  };

  const renderDemandTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload;
    return (
      <div className="insight-inline-tooltip">
        <div className="insight-chart-tooltip-title">{label}</div>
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
        <div className="insight-chart-tooltip-title">{label}</div>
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

  const reportData = useMemo(() => {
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
    const inRange = sales.filter((sale) => {
      const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
      return createdAt && !Number.isNaN(createdAt.getTime()) && createdAt >= start && createdAt <= end;
    });

    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd);
    const durationDays = Math.max(1, Math.round((end - start) / 86400000) + 1);
    prevStart.setDate(prevEnd.getDate() - (durationDays - 1));
    prevStart.setHours(0, 0, 0, 0);

    const prevRange = sales.filter((sale) => {
      const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
      return createdAt && !Number.isNaN(createdAt.getTime()) && createdAt >= prevStart && createdAt <= prevEnd;
    });

    const completed = inRange.filter((sale) => isCompletedSale(sale));
    const prevCompleted = prevRange.filter((sale) => isCompletedSale(sale));
    const totalSales = completed.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const prevTotalSales = prevCompleted.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const totalTransactions = inRange.length;
    const completedTransactions = completed.length;
    const avgTransactionValue = completedTransactions ? totalSales / completedTransactions : 0;
    const netSales = totalSales;
    const completionRate = totalTransactions ? Math.round((completedTransactions / totalTransactions) * 100) : 0;
    const latestDayMap = new Map();
    completed.forEach((sale) => {
      const date = new Date(sale.createdAt);
      const key = toDateInputValue(date);
      const entry = latestDayMap.get(key) || { key, revenue: 0, transactions: 0 };
      entry.revenue += Number(sale.total) || 0;
      entry.transactions += 1;
      latestDayMap.set(key, entry);
    });
    const latestDayRevenue = Array.from(latestDayMap.values()).sort((a, b) => a.key.localeCompare(b.key)).pop() || { key: '', revenue: 0, transactions: 0 };
    const latestDayDate = latestDayRevenue.key ? new Date(`${latestDayRevenue.key}T00:00:00`) : null;

    const buildDailySeries = () => {
      const grouped = new Map();
      completed.forEach((sale) => {
        const date = new Date(sale.createdAt);
        const key = toDateInputValue(date);
        const entry = grouped.get(key) || { name: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), revenue: 0, transactions: 0 };
        entry.revenue += Number(sale.total) || 0;
        entry.transactions += 1;
        grouped.set(key, entry);
      });
      const series = [];
      const cursor = new Date(start);
      while (cursor <= end) {
        const key = toDateInputValue(cursor);
        const entry = grouped.get(key) || { name: cursor.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), revenue: 0, transactions: 0 };
        series.push(entry);
        cursor.setDate(cursor.getDate() + 1);
      }
      return series;
    };

    const buildWeeklySeries = () => {
      const grouped = new Map();
      completed.forEach((sale) => {
        const date = new Date(sale.createdAt);
        const weekStart = new Date(date);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        weekStart.setHours(0, 0, 0, 0);
        const key = toDateInputValue(weekStart);
        const entry = grouped.get(key) || { name: `Week of ${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, revenue: 0, transactions: 0 };
        entry.revenue += Number(sale.total) || 0;
        entry.transactions += 1;
        grouped.set(key, entry);
      });
      return Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([, value]) => value);
    };

    const buildMonthlySeries = () => {
      const grouped = new Map();
      completed.forEach((sale) => {
        const date = new Date(sale.createdAt);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const entry = grouped.get(key) || { name: date.toLocaleDateString('en-US', { month: 'short' }), revenue: 0, transactions: 0 };
        entry.revenue += Number(sale.total) || 0;
        entry.transactions += 1;
        grouped.set(key, entry);
      });
      return Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([, value]) => value);
    };

    const daily = buildDailySeries();
    const weekly = buildWeeklySeries();
    const monthly = buildMonthlySeries();

    const categoryTotals = new Map();
    completed.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        const category = resolveItemCategory(item);
        const amount = Number(item.total) || (Number(item.price) || 0) * (Number(item.quantity) || 0);
        categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
      });
    });

    const categoryPalette = ['#3f7ee8', '#1d3b68', '#27c05a', '#f3bb1c', '#f97316', '#8b5cf6'];
    const categoryEntries = Array.from(categoryTotals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    const categoryTotalAmount = categoryEntries.reduce((sum, entry) => sum + entry.amount, 0);
    const categories = categoryEntries.map((entry, index) => ({
      ...entry,
      color: categoryPalette[index % categoryPalette.length],
      percentage: categoryTotalAmount ? Math.round((entry.amount / categoryTotalAmount) * 100) : 0
    }));

    const productMap = new Map();
    completed.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        const key = `${item.sku || item.name}`;
        const entry = productMap.get(key) || {
          product: item.name || 'Unnamed',
          sku: item.sku || '-',
          category: resolveItemCategory(item),
          unitsSold: 0,
          revenue: 0
        };
        entry.unitsSold += Number(item.quantity) || 0;
        entry.revenue += Number(item.total) || ((Number(item.price) || 0) * (Number(item.quantity) || 0));
        productMap.set(key, entry);
      });
    });
    const productRevenueTotal = Array.from(productMap.values()).reduce((sum, item) => sum + item.revenue, 0);
    const productRanking = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .map((item, index) => ({
        ...item,
        rank: index + 1,
        salesShare: productRevenueTotal ? (item.revenue / productRevenueTotal) * 100 : 0
      }));
    const bestSellingProduct = [...productRanking].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)[0] || null;
    const totalUnitsSold = productRanking.reduce((sum, item) => sum + item.unitsSold, 0);
    const stockedProducts = (products || []).filter((product) => Number(product.stock ?? product.currentQty ?? product.currentStock ?? 0) > 0);
    const soldProductKeys = new Set();
    productRanking.forEach((item) => {
      soldProductKeys.add(`sku:${normalizeLookupValue(item.sku)}`);
      soldProductKeys.add(`name:${normalizeLookupValue(item.product)}`);
    });
    const productsWithZeroSales = stockedProducts.filter((product) => {
      const skuKey = `sku:${normalizeLookupValue(product.sku)}`;
      const nameKey = `name:${normalizeLookupValue(product.name || product.productName)}`;
      return !soldProductKeys.has(skuKey) && !soldProductKeys.has(nameKey);
    }).length;

    const replacements = inRange.filter((sale) => isReplacementSale(sale));
    const replacementsByReasonMap = new Map();
    replacements.forEach((sale) => {
      const reason = sale.returnReason ? String(sale.returnReason) : 'Replacement issued';
      const entry = replacementsByReasonMap.get(reason) || { reason, count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += Number(sale.total) || 0;
      replacementsByReasonMap.set(reason, entry);
    });
    const normalizeReplacementStatus = (status) => {
      const normalized = String(status || '').trim().toLowerCase();
      if (normalized === 'pending') return 'Pending';
      if (normalized === 'approved') return 'Approved';
      if (normalized === 'rejected') return 'Rejected';
      if (normalized === 'cancelled') return 'Cancelled';
      if (['returned', 'partial return', 'partial-return', 'completed'].includes(normalized)) return 'Completed';
      return status || 'Pending';
    };
    const replacementRecords = replacements
      .map((sale) => {
        const rawId = sale._id?.toString?.() || String(sale._id || '');
        const dateValue = sale.returnedAt || sale.replacementStartDate || sale.createdAt;
        const dateObj = dateValue ? new Date(dateValue) : null;
        const requestedItems = Array.isArray(sale.replacementItems) ? sale.replacementItems : [];
        const issuedItems = Array.isArray(sale.issuedReplacementItems) ? sale.issuedReplacementItems : [];
        return {
          id: rawId,
          code: `RPL-${rawId.slice(-4).toUpperCase() || '0000'}`,
          transactionCode: `TXN-${rawId.slice(-4).toUpperCase() || '0000'}`,
          dateObj,
          dateLabel: dateObj && !Number.isNaN(dateObj.getTime())
            ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            : '-',
          status: normalizeReplacementStatus(sale.status),
          reason: sale.returnReason || 'Replacement processed',
          notes: sale.replacementCustomerRemarks || '',
          requestedItems,
          issuedItems,
          productLabel: requestedItems[0]?.name || 'Replacement item',
          productSku: requestedItems[0]?.sku || '-',
          extraItemCount: Math.max(0, requestedItems.length - 1),
          assessmentStatus: sale.assessmentStatus || 'Pending',
          assessmentCondition: sale.assessmentCondition || '',
          assessmentFindings: sale.assessmentFindings || '',
          disposition: sale.returnedItemDisposition || 'For Inspection',
          eligibilityStatus: sale.replacementEligibilityStatus || '',
          ruleApplied: sale.replacementRuleApplied || '',
          withinPeriod: sale.withinReplacementPeriod,
          proofStatus: sale.proofOfPurchaseStatus || '',
          proofVerifiedBy: sale.proofOfPurchaseVerifiedBy || '',
          processedBy: sale.returnProcessedBy || sale.returnApprovedBy || sale.returnRequestedBy || '',
          auditTrail: Array.isArray(sale.replacementAuditTrail) ? sale.replacementAuditTrail : []
        };
      })
      .sort((a, b) => new Date(b.dateObj || 0) - new Date(a.dateObj || 0));
    const replacementActivityMap = new Map();
    replacementRecords.forEach((record) => {
      if (!record.dateObj || Number.isNaN(record.dateObj.getTime())) return;
      const key = toDateInputValue(record.dateObj);
      const current = replacementActivityMap.get(key) || {
        key,
        label: record.dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        cases: 0
      };
      current.cases += 1;
      replacementActivityMap.set(key, current);
    });
    const replacementActivity = Array.from(replacementActivityMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    const replacementStatusCounts = replacementRecords.reduce((counts, record) => {
      const key = record.status.toLowerCase();
      if (key in counts) counts[key] += 1;
      return counts;
    }, { pending: 0, approved: 0, completed: 0 });

    const openingBalance = Number(cashBalance?.openingBalance) || 0;
    const allAdjustmentsValue = (cashAdjustments || []).reduce((sum, adjustment) => {
      const amount = Number(adjustment.amount) || 0;
      return adjustment.type === 'remove' ? sum - amount : sum + amount;
    }, 0);
    const allCashSalesValue = sales.filter((sale) => hasSaleCashImpact(sale)).reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const currentBalance = openingBalance + allCashSalesValue + allAdjustmentsValue;
    const cashSales = inRange.filter((sale) => hasSaleCashImpact(sale));
    const periodSalesAdded = cashSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const periodAdjustments = (cashAdjustments || []).filter((adjustment) => {
      const createdAt = adjustment.createdAt ? new Date(adjustment.createdAt) : null;
      return createdAt && !Number.isNaN(createdAt.getTime()) && createdAt >= start && createdAt <= end;
    });
    const periodCashAdded = periodAdjustments.filter((adjustment) => adjustment.type !== 'remove').reduce((sum, adjustment) => sum + (Number(adjustment.amount) || 0), 0);
    const periodCashRemoved = periodAdjustments.filter((adjustment) => adjustment.type === 'remove').reduce((sum, adjustment) => sum + (Number(adjustment.amount) || 0), 0);
    const periodNetMovement = periodSalesAdded + periodCashAdded - periodCashRemoved;
    const salesBeforePeriod = sales.filter((sale) => {
      const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
      return createdAt && createdAt < start && hasSaleCashImpact(sale);
    }).reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const adjustmentsBeforePeriod = (cashAdjustments || []).filter((adjustment) => {
      const createdAt = adjustment.createdAt ? new Date(adjustment.createdAt) : null;
      return createdAt && createdAt < start;
    }).reduce((sum, adjustment) => sum + (adjustment.type === 'remove' ? -(Number(adjustment.amount) || 0) : (Number(adjustment.amount) || 0)), 0);
    const periodOpeningPosition = openingBalance + salesBeforePeriod + adjustmentsBeforePeriod;
    const periodClosingPosition = periodOpeningPosition + periodNetMovement;
    const cashActivityMap = new Map();
    cashSales.forEach((sale) => {
      const date = new Date(sale.createdAt);
      const key = toDateInputValue(date);
      const entry = cashActivityMap.get(key) || { key, label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), sales: 0, added: 0, removed: 0, net: 0 };
      entry.sales += Number(sale.total) || 0;
      cashActivityMap.set(key, entry);
    });
    periodAdjustments.forEach((adjustment) => {
      const date = new Date(adjustment.createdAt);
      const key = toDateInputValue(date);
      const entry = cashActivityMap.get(key) || { key, label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), sales: 0, added: 0, removed: 0, net: 0 };
      if (adjustment.type === 'remove') entry.removed += Number(adjustment.amount) || 0;
      else entry.added += Number(adjustment.amount) || 0;
      cashActivityMap.set(key, entry);
    });
    const cashActivity = Array.from(cashActivityMap.values()).sort((a, b) => a.key.localeCompare(b.key)).map((entry) => ({
      ...entry,
      net: entry.sales + entry.added - entry.removed
    }));
    const cashAdjustmentRecords = [...periodAdjustments].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).map((adjustment) => {
      const rawId = adjustment._id?.toString?.() || String(adjustment._id || '');
      const dateObj = adjustment.createdAt ? new Date(adjustment.createdAt) : null;
      return {
        ...adjustment,
        id: rawId,
        code: `ADJ-${rawId.slice(-4).toUpperCase() || '0000'}`,
        amount: Number(adjustment.amount) || 0,
        typeLabel: adjustment.type === 'remove' ? 'Cash Removed' : 'Cash Added',
        dateLabel: dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj.toLocaleString() : '-'
      };
    });

    const recentTransactions = [...inRange]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .map((sale) => {
        const dateObj = sale.createdAt ? new Date(sale.createdAt) : null;
        const rawId = sale._id?.toString?.() || String(sale._id || '');
        return {
          id: rawId,
          code: `TXN-${rawId.slice(-4).toUpperCase() || '0000'}`,
          dateLabel: dateObj ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-',
          timeLabel: dateObj ? dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '-',
          customer: sale.customerName?.trim() || '',
          items: Array.isArray(sale.items) ? sale.items.length : 0,
          subtotal: Number(sale.subtotal || sale.total) || 0,
          discountAmount: Number(sale.discountAmount) || 0,
          taxRate: Number(sale.taxRate) || 0,
          taxAmount: Number(sale.taxAmount) || 0,
          deliveryFee: Number(sale.deliveryFee) || 0,
          total: Number(sale.total) || 0,
          amountTendered: Number(sale.amountTendered || sale.total) || 0,
          changeAmount: Number(sale.changeAmount) || 0,
          itemsList: Array.isArray(sale.items) ? sale.items : [],
          customerPhone: sale.customerPhone?.trim() || '',
          customerEmail: sale.customerEmail?.trim() || '',
          customerAddress: sale.customerAddress?.trim() || '',
          notes: sale.notes || ''
        };
      });

    const summaryCards = [
      {
        key: 'latest-day',
        label: 'Latest Day Revenue',
        value: formatCurrency(latestDayRevenue.revenue),
        helper: latestDayDate
          ? `${latestDayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${latestDayRevenue.transactions} transactions`
          : 'No completed sales yet',
        icon: ShoppingCart
      },
      {
        key: 'transactions',
        label: 'Total Transactions',
        value: formatCount(totalTransactions),
        helper: `over ${durationDays} days`,
        icon: ClipboardList
      },
      {
        key: 'net-sales',
        variant: 'primary',
        label: 'Net Sales',
        value: formatCurrency(netSales),
        helper: `${formatCount(completedTransactions)} completed transactions`,
        icon: DollarSign
      },
      {
        key: 'completion-rate',
        label: 'Completion Rate',
        value: `${completionRate}%`,
        helper: `${formatCount(completedTransactions)} of ${formatCount(totalTransactions)} transactions completed`,
        icon: CheckCircle2
      },
      {
        key: 'avg-transaction',
        label: 'Avg. Transaction Value',
        value: formatCurrency(avgTransactionValue),
        helper: 'Completed sales only',
        icon: BarChart3
      }
    ];

    return {
      rangeLabel: `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      summaryCards,
      dailySalesData: daily,
      summaryTrendData: { day: daily, week: weekly, month: monthly },
      categoryData: categories,
      productRanking,
      productPerformance: {
        bestSellingProduct,
        totalUnitsSold,
        distinctProductsSold: productRanking.length,
        productsWithZeroSales,
        stockedProductCount: stockedProducts.length,
        topRevenueProduct: productRanking[0] || null
      },
      replacementsByReason: Array.from(replacementsByReasonMap.values()).sort((a, b) => b.amount - a.amount),
      replacementRecords,
      replacementActivity,
      replacementStatusCounts,
      replacementMetrics: {
        count: replacements.length,
        amount: replacements.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0),
        rate: completedTransactions ? (replacements.length / completedTransactions) * 100 : 0,
        completedTransactions,
        salesChange: prevTotalSales ? ((totalSales - prevTotalSales) / prevTotalSales) * 100 : 0
      },
      reconciliationData: {
        openingBalance,
        currentBalance,
        periodOpeningPosition,
        periodClosingPosition,
        periodSalesAdded,
        periodCashAdded,
        periodCashRemoved,
        periodNetMovement,
        cashActivity,
        cashAdjustmentRecords
      },
      recentTransactions,
      recentAdjustments: cashAdjustmentRecords.slice(0, 5)
    };
  }, [cashAdjustments, cashBalance, customDateRange.end, customDateRange.start, dateFilter, products, sales]);

  const summaryTrendSeries = reportData.summaryTrendData[summaryTrendView] || [];
  const visibleRecentTransactions = showAllRecentTransactions
    ? reportData.recentTransactions
    : reportData.recentTransactions.slice(0, 5);
  const visiblePerformanceTransactions = showAllPerformanceTransactions
    ? reportData.recentTransactions
    : reportData.recentTransactions.slice(0, 10);
  const topRevenueProducts = topProductLimit === 'all'
    ? reportData.productRanking
    : reportData.productRanking.slice(0, Number(topProductLimit));
  const sortedProductRanking = [...reportData.productRanking]
    .sort((a, b) => (
      productRankingSort === 'units'
        ? b.unitsSold - a.unitsSold || b.revenue - a.revenue
        : b.revenue - a.revenue || b.unitsSold - a.unitsSold
    ));
  const visibleReplacementRecords = showAllReplacementRecords
    ? reportData.replacementRecords
    : reportData.replacementRecords.slice(0, 5);
  const visibleCashAdjustments = showAllCashAdjustments
    ? reportData.reconciliationData.cashAdjustmentRecords
    : reportData.reconciliationData.cashAdjustmentRecords.slice(0, 5);

  const handleExportReport = () => {
    const rows = reportData.recentTransactions.map((transaction) => ([
      transaction.code,
      transaction.dateLabel,
      transaction.timeLabel,
      transaction.customer,
      transaction.items,
      transaction.total,
      transaction.status
    ]));
    const csv = [['Transaction', 'Date', 'Time', 'Customer', 'Items', 'Total', 'Status'], ...rows]
      .map((row) => row.map((cell) => toCsvSafe(cell)).join(','))
      .join('\n');
    downloadTextFile(`sales-report-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const renderSalesInsights = () => (
    <div className="smart-insights-section sales-insights-overview">
      <div className="insights-header">
        <div className="insights-title-row">
          <div className="insights-title"><Lightbulb size={20} /> Sales Insights</div>
        </div>
        <p className="insights-subtitle">Sales analysis and recommendations for the selected horizon.</p>
        <div className="insights-controls">
          <div className={`insights-dropdown ${isForecastMenuOpen ? 'open' : ''}`}>
            <button type="button" className="insights-dropdown-trigger" onClick={() => setIsForecastMenuOpen((prev) => !prev)}>
              <span>{selectedForecastLabel}</span>
              <ChevronDown size={16} />
            </button>
            {isForecastMenuOpen && (
              <div className="insights-dropdown-menu">
                {forecastOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`insights-dropdown-item ${option.value === forecastHorizon ? 'active' : ''}`}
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
          <button type="button" className="insights-generate-btn active" disabled={forecastLoading} onClick={handleGenerateInsights}>
            <Sparkles size={16} />
            {forecastLoading ? 'Generating...' : 'Generate Insights'}
          </button>
        </div>
      </div>

      {forecastError && <div className="insights-error">{forecastError}</div>}
      {forecastLoading ? (
        <div className="insights-loading">
          <div className="insights-loading-icon"><Activity size={26} /></div>
          <div className="insights-loading-text">Running Agentic AI analysis on historical transactions...</div>
        </div>
      ) : forecastData?.items?.length ? (
        <div className="forecast-results">
          {['highDemand', 'mediumDemand', 'lowDemand'].map((groupKey) => {
            const items = forecastData?.groups?.[groupKey] || [];
            if (!items.length) return null;
            const titleMap = { highDemand: 'High Demand', mediumDemand: 'Moderate Demand', lowDemand: 'Low Demand' };
            const dotClassMap = { highDemand: 'high', mediumDemand: 'medium', lowDemand: 'low' };
            return (
              <div key={groupKey} className="forecast-group">
                <div className="forecast-group-header">
                  <span className={`forecast-group-dot ${dotClassMap[groupKey]}`}></span>
                  <h4>{titleMap[groupKey]}</h4>
                  <span className="forecast-group-count">({items.length})</span>
                </div>
                <div className="forecast-group-grid">
                  {items.map((item) => (
                    <div key={item.productId || item.sku} className={`forecast-card ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                      <div className="forecast-badge">{item.demandLevel} Demand</div>
                      <div className="forecast-title">{item.productName}</div>
                      <div className="forecast-subtitle">{item.subtitle || 'Demand forecast based on recent performance.'}</div>
                      <p className="forecast-description">{item.narrative}</p>
                      <div className={`forecast-reco ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                        <Sparkles size={14} />
                        <span><strong>Recommendation:</strong> {item.recommendation}</span>
                      </div>
                      <div className="forecast-actions">
                        <button type="button" className="forecast-btn ghost" onClick={() => setSelectedInsight(item)}><Eye size={15} />View Details</button>
                        <button type="button" className="forecast-btn" onClick={() => downloadItemReport(item)}><FileText size={15} />Generate Report</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="insights-empty">
          <div className="insights-empty-icon"><Activity size={22} /></div>
          <p>Select a forecast horizon and click <strong>Generate Insights</strong> to see sales insights for your store.</p>
        </div>
      )}
    </div>
  );

  useEffect(() => {
    if (!setHeaderActions) return undefined;
    setHeaderActions(
      <div className="sales-header-actions">
        <div className="filter-dropdown-container sales-report-header-dropdown">
          <button
            type="button"
            className={`filter-dropdown-btn sales-report-header-filter ${dateFilter !== 'Last 30 Day Horizon' || isDateMenuOpen ? 'active' : ''}`}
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
        <button className="export-report-btn sales-header-action" type="button" onClick={handleExportReport}>
          <Upload size={18} />
          <span>Export Report</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [dateFilter, isDateMenuOpen, setHeaderActions]);

  return (
    <div className="sales-report-container">
      {isLoading && !loadError && <div className="report-empty">Loading report...</div>}
      {loadError && <div className="report-empty">{loadError}</div>}

      {renderSalesInsights()}

      <div className="report-tabs">
        <button type="button" className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`} onClick={() => setActiveTab('summary')}><Clock size={16} />Summary</button>
        <button type="button" className={`tab-btn ${activeTab === 'performance-trend' ? 'active' : ''}`} onClick={() => setActiveTab('performance-trend')}><TrendingUp size={16} />Performance &amp; Trend</button>
        <button type="button" className={`tab-btn ${activeTab === 'product-category' ? 'active' : ''}`} onClick={() => setActiveTab('product-category')}><BarChart3 size={16} />Product &amp; Category</button>
        <button type="button" className={`tab-btn ${activeTab === 'replacements' ? 'active' : ''}`} onClick={() => setActiveTab('replacements')}><RotateCcw size={16} />Replacements</button>
        <button type="button" className={`tab-btn ${activeTab === 'cash-reconciliation' ? 'active' : ''}`} onClick={() => setActiveTab('cash-reconciliation')}><Wallet size={16} />Cash &amp; Reconciliation</button>
      </div>

      {activeTab === 'summary' && (
        <div className="summary-content inventory-summary-dashboard sales-report-summary-layout">
          <div className="ir-kpi-grid">
            {reportData.summaryCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.key} className={`ir-kpi-card sales-kpi-${card.key} ${card.variant === 'primary' ? 'ir-kpi-feature' : ''}`}>
                  <div className="ir-kpi-head">
                    <span>{card.label}</span>
                    <div className="ir-kpi-icon"><Icon size={20} /></div>
                  </div>
                  <strong>{card.value}</strong>
                  <p>{card.helper}</p>
                </div>
              );
            })}
          </div>

          <section className="ir-summary-panel sales-summary-panel">
            <div className="sr-panel-header">
              <div>
                <h3>Revenue Trend</h3>
                <p>Revenue across the selected period.</p>
              </div>
              <div className="sales-report-segmented-toggle">
                {['day', 'week', 'month'].map((view) => (
                  <button key={view} type="button" className={`tab-btn ${summaryTrendView === view ? 'active' : ''}`} onClick={() => setSummaryTrendView(view)}>
                    {view.charAt(0).toUpperCase() + view.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="summary-trend-chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={summaryTrendSeries} margin={{ top: 12, right: 18, bottom: 8, left: 8 }}>
                  <defs>
                    <linearGradient id="summaryTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#e8550d" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#e8550d" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} minTickGap={36} />
                  <YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Revenue']} />
                  <Area type="monotone" dataKey="revenue" stroke="#e8550d" strokeWidth={3} fill="url(#summaryTrendFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="ir-summary-panel sales-summary-panel">
            <div className="sr-panel-header">
              <div>
                <h3>Sales by Category</h3>
                <p>Where recorded sales revenue is coming from.</p>
              </div>
            </div>
            <div className="summary-category-chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={reportData.categoryData} margin={{ top: 12, right: 18, bottom: 8, left: 8 }}>
                  <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} interval={0} />
                  <YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Sales']} />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} fill="#00a859" maxBarSize={112} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="ir-summary-panel ir-attention-panel sales-summary-panel sales-report-table-panel">
            <div className="sr-panel-header">
              <div>
                <h3>Recent Transactions</h3>
                <p>Most recent records for this selection.</p>
              </div>
            </div>
            <div className="reports-table-wrapper ir-attention-table-wrap sales-report-table-wrapper">
              <table className="reports-table recent-transactions-table sales-report-data-table">
                <thead>
                  <tr>
                    <th>TRANSACTION</th>
                    <th>DATE &amp; TIME</th>
                    <th>ITEMS</th>
                    <th>TOTAL</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="report-empty">No recent transactions in this range.</td>
                    </tr>
                  ) : visibleRecentTransactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td><strong>{transaction.code}</strong></td>
                      <td>{transaction.dateLabel}, {transaction.timeLabel}</td>
                      <td>{transaction.items}</td>
                      <td>{formatCurrency(transaction.total)}</td>
                      <td>
                        <button type="button" className="sr-icon-btn" title="View details" aria-label={`View ${transaction.code}`} onClick={() => setSelectedTransaction(transaction)}>
                          <Eye size={17} color="#0f2748" strokeWidth={2.25} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visibleRecentTransactions.length} of {reportData.recentTransactions.length} transactions</span>
              {reportData.recentTransactions.length > 5 && (
                <button type="button" onClick={() => setShowAllRecentTransactions((prev) => !prev)}>
                  {showAllRecentTransactions ? 'Show Less' : 'See More'}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'performance-trend' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="summary-stats-grid">
            <div className="stat-card primary">
              <div className="stat-content-wrapper">
                <div className="stat-content">
                  <div className="stat-label">Revenue Window</div>
                  <div className="stat-value">{formatCurrency(reportData.dailySalesData.reduce((sum, row) => sum + (Number(row.revenue) || 0), 0))}</div>
                  <div className="stat-change positive"><TrendingUp size={14} /> {reportData.rangeLabel}</div>
                </div>
                <div className="stat-icon icon-primary"><DollarSign size={24} /></div>
              </div>
            </div>
            <div className="stat-card secondary">
              <div className="stat-content-wrapper">
                <div className="stat-content">
                  <div className="stat-label">Daily Data Points</div>
                  <div className="stat-value">{formatCount(reportData.dailySalesData.length)}</div>
                  <div className="stat-description">Connected to recorded transactions</div>
                </div>
                <div className="stat-icon icon-secondary"><Clock size={24} /></div>
              </div>
            </div>
            <div className="stat-card tertiary">
              <div className="stat-content-wrapper">
                <div className="stat-content">
                  <div className="stat-label">Best Category Share</div>
                  <div className="stat-value">{reportData.categoryData[0] ? `${reportData.categoryData[0].percentage}%` : '0%'}</div>
                  <div className="stat-description">{reportData.categoryData[0]?.name || 'No category data'}</div>
                </div>
                <div className="stat-icon icon-tertiary"><Package size={24} /></div>
              </div>
            </div>
            <div className="stat-card quaternary">
              <div className="stat-content-wrapper">
                <div className="stat-content">
                  <div className="stat-label">Replacement Rate</div>
                  <div className="stat-value">{reportData.replacementMetrics.rate.toFixed(1)}%</div>
                  <div className="stat-change negative"><TrendingDown size={14} /> Across the selected range</div>
                </div>
                <div className="stat-icon icon-quaternary"><RotateCcw size={24} /></div>
              </div>
            </div>
          </div>

          <div className="tab-content">
            <div className="sr-panel-header">
              <div>
                <h3 className="chart-title">Daily Sales Trend</h3>
                <p className="insights-subtitle">Completed sales captured from the live transaction log</p>
              </div>
            </div>
            <div className="summary-trend-chart">
              <ResponsiveContainer width="100%" height={320}>
                <RechartsLineChart data={reportData.dailySalesData}>
                  <CartesianGrid stroke="#d8e3f0" strokeDasharray="4 5" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip formatter={(value) => [formatCurrency(value), 'Revenue']} />
                  <Line type="monotone" dataKey="revenue" stroke="#3f7ee8" strokeWidth={3} dot={{ r: 3 }} />
                </RechartsLineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="tab-content performance-transactions-panel sales-report-table-panel">
            <div className="sr-panel-header">
              <div>
                <h3 className="chart-title">Transactions</h3>
                <p className="insights-subtitle">Detailed records behind the trend</p>
              </div>
            </div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table recent-transactions-table sales-report-data-table">
                <thead>
                  <tr>
                    <th>TRANSACTION ID</th>
                    <th>DATE &amp; TIME</th>
                    <th>ITEMS</th>
                    <th>TOTAL</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePerformanceTransactions.length === 0 ? (
                    <tr><td colSpan="5" className="report-empty">No transactions in this range.</td></tr>
                  ) : visiblePerformanceTransactions.map((transaction) => (
                    <tr key={`performance-${transaction.id}`}>
                      <td><strong>{transaction.code}</strong></td>
                      <td>{transaction.dateLabel}, {transaction.timeLabel}</td>
                      <td>{transaction.items}</td>
                      <td>{formatCurrency(transaction.total)}</td>
                      <td>
                        <button type="button" className="sr-icon-btn" title="View details" aria-label={`View ${transaction.code}`} onClick={() => setSelectedTransaction(transaction)}>
                          <Eye size={17} color="#0f2748" strokeWidth={2.25} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visiblePerformanceTransactions.length} of {reportData.recentTransactions.length} transactions</span>
              {reportData.recentTransactions.length > 10 && (
                <button type="button" onClick={() => setShowAllPerformanceTransactions((current) => !current)}>
                  {showAllPerformanceTransactions ? 'Show Less' : 'See More'}
                </button>
              )}
            </div>
          </div>

        </div>
      )}

      {activeTab === 'product-category' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="ir-kpi-grid product-performance-kpis">
            <div className="ir-kpi-card ir-kpi-feature">
              <div className="ir-kpi-head"><span>Best-Selling Product</span><div className="ir-kpi-icon"><ShoppingCart size={20} /></div></div>
              <strong>{reportData.productPerformance.bestSellingProduct?.product || 'No sales yet'}</strong>
              <p>{formatCount(reportData.productPerformance.bestSellingProduct?.unitsSold || 0)} units sold</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Best-Selling Category</span><div className="ir-kpi-icon"><BarChart3 size={20} /></div></div>
              <strong>{reportData.categoryData[0]?.name || 'No category sales'}</strong>
              <p>{formatCurrency(reportData.categoryData[0]?.amount || 0)}</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Units Sold</span><div className="ir-kpi-icon"><ClipboardList size={20} /></div></div>
              <strong>{formatCount(reportData.productPerformance.totalUnitsSold)}</strong>
              <p>{formatCount(reportData.productPerformance.distinctProductsSold)} distinct products</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Products With Zero Sales</span><div className="ir-kpi-icon"><AlertTriangle size={20} /></div></div>
              <strong>{formatCount(reportData.productPerformance.productsWithZeroSales)}</strong>
              <p>of {formatCount(reportData.productPerformance.stockedProductCount)} stocked products</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Top Product by Revenue</span><div className="ir-kpi-icon"><DollarSign size={20} /></div></div>
              <strong>{formatCurrency(reportData.productPerformance.topRevenueProduct?.revenue || 0)}</strong>
              <p>{reportData.productPerformance.topRevenueProduct?.product || 'No sales yet'}</p>
            </div>
          </div>

          <section className="ir-summary-panel product-revenue-chart-panel">
            <div className="sr-panel-header">
              <div><h3>Top Products by Revenue</h3><p>Ranked contribution for the selected period.</p></div>
              <select className="sales-report-select" value={topProductLimit} onChange={(event) => setTopProductLimit(event.target.value)} aria-label="Top products horizon">
                <option value="5">Top 5</option>
                <option value="10">Top 10</option>
                <option value="all">All</option>
              </select>
            </div>
            {topRevenueProducts.length ? (
              <div className="product-revenue-chart" style={{ height: `${Math.max(300, topRevenueProducts.length * 56)}px` }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={topRevenueProducts} layout="vertical" margin={{ top: 4, right: 28, bottom: 8, left: 20 }}>
                    <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                    <YAxis type="category" dataKey="product" width={190} tick={{ fill: '#536783', fontSize: 12 }} tickLine={false} axisLine={false} />
                    <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Revenue']} />
                    <Bar dataKey="revenue" radius={[0, 8, 8, 0]} maxBarSize={24}>
                      {topRevenueProducts.map((product, index) => <Cell key={product.sku || product.product} fill={index === 0 ? '#3f82dc' : '#efad00'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="report-empty">No product sales in this range.</div>}
          </section>

          <section className="ir-summary-panel product-category-contribution">
            <div className="sr-panel-header"><div><h3>Revenue by Category</h3><p>Category contribution to total product revenue.</p></div></div>
            <div className="product-category-list">
              {reportData.categoryData.length ? reportData.categoryData.map((category) => (
                <div className="product-category-row" key={category.name}>
                  <div><strong>{category.name}</strong><span>{formatCurrency(category.amount)} · {category.percentage}%</span></div>
                  <div className="product-category-track"><span style={{ width: `${category.percentage}%` }} /></div>
                </div>
              )) : <div className="report-empty">No category revenue in this range.</div>}
            </div>
          </section>

          <section className="ir-summary-panel ir-attention-panel product-ranking-panel sales-report-table-panel">
            <div className="sr-panel-header">
              <div><h3>Product Ranking</h3><p>Sorted from synchronized transaction line items.</p></div>
              <select className="sales-report-select" value={productRankingSort} onChange={(event) => setProductRankingSort(event.target.value)} aria-label="Product ranking sort">
                <option value="revenue">Sort by Revenue</option>
                <option value="units">Sort by Units Sold</option>
              </select>
            </div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table product-ranking-table sales-report-data-table">
                <thead><tr><th>RANK</th><th>PRODUCT</th><th>CATEGORY</th><th>UNITS SOLD</th><th>REVENUE</th><th>% OF SALES</th></tr></thead>
                <tbody>
                  {sortedProductRanking.length ? sortedProductRanking.map((product, index) => (
                    <tr key={`ranking-${product.sku}-${product.product}`}>
                      <td>{index + 1}</td>
                      <td><div className="product-cell"><span className="product-name">{product.product}</span><span className="sku-text">{product.sku}</span></div></td>
                      <td>{product.category}</td>
                      <td>{formatCount(product.unitsSold)}</td>
                      <td>{formatCurrency(product.revenue)}</td>
                      <td>{product.salesShare.toFixed(1)}%</td>
                    </tr>
                  )) : <tr><td colSpan="6" className="report-empty">No product sales in this range.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'replacements' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="ir-kpi-grid replacement-kpi-grid">
            <div className="ir-kpi-card ir-kpi-feature">
              <div className="ir-kpi-head"><span>Pending Replacements</span><div className="ir-kpi-icon"><RotateCcw size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.pending)}</strong>
              <p>Awaiting approval</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Approved</span><div className="ir-kpi-icon"><CheckCircle2 size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.approved)}</strong>
              <p>Approved, not yet released</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Completed</span><div className="ir-kpi-icon"><CheckCircle2 size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.completed)}</strong>
              <p>Replacement released</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Replacement Rate</span><div className="ir-kpi-icon"><AlertTriangle size={20} /></div></div>
              <strong>{reportData.replacementMetrics.rate.toFixed(1)}%</strong>
              <p>{formatCount(reportData.replacementMetrics.count)} of {formatCount(reportData.replacementMetrics.completedTransactions)} completed transactions</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Affected Transactions</span><div className="ir-kpi-icon"><ClipboardList size={20} /></div></div>
              <strong>{formatCount(reportData.replacementMetrics.count)}</strong>
              <p>Sales with a replacement case</p>
            </div>
          </div>

          <section className="ir-summary-panel replacement-activity-panel">
            <div className="sr-panel-header"><div><h3>Replacement Activity Over Time</h3><p>Cases raised per day in this period.</p></div></div>
            {reportData.replacementActivity.length ? (
              <div className="replacement-activity-chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={reportData.replacementActivity} margin={{ top: 10, right: 18, bottom: 8, left: 8 }}>
                    <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} />
                    <RechartsTooltip cursor={false} formatter={(value) => [value, 'Cases']} />
                    <Bar dataKey="cases" fill="#efad00" radius={[8, 8, 0, 0]} maxBarSize={54} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="report-empty">No replacement activity in this range.</div>}
          </section>

          <section className="ir-summary-panel replacement-reasons-panel">
            <div className="sr-panel-header"><div><h3>Replacement Reasons</h3><p>Recorded reason values from replacement cases.</p></div></div>
            <div className="replacement-reason-list">
              {reportData.replacementsByReason.length ? reportData.replacementsByReason.map((item) => (
                <div key={item.reason}><span>{item.reason}</span><strong>{item.count} {item.count === 1 ? 'case' : 'cases'}</strong></div>
              )) : <div className="report-empty">No replacement reasons in this range.</div>}
            </div>
          </section>

          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel replacement-records-panel">
            <div className="sr-panel-header"><div><h3>Replacement Records</h3><p>Cases synchronized with the replacement workflow.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table sales-report-data-table replacement-records-table">
                <thead><tr><th>REPLACEMENT ID</th><th>ORIGINAL TRANSACTION</th><th>PRODUCT</th><th>DATE</th><th>STATUS</th><th>REASON</th><th>ACTION</th></tr></thead>
                <tbody>
                  {visibleReplacementRecords.length ? visibleReplacementRecords.map((record) => (
                    <tr key={record.id}>
                      <td><strong>{record.code}</strong></td>
                      <td>{record.transactionCode}</td>
                      <td><div className="product-cell"><span className="product-name">{record.productLabel}{record.extraItemCount ? ` +${record.extraItemCount} more` : ''}</span><span className="sku-text">{record.productSku}</span></div></td>
                      <td>{record.dateLabel}</td>
                      <td><span className={`status-badge status-${record.status.toLowerCase()}`}>{record.status}</span></td>
                      <td>{record.reason}</td>
                      <td><button type="button" className="sr-icon-btn" title="View replacement" aria-label={`View ${record.code}`} onClick={() => setSelectedReplacement(record)}><Eye size={17} color="#0f2748" strokeWidth={2.25} /></button></td>
                    </tr>
                  )) : <tr><td colSpan="7" className="report-empty">No replacement records in this range.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visibleReplacementRecords.length} of {reportData.replacementRecords.length} replacement records</span>
              {reportData.replacementRecords.length > 5 && <button type="button" onClick={() => setShowAllReplacementRecords((current) => !current)}>{showAllReplacementRecords ? 'Show Less' : 'See More'}</button>}
            </div>
          </section>
          </div>
      )}

      {activeTab === 'cash-reconciliation' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="ir-kpi-grid cash-reconciliation-kpis">
            <div className="ir-kpi-card ir-kpi-feature"><div className="ir-kpi-head"><span>Current Cash Balance</span><div className="ir-kpi-icon"><Wallet size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.currentBalance)}</strong><p>All recorded cash activity</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Period Opening Position</span><div className="ir-kpi-icon"><Clock size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodOpeningPosition)}</strong><p>Balance before this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Sales Added</span><div className="ir-kpi-icon"><TrendingUp size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong><p>Recorded sales in this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Added</span><div className="ir-kpi-icon"><DollarSign size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong><p>Manual additions in this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Removed</span><div className="ir-kpi-icon"><TrendingDown size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong><p>Manual removals in this period</p></div>
          </div>

          <section className="ir-summary-panel cash-activity-panel">
            <div className="sr-panel-header"><div><h3>Cash Activity Over Time</h3><p>Recorded sales and manual cash movements in the selected period.</p></div></div>
            {reportData.reconciliationData.cashActivity.length ? <div className="cash-activity-chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}><AreaChart data={reportData.reconciliationData.cashActivity} margin={{ top: 12, right: 18, bottom: 8, left: 12 }}>
                <defs><linearGradient id="cashSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10a760" stopOpacity={0.18} /><stop offset="100%" stopColor="#10a760" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="label" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} /><YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} /><RechartsTooltip formatter={(value, name) => [formatCurrency(value), name]} cursor={{ stroke: '#cbd5e1', strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="sales" name="Sales" stroke="#10a760" strokeWidth={2.5} fill="url(#cashSalesFill)" /><Line type="monotone" dataKey="added" name="Cash Added" stroke="#347de0" strokeWidth={2.5} dot={{ r: 3 }} /><Line type="monotone" dataKey="removed" name="Cash Removed" stroke="#e65b19" strokeWidth={2.5} dot={{ r: 3 }} />
              </AreaChart></ResponsiveContainer>
              <div className="cash-chart-legend"><span className="sales">Sales</span><span className="added">Cash Added</span><span className="removed">Cash Removed</span></div>
            </div> : <div className="report-empty">No cash activity in this range.</div>}
          </section>

          <section className="ir-summary-panel cash-reconciliation-panel">
            <div className="sr-panel-header"><div><h3>Reconciliation Breakdown</h3><p>How the recorded cash position changed during this period.</p></div></div>
            <div className="cash-reconciliation-breakdown">
              <div className="cash-reconciliation-row"><span>Opening position</span><strong>{formatCurrency(reportData.reconciliationData.periodOpeningPosition)}</strong></div><div className="cash-reconciliation-row positive"><span>Sales added</span><strong>+{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong></div><div className="cash-reconciliation-row positive"><span>Manual cash added</span><strong>+{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong></div><div className="cash-reconciliation-row negative"><span>Manual cash removed</span><strong>-{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong></div><div className="cash-reconciliation-row net"><span>Net movement</span><strong>{reportData.reconciliationData.periodNetMovement < 0 ? '-' : '+'}{formatCurrency(Math.abs(reportData.reconciliationData.periodNetMovement))}</strong></div><div className="cash-reconciliation-row total"><span>Calculated closing position</span><strong>{formatCurrency(reportData.reconciliationData.periodClosingPosition)}</strong></div>
              <p className="cash-reconciliation-note">Calculated from recorded system activity. A physical drawer count is not stored, so no cash variance is inferred.</p>
            </div>
          </section>

          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel cash-adjustments-panel">
            <div className="sr-panel-header"><div><h3>Cash Adjustment Records</h3><p>Manual additions and removals synchronized with Payments &amp; Cash.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper"><table className="reports-table sales-report-data-table cash-adjustments-table"><thead><tr><th>ADJUSTMENT ID</th><th>TYPE</th><th>AMOUNT</th><th>REASON</th><th>DATE &amp; TIME</th><th>ACTION</th></tr></thead><tbody>
              {visibleCashAdjustments.length ? visibleCashAdjustments.map((adjustment) => <tr key={adjustment.id}><td><strong>{adjustment.code}</strong></td><td><span className={`cash-adjustment-type ${adjustment.type}`}>{adjustment.typeLabel}</span></td><td className={adjustment.type === 'remove' ? 'cash-amount-remove' : 'cash-amount-add'}>{adjustment.type === 'remove' ? '-' : '+'}{formatCurrency(adjustment.amount)}</td><td>{adjustment.reason || 'Not specified'}</td><td>{adjustment.dateLabel}</td><td><button type="button" className="sr-icon-btn" title="View adjustment" aria-label={`View ${adjustment.code}`} onClick={() => setSelectedCashAdjustment(adjustment)}><Eye size={17} color="#0f2748" strokeWidth={2.25} /></button></td></tr>) : <tr><td colSpan="6" className="report-empty">No cash adjustments in this range.</td></tr>}
            </tbody></table></div>
            <div className="ir-attention-footer recent-transactions-footer"><span>Showing {visibleCashAdjustments.length} of {reportData.reconciliationData.cashAdjustmentRecords.length} cash adjustments</span>{reportData.reconciliationData.cashAdjustmentRecords.length > 5 && <button type="button" onClick={() => setShowAllCashAdjustments((current) => !current)}>{showAllCashAdjustments ? 'Show Less' : 'See More'}</button>}</div>
          </section>
        </div>
      )}

      {isCustomRangeModalOpen && (
        <div className="sales-date-modal-overlay" onClick={() => setIsCustomRangeModalOpen(false)}>
          <div className="sales-date-modal" onClick={(event) => event.stopPropagation()}>
            <div className="sales-date-modal-header">
              <div className="sales-date-modal-icon"><Calendar size={20} /></div>
              <div>
                <h3>Custom Range</h3>
                <p>{customRangeLabel}</p>
              </div>
              <button type="button" className="modal-close-btn5 sales-date-modal-close" onClick={() => setIsCustomRangeModalOpen(false)} title="Close" aria-label="Close custom range">
                <X size={18} />
              </button>
            </div>
            <div className="sales-date-modal-body">
              <label className="sales-date-modal-field">
                <span>Start date</span>
                <input type="date" value={customDateDraft.start} max={customDateDraft.end || todayInputValue} onChange={(event) => setCustomDateDraft((range) => ({ ...range, start: event.target.value }))} />
              </label>
              <label className="sales-date-modal-field">
                <span>End date</span>
                <input type="date" value={customDateDraft.end} min={customDateDraft.start} max={todayInputValue} onChange={(event) => setCustomDateDraft((range) => ({ ...range, end: event.target.value }))} />
              </label>
            </div>
            <div className="sales-date-modal-actions">
              <button type="button" className="sales-date-action-btn secondary" onClick={() => setIsCustomRangeModalOpen(false)}>Cancel</button>
              <button type="button" className="sales-date-action-btn primary" onClick={applyCustomRange}>Apply Date Range</button>
            </div>
          </div>
        </div>
      )}

      {selectedReplacement && (
        <div className="insight-modal-overlay" onClick={() => setSelectedReplacement(null)}>
          <div className="sr-transaction-modal replacement-detail-modal" onClick={(event) => event.stopPropagation()}>
            <div className="insight-modal-header">
              <div><h3>{selectedReplacement.code}</h3><p>Original transaction: {selectedReplacement.transactionCode}</p></div>
              <button type="button" className="modal-close-btn5" title="Close" onClick={() => setSelectedReplacement(null)}><X size={18} /></button>
            </div>

            <div className="replacement-detail-summary">
              <div><span>Date</span><strong>{selectedReplacement.dateLabel}</strong></div>
              <div><span>Status</span><strong>{selectedReplacement.status}</strong></div>
              <div><span>Reason</span><strong>{selectedReplacement.reason}</strong></div>
              <div><span>Processed By</span><strong>{selectedReplacement.processedBy || 'Not recorded'}</strong></div>
            </div>

            <div className="replacement-detail-columns">
              <div className="replacement-detail-column">
                <div className="replacement-detail-section">
                  <h4>Requested Replacement Items</h4>
                  <div className="replacement-detail-items">
                    {selectedReplacement.requestedItems.map((item, index) => (
                      <div key={`requested-${item.sku}-${index}`}>
                        <div><strong>{item.name}</strong><span>{item.sku || 'No SKU'}</span></div>
                        <span>{formatCount(item.quantity)} x {formatCurrency(item.price)}</span>
                        <strong>{formatCurrency(Number(item.total) || (Number(item.quantity) * Number(item.price)))}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="replacement-detail-section">
                  <h4>Issued Replacement Items</h4>
                  {selectedReplacement.issuedItems.length ? (
                    <div className="replacement-detail-items">
                      {selectedReplacement.issuedItems.map((item, index) => (
                        <div key={`issued-${item.sku}-${index}`}>
                          <div><strong>{item.name}</strong><span>{item.sku || 'No SKU'}</span></div>
                          <span>{formatCount(item.quantity)} x {formatCurrency(item.price)}</span>
                          <strong>{formatCurrency(Number(item.total) || (Number(item.quantity) * Number(item.price)))}</strong>
                        </div>
                      ))}
                    </div>
                  ) : <p className="replacement-detail-empty">No replacement items have been released yet.</p>}
                </div>
              </div>

              <div className="replacement-detail-column">
                <div className="replacement-detail-section">
                  <h4>Assessment &amp; Eligibility</h4>
                  <div className="replacement-detail-grid">
                    <div><span>Assessment</span><strong>{selectedReplacement.assessmentStatus}</strong></div>
                    <div><span>Condition</span><strong>{selectedReplacement.assessmentCondition || 'Not recorded'}</strong></div>
                    <div><span>Disposition</span><strong>{selectedReplacement.disposition}</strong></div>
                    <div><span>Eligibility</span><strong>{selectedReplacement.eligibilityStatus || 'Not recorded'}</strong></div>
                    <div><span>Within Period</span><strong>{selectedReplacement.withinPeriod == null ? 'Not recorded' : selectedReplacement.withinPeriod ? 'Yes' : 'No'}</strong></div>
                    <div><span>Proof Status</span><strong>{selectedReplacement.proofStatus || 'Not recorded'}</strong></div>
                  </div>
                  {selectedReplacement.assessmentFindings && <p className="replacement-detail-note"><strong>Findings:</strong> {selectedReplacement.assessmentFindings}</p>}
                  {selectedReplacement.ruleApplied && <p className="replacement-detail-note"><strong>Rule applied:</strong> {selectedReplacement.ruleApplied}</p>}
                  {selectedReplacement.notes && <p className="replacement-detail-note"><strong>Remarks:</strong> {selectedReplacement.notes}</p>}
                </div>

                {selectedReplacement.auditTrail.length > 0 && (
                  <div className="replacement-detail-section">
                    <h4>Workflow History</h4>
                    <div className="replacement-audit-list">
                      {selectedReplacement.auditTrail.map((entry, index) => (
                        <div key={`${entry.action}-${entry.createdAt}-${index}`}>
                          <strong>{entry.action || 'Update'}</strong>
                          <span>{entry.actor || 'System'} · {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Date not recorded'}</span>
                          {entry.remarks && <p>{entry.remarks}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedTransaction && (
        <div className="insight-modal-overlay" onClick={() => setSelectedTransaction(null)}>
          <div className="sr-transaction-modal sr-receipt-modal" onClick={(event) => event.stopPropagation()}>
            <div className="insight-modal-header">
              <div>
                <h3>Transaction Details</h3>
                <p>Receipt record</p>
              </div>
              <button type="button" className="modal-close-btn5" title="Close" onClick={() => setSelectedTransaction(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="sr-receipt-brand">
              <strong>David&apos;s Home Finishing Center</strong>
              <span>Official Receipt</span>
            </div>

            <div className="sr-receipt-divider" />
            <div className="sr-receipt-meta">
              <strong>{selectedTransaction.code}</strong>
              <span>{selectedTransaction.dateLabel} at {selectedTransaction.timeLabel}</span>
            </div>

            <div className="sr-receipt-divider dashed" />
            <div className="sr-receipt-items">
              {selectedTransaction.itemsList.length ? selectedTransaction.itemsList.map((item, index) => {
                const quantity = Number(item.quantity) || 0;
                const price = Number(item.price) || 0;
                const lineTotal = Number(item.total) || (price * quantity);
                return (
                  <div className="sr-receipt-item" key={`${item.sku || item.name}-${index}`}>
                    <div>
                      <strong>{item.name || 'Unnamed item'}</strong>
                      <span>{quantity} x {formatCurrency(price)}{item.sku ? ` · ${item.sku}` : ''}</span>
                    </div>
                    <strong>{formatCurrency(lineTotal)}</strong>
                  </div>
                );
              }) : <div className="sr-receipt-empty">No items found.</div>}
            </div>

            <div className="sr-receipt-divider dashed" />
            <div className="sr-receipt-totals">
              <div><span>Subtotal</span><span>{formatCurrency(selectedTransaction.subtotal)}</span></div>
              {selectedTransaction.discountAmount > 0 && <div><span>Discount</span><span>-{formatCurrency(selectedTransaction.discountAmount)}</span></div>}
              <div><span>VAT ({Math.round(selectedTransaction.taxRate * 100)}%)</span><span>{formatCurrency(selectedTransaction.taxAmount)}</span></div>
              {selectedTransaction.deliveryFee > 0 && <div><span>Delivery Fee</span><span>{formatCurrency(selectedTransaction.deliveryFee)}</span></div>}
              <div className="total"><strong>Total</strong><strong>{formatCurrency(selectedTransaction.total)}</strong></div>
              <div><span>Amount Tendered</span><span>{formatCurrency(selectedTransaction.amountTendered)}</span></div>
              <div className="change"><span>Change</span><strong>{formatCurrency(selectedTransaction.changeAmount)}</strong></div>
            </div>

            <div className="sr-receipt-footer">Thank you for your purchase.</div>
          </div>
        </div>
      )}

      {selectedCashAdjustment && (
        <div className="insight-modal-overlay" onClick={() => setSelectedCashAdjustment(null)}>
          <div className="sr-transaction-modal cash-adjustment-detail-modal" onClick={(event) => event.stopPropagation()}>
            <div className="insight-modal-header">
              <div><h3>{selectedCashAdjustment.code}</h3><p>Cash adjustment record</p></div>
              <button type="button" className="modal-close-btn5" title="Close" onClick={() => setSelectedCashAdjustment(null)}><X size={18} /></button>
            </div>
            <div className="cash-adjustment-detail-summary">
              <div><span>Movement</span><strong>{selectedCashAdjustment.typeLabel}</strong></div>
              <div><span>Amount</span><strong className={selectedCashAdjustment.type === 'remove' ? 'cash-amount-remove' : 'cash-amount-add'}>{selectedCashAdjustment.type === 'remove' ? '-' : '+'}{formatCurrency(selectedCashAdjustment.amount)}</strong></div>
              <div><span>Date &amp; Time</span><strong>{selectedCashAdjustment.dateLabel}</strong></div>
            </div>
            <div className="cash-adjustment-detail-field"><span>Reason</span><strong>{selectedCashAdjustment.reason || 'Not specified'}</strong></div>
            <div className="cash-adjustment-detail-field"><span>Notes</span><p>{selectedCashAdjustment.notes || 'No notes were recorded for this adjustment.'}</p></div>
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
            <div className="insight-modal-overlay" onClick={() => setSelectedInsight(null)}>
              <div ref={modalRef} className="insight-modal insight-modal--sales" onClick={(event) => event.stopPropagation()}>
                <div className="insight-modal-header insight-modal-header--sales">
                  <div>
                    <div className="insight-modal-title-row">
                      <h3>{selectedInsight.productName}</h3>
                      <span className={`insight-demand-pill ${String(selectedInsight.demandLevel || 'Moderate').toLowerCase()}`}>{selectedInsight.demandLevel || 'Moderate'} Demand</span>
                    </div>
                    <p>{selectedInsight.sku || 'No SKU'} • {selectedInsight.unit || 'unit'}</p>
                  </div>
                  <button type="button" className="modal-close-btn5" title="Close" onClick={() => setSelectedInsight(null)}>
                    <X size={18} />
                  </button>
                </div>

                <div className="insight-modal-grid">
                  <div className="insight-modal-metric"><span>Probability</span><strong>{selectedInsight.probability || 0}%</strong></div>
                  <div className="insight-modal-metric"><span>Expected Total</span><strong>{selectedInsight.expectedTotal || 0}</strong></div>
                  <div className="insight-modal-metric"><span>Range</span><strong>{selectedInsight.rangeLow || 0}–{selectedInsight.rangeHigh || 0}</strong></div>
                  <div className="insight-modal-metric"><span>Demand Level</span><strong>{selectedInsight.demandLevel || 'Moderate'}</strong></div>
                  <div className="insight-modal-metric"><span>Urgency</span><strong>{selectedInsight.urgencyLabel || 'Soon'}</strong></div>
                  <div className="insight-modal-metric"><span>Horizon</span><strong>{modalHorizon} days</strong></div>
                </div>

                <p className="insight-modal-text">{selectedInsight.narrative}</p>

                <div className="insight-modal-chart-grid">
                  <div className="insight-chart-card insight-chart-card--line">
                    <div className="insight-chart-head">
                      <div>
                        <p className="insight-chart-kicker">Demand Evolution ({modalHorizon} days)</p>
                        <p className="insight-chart-subtitle">Statistical demand confidence across the selected sales horizon.</p>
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
                          <AreaChart data={demandEvolutionData}>
                            <defs>
                              <linearGradient id="salesDemandFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2563eb" stopOpacity={0.2} />
                                <stop offset="100%" stopColor="#2563eb" stopOpacity={0.03} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid stroke="#d6deeb" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                            <YAxis domain={[0, Math.max(100, Math.ceil(maxDemandValue / 10) * 10)]} hide />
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
                        <p className="insight-chart-subtitle">Actual daily units sold used to support the sales insight.</p>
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
                          <RechartsLineChart data={recentSalesHistoryData}>
                            <CartesianGrid stroke="#d6deeb" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                            <YAxis domain={[0, Math.max(1, Math.ceil(maxSalesValue))]} hide />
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
                  <button type="button" className="forecast-btn ghost" onClick={() => setSelectedInsight(null)}>Close</button>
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
