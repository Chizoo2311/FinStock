import ReportPeriodSelect from '../../../components/ReportPeriodSelect';
import ViewIcon from '../../../components/ViewIcon';
import StyledSelect from '../../../components/StyledSelect';
import useOutsidePieTooltip from '../../../hooks/useOutsidePieTooltip';
import { summarizeReplacementReasons } from '../../../utils/replacementReasons.mjs';
import useInsightScrollLock from '../../../hooks/useInsightScrollLock';
import InsightSummary from '../../../components/InsightSummary';
import InsightStockProjection from '../../../components/InsightStockProjection';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { selectReplacementSources, replacementCaseType } from '../../../utils/replacementReport.mjs';
import { summarizePerformance, performanceComparison, defaultPerformanceInterval } from '../../../utils/salesPerformance.mjs';
import { useNavigate } from 'react-router-dom';
import { insightNextStep, runInsightNextStep } from '../../../utils/insightNextStep.mjs';
import { useInsightAction } from '../../../hooks/useInsightAction';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart as RechartsLineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  Legend,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  Activity,
  FileText,
  Search,
  Filter,
  ArrowUp,
  ArrowDown,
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
  Download,
  Wallet,
  ClipboardList,
  Check,
  CheckCircle2,
  ShoppingCart,
  X
} from 'lucide-react';
import '../CSS/SalesReport.css';
import '../CSS/CompactReports.css';
import { cashAPI, productAPI, replacementAPI, salesAPI, insightsAPI } from '../../../services/api';
import SystemState, { InlineEmptyState, InsightLoader, LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { csvRows } from '../../../utils/csvExport';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { loadAllReplacements } from '../../../utils/reportSources';

function ReportCatalogFilter({ label, value, options, defaultValue, onChange }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <div className="report-catalog-filter" ref={root} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
  }}>
    <span>{label}</span>
    <div className="filter-dropdown-container">
      <button ref={trigger} type="button" aria-label={`${label}: ${options.find(option => option.value === value)?.label}`} aria-expanded={open}
        className={`filter-dropdown-btn ${open || value !== defaultValue ? 'active' : ''}`} onClick={() => setOpen(current => !current)}>
        <span>{options.find(option => option.value === value)?.label}</span><ChevronDown size={16} className="chevron-icon" />
      </button>
      {open && <div className="filter-dropdown-menu">
        {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
          className={`filter-dropdown-item ${value === option.value ? 'active' : ''}`} onClick={() => {
            onChange(option.value); setOpen(false); trigger.current?.focus();
          }}>
          {value === option.value && <span className="checkmark">&#10003;</span>}<span>{option.label}</span>
        </button>)}
      </div>}
    </div>
  </div>;
}

const toDateInputValue = (date) => date.toISOString().slice(0, 10);
const toBusinessDateValue = (date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(date);
const formatCount = (value) => Number(value || 0).toLocaleString('en-US');
const REASON_COLORS = ['#3b8ff5', '#52d4aa', '#ffd477', '#fb8795', '#b48aeb', '#cbd5e1', '#06b6d4', '#84cc16'];
const normalizeLookupValue = (value) => String(value || '').trim().toLowerCase();
const DATE_FILTER_OPTIONS = [
  'All Time',
  'Last 7 Day Horizon',
  'Last 30 Day Horizon',
  'Last 3 Months',
  'Last 6 Months',
  'Last Year',
  'Custom Range'
];
const isReplacementSale = (sale) => (
  (Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0)
  || (Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0)
);
const isCompletedSale = (sale) => {
  const status = String(sale?.status || '').trim().toLowerCase();
  return ['completed', 'complete', 'paid', 'success', 'successful', 'done'].includes(status)
    || (isReplacementSale(sale) && ['approved', 'returned', 'partial return', 'partial-return', 'pending', 'rejected', 'cancelled'].includes(status));
};

const SalesReport = ({ setHeaderActions }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useUrlTab('summary', ['summary', 'performance-trend', 'product-category', 'replacements', 'cash-reconciliation']);
  const [summaryTrendView, setSummaryTrendView] = useUrlTab('day', ['day', 'week', 'month'], 'trendTab');
  const [showAllRecentTransactions, setShowAllRecentTransactions] = useState(false);
  const [performanceLimit, setPerformanceLimit] = useState(10);
  const [performanceIntervals, setPerformanceIntervals] = useState({});
  const [performanceSearch, setPerformanceSearch] = useState('');
  const [performanceSort, setPerformanceSort] = useState('newest');
  const [topProductLimit, setTopProductLimit] = useState('5');
  const [topCategoryLimit, setTopCategoryLimit] = useState('5');
  const [productRankingLimit, setProductRankingLimit] = useState(10);
  const [productRankingSort, setProductRankingSort] = useState('revenue');
  const [productFilterMenu, setProductFilterMenu] = useState(null);
  const [caseType, setCaseType] = useState('All');
  const [caseStatus, setCaseStatus] = useState('All');
  const [showAllReplacementRecords, setShowAllReplacementRecords] = useState(false);
  const [selectedReplacement, setSelectedReplacement] = useState(null);
  const { pieEvents, tooltipProps: pieTooltipProps } = useOutsidePieTooltip();
  const replacementDialog = useRef(null);
  useEffect(() => {
    if (!selectedReplacement) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    replacementDialog.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [selectedReplacement]);
  const [showAllCashAdjustments, setShowAllCashAdjustments] = useState(false);
  const [selectedCashAdjustment, setSelectedCashAdjustment] = useState(null);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [dateFilter, setDateFilter] = useState('All Time');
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
  const salesRead = useCachedQuery('sales', {}, () => salesAPI.getAll(), { fallback: [] });
  const productsRead = useCachedQuery('products', {}, () => productAPI.getAll(), { fallback: [] });
  const balanceRead = useCachedQuery('cash-balance', {}, () => cashAPI.getBalance());
  const adjustmentsRead = useCachedQuery('cash-adjustments', {}, () => cashAPI.getAdjustments(), { fallback: [] });
  const replacementsRead = useCachedQuery('all-replacements', {}, () => loadAllReplacements((query) => replacementAPI.list(query)), { fallback: [], refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: activeTab === 'replacements' ? 30000 : false });
  const sales = salesRead.data;
  const products = productsRead.data;
  const cashBalance = balanceRead.data;
  const cashAdjustments = adjustmentsRead.data;
  const replacementRequests = replacementsRead.data;
  const sources = [['Sales', salesRead], ['Products', productsRead], ['Cash balance', balanceRead], ['Cash adjustments', adjustmentsRead], ['Replacements', replacementsRead]];
  const failedSourcesKey = sources.filter(([, read]) => read.error).map(([key]) => key).join('|');
  const loadedSourcesKey = sources.filter(([, read]) => read.hasData).map(([key]) => key).join('|');
  const failedSources = useMemo(() => failedSourcesKey ? failedSourcesKey.split('|') : [], [failedSourcesKey]);
  const loadedSourceKeys = useMemo(() => loadedSourcesKey ? loadedSourcesKey.split('|') : [], [loadedSourcesKey]);
  const isLoading = sources.some(([, read]) => read.loading);
  const loadError = failedSources.length ? `Unavailable: ${failedSources.join(', ')}. Previously loaded values may be out of date.` : '';
  const [forecastHorizon, setForecastHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const { processing: forecastLoading, cooldown: insightCooldown, run: runForecast } = useInsightAction();
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  useInsightScrollLock(Boolean(selectedInsight));
  const [insightVisibleCount, setInsightVisibleCount] = useState(10);
  const [salesInsightFilter, setSalesInsightFilterValue] = useState('all');
  const setSalesInsightFilter = (value) => { setSalesInsightFilterValue(value); setInsightVisibleCount(10); };
  const [insightChartWidths, setInsightChartWidths] = useState({ demand: 0, sales: 0 });
  const modalRef = useRef(null);
  const demandChartRef = useRef(null);
  const salesChartRef = useRef(null);


  useEffect(() => {
    if (!selectedInsight || !modalRef.current) return;
    modalRef.current.scrollTop = 0;
  }, [selectedInsight]);

  useEffect(() => {
    if (!selectedInsight) return undefined;

    let frameId = 0;
    let observer = null;

    const measureCharts = () => {
      setInsightChartWidths({
        demand: demandChartRef.current?.clientWidth || 0,
        sales: salesChartRef.current?.clientWidth || 0
      });
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(measureCharts);
    };

    scheduleMeasure();
    window.addEventListener('resize', scheduleMeasure);

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleMeasure);
      if (demandChartRef.current) observer.observe(demandChartRef.current);
      if (salesChartRef.current) observer.observe(salesChartRef.current);
    }

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', scheduleMeasure);
      if (observer) observer.disconnect();
    };
  }, [selectedInsight]);

  const earliestRecordTime = [...sales, ...cashAdjustments, ...replacementRequests].reduce((earliest, record) => {
    const time = new Date(record.createdAt).getTime();
    return Number.isFinite(time) ? Math.min(earliest, time) : earliest;
  }, Infinity);
  const resolveRange = useCallback((filter) => {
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
      case 'All Time':
        if (Number.isFinite(earliestRecordTime)) start.setTime(earliestRecordTime);
        cleanStart();
        break;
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
  }, [customDateRange.end, customDateRange.start, earliestRecordTime]);

  const forecastOptions = [
    { value: '7', label: '7 Day Horizon' },
    { value: '14', label: '14 Day Horizon' },
    { value: '30', label: '30 Day Horizon' }
  ];

  const topProductLimitOptions = [
    { value: '5', label: 'Top 5' },
    { value: '10', label: 'Top 10' },
    { value: 'all', label: 'All' }
  ];
  const productRankingSortOptions = [
    { value: 'revenue', label: 'Sort by Revenue' },
    { value: 'units', label: 'Sort by Units Sold' }
  ];
  const topProductLimitLabel = topProductLimitOptions.find((option) => option.value === topProductLimit)?.label || 'Top 5';
  const topCategoryLimitLabel = topProductLimitOptions.find((option) => option.value === topCategoryLimit)?.label || 'Top 5';
  const productRankingSortLabel = productRankingSortOptions.find((option) => option.value === productRankingSort)?.label || 'Sort by Revenue';

  const selectedForecastLabel =
    forecastOptions.find((option) => option.value === forecastHorizon)?.label || '7 Day Horizon';
  const todayInputValue = toDateInputValue(new Date());
  const customRangeLabel = customDateRange.start && customDateRange.end
    ? `${customDateRange.start} to ${customDateRange.end}`
    : 'Set date range';
  const formatCurrency = (value) => `₱${Number(value || 0).toLocaleString('en-PH')}`;
  const salesInsightItems = Array.isArray(forecastData?.items) ? forecastData.items : [];
  const getSalesInsightPriority = (item) => {
    const expectedTotal = Number(item?.expectedTotal || item?.forecastDemand || 0);
    const highThreshold = (Number(forecastData?.forecastDays || forecastHorizon || 7) || 7) * 5;
    const mediumThreshold = (Number(forecastData?.forecastDays || forecastHorizon || 7) || 7) * 2;
    const probability = Number(item?.probability || (expectedTotal > 0 ? Math.min(99, Math.round((expectedTotal / Math.max(1, highThreshold)) * 100)) : 0));
    const demandLevel = String(item?.demandLevel || '').toLowerCase();

    if (demandLevel === 'high' || expectedTotal >= highThreshold || probability >= 70) {
      return { key: 'high', label: 'High', tone: 'danger' };
    }
    if (demandLevel === 'medium' || demandLevel === 'moderate' || expectedTotal >= mediumThreshold || probability >= 35) {
      return { key: 'medium', label: 'Moderate', tone: 'warning' };
    }
    return { key: 'low', label: 'Low', tone: 'stable' };
  };
  const salesInsightRows = salesInsightItems
    .map((item) => {
      const trend = Array.isArray(item?.trend) ? item.trend.map((value) => Number(value) || 0) : [];
      const expectedTotal = Math.max(0, Math.round(Number(item?.expectedTotal || item?.forecastDemand || 0)));
      const highThreshold = (Number(forecastData?.forecastDays || forecastHorizon || 7) || 7) * 5;
      const probability = Math.round(Number(item?.probability || (expectedTotal > 0 ? Math.min(99, (expectedTotal / Math.max(1, highThreshold)) * 100) : 0)));
      const rangeLow = Math.max(0, Math.round(Number(item?.rangeLow ?? (trend.length ? Math.min(...trend) : 0))));
      const rangeHigh = Math.max(0, Math.round(Number(item?.rangeHigh ?? (trend.length ? Math.max(...trend) : expectedTotal))));
      const normalizedItem = {
        ...item,
        probability,
        expectedTotal,
        rangeLow,
        rangeHigh
      };
      const priority = getSalesInsightPriority(normalizedItem);
      const fallbackAction = priority.key === 'high'
        ? 'Prepare stock'
        : priority.key === 'medium'
          ? 'Review stock'
          : expectedTotal > 0
            ? 'Light monitor'
            : 'Low priority';
      return {
        ...normalizedItem,
        priority,
        revenue: Math.max(0, Number(item?.revenue || item?.expectedRevenue || 0)),
        urgencyLabel: item?.urgencyLabel || fallbackAction
      };
    })
    .sort((a, b) => {
      const order = { high: 0, medium: 1, low: 2 };
      if (order[a.priority.key] !== order[b.priority.key]) return order[a.priority.key] - order[b.priority.key];
      return Number(b.probability || 0) - Number(a.probability || 0);
    });
  const filteredSalesInsightRows = salesInsightFilter === 'all'
    ? salesInsightRows
    : salesInsightRows.filter((item) => item.priority.key === salesInsightFilter);
  const salesInsightCounts = salesInsightRows.reduce((counts, item) => {
    counts[item.priority.key] = (counts[item.priority.key] || 0) + 1;
    counts.all += 1;
    return counts;
  }, { all: 0, high: 0, medium: 0, low: 0 });
  const topSalesInsight = salesInsightRows[0] || null;
  const totalExpectedUnits = salesInsightRows.reduce((sum, item) => sum + Number(item.expectedTotal || 0), 0);
  const maxDemandBucketCount = Math.max(1, salesInsightCounts.high, salesInsightCounts.medium, salesInsightCounts.low);
  const salesDemandBuckets = [
    { key: 'high', label: 'High Demand', count: salesInsightCounts.high, tone: 'danger' },
    { key: 'medium', label: 'Moderate Demand', count: salesInsightCounts.medium, tone: 'warning' },
    { key: 'low', label: 'Low Demand', count: salesInsightCounts.low, tone: 'stable' }
  ];
  const salesInsightFilterOptions = [
    { key: 'all', label: 'All', count: salesInsightCounts.all },
    { key: 'high', label: 'High', count: salesInsightCounts.high },
    { key: 'medium', label: 'Moderate', count: salesInsightCounts.medium },
    { key: 'low', label: 'Low', count: salesInsightCounts.low }
  ];

  const openCustomRangeModal = useCallback(() => {
    setCustomDateDraft(customDateRange);
    setIsCustomRangeModalOpen(true);
  }, [customDateRange]);

  const applyCustomRange = () => {
    if (!customDateDraft.start || !customDateDraft.end) return;
    const start = new Date(`${customDateDraft.start}T00:00:00`);
    const end = new Date(`${customDateDraft.end}T23:59:59.999`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return;
    setCustomDateRange(customDateDraft);
    setDateFilter('Custom Range');
    setPerformanceLimit(10);
    setProductRankingLimit(10);
    setIsCustomRangeModalOpen(false);
  };

  const hasSaleCashImpact = (sale) => {
    return String(sale?.status || '').trim().toLowerCase() === 'completed';
  };

  const { start: cashStart, end: cashEnd } = resolveRange(dateFilter);
  const cashParams = dateFilter === 'All Time' ? { preset: 'all' } : { startDate: toBusinessDateValue(cashStart), endDate: toBusinessDateValue(cashEnd) };
  const cashRead = useCachedQuery('cash-summary', cashParams, () => cashAPI.getSummary(cashParams));
  const cashSummary = cashRead.data;
  const cashSummaryError = cashRead.error || (cashRead.loading ? 'Preparing cash totals for this period.' : '');
  const reloadReport = () => Promise.all([...sources.filter(([, read]) => read.error || !read.hasData).map(([, read]) => read.reload()), ...(cashRead.error || !cashRead.hasData ? [cashRead.reload()] : [])]);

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

  const handleGenerateInsights = () => runForecast(async () => {

    setForecastError('');

    try {
      const { start, end } = resolveRange(dateFilter);
      const historyDays = 14;
      const historyStart = new Date(end);
      historyStart.setDate(end.getDate() - historyDays + 1);
      historyStart.setHours(0, 0, 0, 0);
      const getSaleDate = (sale) => {
        const date = sale?.createdAt ? new Date(sale.createdAt) : null;
        return date && !Number.isNaN(date.getTime()) ? date : null;
      };
      const getItemQuantity = (item) => Number(item?.quantity ?? item?.qty ?? item?.count ?? 0) || 0;
      const getItemTotal = (item) => {
        const total = Number(item?.total ?? item?.lineTotal ?? item?.subtotal ?? item?.amount);
        if (Number.isFinite(total) && total > 0) return total;
        const price = Number(item?.price ?? item?.unitPrice ?? item?.sellingPrice ?? 0) || 0;
        return price * getItemQuantity(item);
      };
      const getItemIdentity = (item) => {
        const productName = item?.name || item?.productName || item?.product?.name || 'Unnamed';
        const sku = item?.sku || item?.product?.sku || item?.productId || productName;
        return {
          key: String(sku || productName).trim() || productName,
          productId: item?.productId || item?.product?._id || item?.product?.productId || sku || productName,
          productName,
          sku: sku || '-',
          category: item?.category || item?.product?.category || 'Uncategorized',
          currentQty: Number(item?.currentQty ?? item?.currentStock ?? item?.product?.stock ?? 0) || 0,
          reorderLevel: Number(item?.reorderLevel ?? item?.product?.reorderLevel ?? 0) || 0,
          unit: item?.unit || item?.product?.unit || 'unit'
        };
      };
      const buildProductInsightRows = (sourceSales, historySales, historyWindowStart) => {
        const productMap = new Map();

        sourceSales.forEach((sale) => {
          const saleSubtotal = Number(sale.subtotal) || (sale.items || []).reduce((sum, item) => sum + getItemTotal(item), 0);
          const saleNetAmount = Number(sale.taxableAmount ?? Math.max(0, saleSubtotal - Number(sale.discountAmount || 0)));
          const revenueFactor = saleSubtotal > 0 ? saleNetAmount / saleSubtotal : 1;
          (sale.items || []).forEach((item) => {
            const identity = getItemIdentity(item);
            const key = identity.key;
            if (!productMap.has(key)) {
              productMap.set(key, {
                productId: identity.productId,
                productName: identity.productName,
                sku: identity.sku,
                category: identity.category,
                currentQty: identity.currentQty,
                currentStock: identity.currentQty,
                reorderLevel: identity.reorderLevel,
                unit: identity.unit,
                unitsSold: 0,
                revenue: 0,
                recentDailySales: Array(historyDays).fill(0)
              });
            }
            const entry = productMap.get(key);
            entry.unitsSold += getItemQuantity(item);
            entry.revenue += getItemTotal(item) * revenueFactor;
          });
        });

        historySales.forEach((sale) => {
          const saleDate = getSaleDate(sale);
          if (!saleDate) return;
          const dayIndex = Math.floor((saleDate - historyWindowStart) / 86400000);
          (sale.items || []).forEach((item) => {
            const key = getItemIdentity(item).key;
            if (productMap.has(key) && dayIndex >= 0 && dayIndex < historyDays) {
              productMap.get(key).recentDailySales[dayIndex] += getItemQuantity(item);
            }
          });
        });

        return Array.from(productMap.values())
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 20);
      };

      const inRange = sales.filter((sale) => {
        const createdAt = getSaleDate(sale);
        return createdAt && createdAt >= start && createdAt <= end && isCompletedSale(sale);
      });

      const historyRange = sales.filter((sale) => {
        const createdAt = getSaleDate(sale);
        return createdAt && createdAt >= historyStart && createdAt <= end && isCompletedSale(sale);
      });

      let insightRows = buildProductInsightRows(inRange, historyRange, historyStart);

      if (!insightRows.length) {
        const completedSales = sales
          .filter((sale) => {
            const createdAt = getSaleDate(sale);
            return createdAt && isCompletedSale(sale);
          })
          .sort((a, b) => getSaleDate(b) - getSaleDate(a));

        if (!completedSales.length) {
          setForecastError('No completed sales are available yet, so insights cannot be generated.');
          setForecastData(null);
          return;
        }

        const latestSaleDate = new Date(completedSales[0].createdAt);
        latestSaleDate.setHours(23, 59, 59, 999);
        const fallbackHistoryStart = new Date(latestSaleDate);
        fallbackHistoryStart.setDate(latestSaleDate.getDate() - historyDays + 1);
        fallbackHistoryStart.setHours(0, 0, 0, 0);
        const fallbackHistory = completedSales.filter((sale) => {
          const createdAt = getSaleDate(sale);
          return createdAt >= fallbackHistoryStart && createdAt <= latestSaleDate;
        });
        insightRows = buildProductInsightRows(completedSales, fallbackHistory, fallbackHistoryStart);
      }

      if (!insightRows.length) {
        setForecastError('No product line items were found in completed sales.');
        setForecastData(null);
        return;
      }

      const rawData = await insightsAPI.generate({
        horizon: forecastHorizon,
        type: 'sales',
        reportData: insightRows
      });

      const processedForecast = normalizeForecast(rawData);
      if (!processedForecast?.items?.length) {
        setForecastError('No insight items were returned. Please check if completed sales have product line items.');
        setForecastData(null);
        return;
      }
      setForecastData(processedForecast);
      setInsightVisibleCount(10);
      setSalesInsightFilter('all');
    } catch (error) {
      console.error('AI Insight Error:', error);
      const message = error?.response?.data?.error || error?.response?.data?.message || error?.message;
      setForecastError(message || 'Failed to generate insights. Please check your connection and try again.');
      setForecastData(null);
    }
  });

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
          Demand confidence: <strong>{point?.value ?? point?.probability ?? 0}%</strong>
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
          Units sold: <strong>{point?.value ?? point?.units ?? 0}</strong>
        </div>
      </div>
    );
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
    const durationDays = Math.max(1, Math.floor((end - start) / 86400000) + 1);
    prevStart.setDate(prevEnd.getDate() - (durationDays - 1));
    prevStart.setHours(0, 0, 0, 0);

    const prevRange = sales.filter((sale) => {
      const createdAt = sale.createdAt ? new Date(sale.createdAt) : null;
      return createdAt && !Number.isNaN(createdAt.getTime()) && createdAt >= prevStart && createdAt <= prevEnd;
    });

    const completed = inRange.filter((sale) => isCompletedSale(sale));
    const prevCompleted = prevRange.filter((sale) => isCompletedSale(sale));
    const performance = summarizePerformance(completed);
    const previousPerformance = summarizePerformance(prevCompleted);

    const getNetSaleAmount = (sale) => {
      const subtotal = Number(sale.subtotal ?? sale.total ?? 0);
      return Number(sale.taxableAmount ?? Math.max(0, subtotal - Number(sale.discountAmount || 0))) || 0;
    };
    const totalSales = completed.reduce((sum, sale) => sum + getNetSaleAmount(sale), 0);
    const prevTotalSales = prevCompleted.reduce((sum, sale) => sum + getNetSaleAmount(sale), 0);
    const totalTransactions = inRange.length;
    const completedTransactions = completed.length;
    const avgTransactionValue = completedTransactions ? totalSales / completedTransactions : 0;
    const netSales = totalSales;
    const grossSales = completed.reduce((sum, sale) => sum + Number(sale.subtotal ?? sale.total ?? 0), 0);
    const totalDiscounts = completed.reduce((sum, sale) => sum + Number(sale.discountAmount || 0), 0);
    const totalVat = completed.reduce((sum, sale) => sum + Number(sale.taxAmount || 0), 0);
    const finalTransactionTotals = completed.reduce((sum, sale) => sum + Number(sale.total || 0), 0);
    const completionRate = totalTransactions ? Math.round((completedTransactions / totalTransactions) * 100) : 0;
    const buildDailySeries = () => {
      const grouped = new Map();
      completed.forEach((sale) => {
        const date = new Date(sale.createdAt);
        const key = toDateInputValue(date);
        const entry = grouped.get(key) || { name: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), revenue: 0, transactions: 0 };
        entry.revenue += getNetSaleAmount(sale);
        entry.transactions += 1;
        grouped.set(key, entry);
      });
      const series = [];
      const cursor = new Date(start);
      while (cursor <= end) {
        const key = toDateInputValue(cursor);
        const entry = grouped.get(key) || { name: cursor.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), revenue: 0, transactions: 0 };
        series.push({ ...entry, dateKey: key });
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
        entry.revenue += getNetSaleAmount(sale);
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
        entry.revenue += getNetSaleAmount(sale);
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
      const saleSubtotal = Number(sale.subtotal) || (sale.items || []).reduce((sum, item) => (
        sum + (Number(item.total) || (Number(item.price) || 0) * (Number(item.quantity) || 0))
      ), 0);
      const revenueFactor = saleSubtotal > 0 ? getNetSaleAmount(sale) / saleSubtotal : 1;
      (sale.items || []).forEach((item) => {
        const category = resolveItemCategory(item);
        const amount = (Number(item.total) || (Number(item.price) || 0) * (Number(item.quantity) || 0)) * revenueFactor;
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
      const saleSubtotal = Number(sale.subtotal) || (sale.items || []).reduce((sum, item) => (
        sum + (Number(item.total) || (Number(item.price) || 0) * (Number(item.quantity) || 0))
      ), 0);
      const revenueFactor = saleSubtotal > 0 ? getNetSaleAmount(sale) / saleSubtotal : 1;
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
        entry.revenue += (Number(item.total) || ((Number(item.price) || 0) * (Number(item.quantity) || 0))) * revenueFactor;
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

    const replacements = selectReplacementSources(replacementRequests, sales.filter(isReplacementSale), start, end);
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
        if (sale.reportModern) {
          const rawId = String(sale._id || '');
          const dateObj = sale.createdAt ? new Date(sale.createdAt) : null;
          const requestedItems = Array.isArray(sale.items) ? sale.items : [];
          return {
            id: rawId,
            code: sale.code || `REP-${rawId.slice(-4).toUpperCase() || '0000'}`,
            transactionCode: sale.originalSale?.transactionNumber || `TXN-${String(sale.sale || '').slice(-4).toUpperCase()}`,
            originalId: String(sale.originalSale?._id || sale.sale || ''),
            caseType: replacementCaseType(sale),
            priceDifference: sale.priceDifference ?? (sale.settlementRecord ? Number(sale.settlementRecord.amount) * (sale.settlementRecord.direction === 'refund' ? -1 : 1) : null),
            sourceId: rawId,
            dateObj,
            dateLabel: dateObj && !Number.isNaN(dateObj.getTime()) ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-',
            status: normalizeReplacementStatus(sale.status),
            reason: requestedItems.map((item) => item.reason).filter(Boolean).join(', ') || 'Replacement processed',
            notes: sale.customerNotes || '',
            requestedItems,
            issuedItems: requestedItems.map((item) => ({
              name: item.resolution === 'exchange' ? item.exchangeName : item.name,
              sku: item.resolution === 'exchange' ? item.exchangeSku : item.sku,
              price: item.resolution === 'exchange' ? item.exchangePrice : item.price,
              quantity: item.resolution === 'exchange' ? item.exchangeQuantity : item.quantity
            })),
            productLabel: requestedItems[0]?.name || 'Replacement item',
            productSku: requestedItems[0]?.sku || '-',
            extraItemCount: Math.max(0, requestedItems.length - 1),
            assessmentStatus: sale.status === 'Pending' ? 'Pending' : 'Completed',
            assessmentCondition: '',
            assessmentFindings: sale.approvalRemarks || '',
            disposition: requestedItems.map((item) => item.returnHandling).filter(Boolean).join(', ') || 'Not yet required',
            eligibilityStatus: sale.policy?.status || '',
            ruleApplied: sale.policy?.applicableReplacementRule || '',
            withinPeriod: sale.policy?.withinReplacementPeriod,
            proofStatus: sale.purchaseVerified ? 'Verified' : '',
            proofVerifiedBy: '',
            processedBy: sale.activity?.at(-1)?.actor || '',
            auditTrail: (sale.activity || []).map((entry) => ({ ...entry, createdAt: entry.at }))
          };
        }
        const rawId = sale._id?.toString?.() || String(sale._id || '');
        const dateValue = sale.replacementStartDate || sale.returnedAt || sale.createdAt;
        const dateObj = dateValue ? new Date(dateValue) : null;
        const requestedItems = Array.isArray(sale.replacementItems) ? sale.replacementItems : [];
        const issuedItems = Array.isArray(sale.issuedReplacementItems) ? sale.issuedReplacementItems : [];
        return {
          id: rawId,
          code: `RPL-${rawId.slice(-4).toUpperCase() || '0000'}`,
          originalId: rawId,
          caseType: replacementCaseType(sale),
          priceDifference: sale.priceDifference ?? null,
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
      .filter((record) => (caseType === 'All' || record.caseType === caseType) && (caseStatus === 'All' || record.status === caseStatus))
      .sort((a, b) => new Date(b.dateObj || 0) - new Date(a.dateObj || 0));
    const affectedTransactions = new Set(replacementRecords.map((record) => record.originalId).filter(Boolean)).size;
    const typeBreakdown = (status) => ['Replacement', 'Exchange'].map((type) => `${replacementRecords.filter((record) => record.status === status && record.caseType === type).length} ${type}`).join(' / ');
    const replacementActivityMap = new Map();
    replacementRecords.forEach((record) => {
      if (!record.dateObj || Number.isNaN(record.dateObj.getTime())) return;
      const key = toDateInputValue(record.dateObj);
      const current = replacementActivityMap.get(key) || {
        key,
        label: record.dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        cases: 0, Replacement: 0, Exchange: 0
      };
      current.cases += 1;
      current[record.caseType] += 1;
      replacementActivityMap.set(key, current);
    });
    const replacementActivity = Array.from(replacementActivityMap.values()).sort((a, b) => a.key.localeCompare(b.key));
    const replacementStatusCounts = replacementRecords.reduce((counts, record) => {
      const key = record.status.toLowerCase();
      if (key in counts) counts[key] += 1;
      return counts;
    }, { pending: 0, approved: 0, completed: 0 });

    const openingBalance = Number(cashBalance?.openingBalance) || 0;
    const currentBalance = cashSummary?.currentPosition
      ? Number(cashSummary.currentPosition.currentCashBalance || 0)
      : openingBalance;
    const cashSales = inRange.filter((sale) => hasSaleCashImpact(sale));
    const periodSalesAdded = Number(cashSummary?.periodSummary?.cashSales ?? cashSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0));
    const periodAdjustments = (cashAdjustments || []).filter((adjustment) => {
      const createdAt = adjustment.createdAt ? new Date(adjustment.createdAt) : null;
      return createdAt && !Number.isNaN(createdAt.getTime()) && createdAt >= start && createdAt <= end;
    });
    const periodCashAdded = Number(cashSummary?.periodSummary?.adjustmentsIn ?? periodAdjustments.filter((adjustment) => adjustment.type !== 'remove').reduce((sum, adjustment) => sum + (Number(adjustment.amount) || 0), 0));
    const periodCashRemoved = Number(cashSummary?.periodSummary?.adjustmentsOut ?? periodAdjustments.filter((adjustment) => adjustment.type === 'remove').reduce((sum, adjustment) => sum + (Number(adjustment.amount) || 0), 0));
    const periodNetMovement = Number(cashSummary?.periodSummary?.netCashMovement ?? (periodSalesAdded + periodCashAdded - periodCashRemoved));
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
        typeLabel: adjustment.type === 'remove' ? 'Cash Out' : 'Cash In',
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
          customer: sale.customerName?.trim() || 'N/A',
          items: Array.isArray(sale.items) ? sale.items.length : 0,
          subtotal: Number(sale.subtotal || sale.total) || 0,
          taxableAmount: Number(sale.taxableAmount ?? Math.max(0, Number(sale.subtotal || sale.total || 0) - Number(sale.discountAmount || 0))) || 0,
          discountType: sale.discountType || 'percent',
          discountValue: Number(sale.discountValue) || 0,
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
          notes: sale.notes || '',
          status: sale.status || 'Completed'
        };
      });

    const summaryCards = [
      {
        key: 'gross-sales',
        label: 'Gross Sales',
        value: formatCurrency(grossSales),
        helper: 'Before discounts and VAT',
        icon: ShoppingCart
      },
      {
        key: 'discounts',
        label: 'Discounts',
        value: formatCurrency(totalDiscounts),
        helper: 'Deducted from gross sales',
        icon: TrendingDown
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
        key: 'vat',
        label: 'VAT',
        value: formatCurrency(totalVat),
        helper: 'Calculated after discounts',
        icon: BarChart3
      },
      {
        key: 'final-totals',
        label: 'Final Transaction Totals',
        value: formatCurrency(finalTransactionTotals),
        helper: 'Net sales, VAT, and delivery fees',
        icon: Wallet
      },
      {
        key: 'transactions',
        label: 'Total Transactions',
        value: formatCount(totalTransactions),
        helper: `${completionRate}% completed · avg ${formatCurrency(avgTransactionValue)}`,
        icon: ClipboardList
      }
    ];

    return {
      rangeLabel: `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      performance, previousPerformance, performanceHasHistory: prevCompleted.length > 0 && dateFilter !== 'All Time',
      performanceTransactions: recentTransactions.filter((transaction) => completed.some((sale) => String(sale._id) === transaction.id)),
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
      replacementsByReason: summarizeReplacementReasons(replacementRecords),
      replacementRecords,
      replacementActivity,
      replacementStatusCounts,
      replacementTypeBreakdown: { Pending: typeBreakdown('Pending'), Approved: typeBreakdown('Approved'), Completed: typeBreakdown('Completed') },
      replacementMetrics: {
        count: replacementRecords.length,
        affectedTransactions,
        rate: completedTransactions ? (replacementRecords.length / completedTransactions) * 100 : 0,
        completedTransactions,
        salesChange: prevTotalSales ? ((totalSales - prevTotalSales) / prevTotalSales) * 100 : 0
      },
      reconciliationData: {
        openingBalance,
        currentBalance,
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
  }, [cashAdjustments, cashBalance, cashSummary, dateFilter, products, replacementRequests, resolveRange, sales, caseType, caseStatus]);


  const summaryTrendSeries = reportData.summaryTrendData[summaryTrendView] || [];
  const visibleRecentTransactions = showAllRecentTransactions
    ? reportData.recentTransactions
    : reportData.recentTransactions.slice(0, 5);
  const filteredPerformanceTransactions = reportData.performanceTransactions.filter((row) => `${row.code} ${row.id}`.toLowerCase().includes(performanceSearch.trim().toLowerCase()));
  if (performanceSort === 'oldest') filteredPerformanceTransactions.reverse();
  const visiblePerformanceTransactions = filteredPerformanceTransactions.slice(0, performanceLimit);
  const performanceDays = reportData.dailySalesData;
  const highestSalesDay = performanceDays.reduce((best, row) => !best || row.revenue > best.revenue ? row : best, null);
  const lowestSalesDay = performanceDays.reduce((best, row) => !best || row.revenue < best.revenue ? row : best, null);
  const highestTransactionDay = performanceDays.reduce((best, row) => !best || row.transactions > best.transactions ? row : best, null);
  const topRevenueProducts = topProductLimit === 'all'
    ? reportData.productRanking
    : reportData.productRanking.slice(0, Number(topProductLimit));
  const topRevenueCategories = topCategoryLimit === 'all'
    ? reportData.categoryData
    : reportData.categoryData.slice(0, Number(topCategoryLimit));
  const sortedProductRanking = [...reportData.productRanking]
    .sort((a, b) => (
      productRankingSort === 'units'
        ? b.unitsSold - a.unitsSold || b.revenue - a.revenue
        : b.revenue - a.revenue || b.unitsSold - a.unitsSold
    ));
  const visibleProductRanking = sortedProductRanking.slice(0, productRankingLimit);
  const visibleReplacementRecords = showAllReplacementRecords
    ? reportData.replacementRecords
    : reportData.replacementRecords.slice(0, 10);
  const visibleCashAdjustments = showAllCashAdjustments
    ? reportData.reconciliationData.cashAdjustmentRecords
    : reportData.reconciliationData.cashAdjustmentRecords.slice(0, 5);

  const handleExportReport = useCallback(() => {
    if (!loadedSourceKeys.includes('Sales') || failedSources.includes('Sales')) return;
    const rows = reportData.recentTransactions.map((transaction) => ([
      transaction.code,
      transaction.dateLabel,
      transaction.timeLabel,
      transaction.customer,
      transaction.items,
      transaction.subtotal,
      transaction.discountType,
      transaction.discountValue,
      transaction.discountAmount,
      transaction.taxableAmount,
      transaction.taxAmount,
      transaction.total,
      transaction.status
    ]));
    const csv = [['Transaction', 'Date', 'Time', 'Customer', 'Items', 'Gross Subtotal', 'Discount Type', 'Discount Value', 'Discount Amount', 'Net Sales', 'VAT', 'Final Total', 'Status'], ...rows]
      .map((row) => csvRows([row]))
      .join('\n');
    downloadTextFile(`sales-report-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8;');
  }, [reportData, loadedSourceKeys, failedSources]);

  const renderSalesInsights = () => (
    <div className="smart-insights-section sales-insights-overview">
      <div className="insights-header">
        <div className="insights-title-row">
          <div className="insights-title"><Lightbulb size={20} /> Sales Insights</div>
        </div>
        <p className="insights-subtitle">Sales analysis and recommendations for the selected horizon.</p>
        <div className="insights-controls">
          <div className={`insights-dropdown ${isForecastMenuOpen ? 'open' : ''} ${forecastHorizon !== '7' || isForecastMenuOpen ? 'active' : ''}`}>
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
                    className={`insights-dropdown-item ${option.value === forecastHorizon && forecastHorizon !== '7' ? 'active' : ''}`}
                    onClick={() => {
                      setForecastHorizon(option.value);
                      setIsForecastMenuOpen(false);
                    }}
                  >
                    {option.value === forecastHorizon && (
                      <Check size={16} className="insights-dropdown-check" />
                    )}
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="insights-generate-btn active" disabled={forecastLoading || insightCooldown > 0} onClick={handleGenerateInsights}>
            <Sparkles size={16} />
            {forecastLoading ? 'Generating...' : insightCooldown > 0 ? `Try again in ${insightCooldown}s` : 'Generate Insights'}
          </button>
        </div>
      </div>

      {forecastError && <div className="insights-error">{forecastError}</div>}
      {forecastLoading ? (
        <InsightLoader subject="sales" />
      ) : forecastData?.items?.length ? (
        <div className="sales-insight-dashboard">
          <div className="sales-insight-kpis">
            <div className="sales-insight-kpi">
              <span>Products Analyzed</span>
              <strong>{salesInsightCounts.all.toLocaleString()}</strong>
            </div>
            <div className="sales-insight-kpi danger">
              <span>High Demand</span>
              <strong>{salesInsightCounts.high.toLocaleString()}</strong>
            </div>
            <div className="sales-insight-kpi">
              <span>Top Product</span>
              <strong>{topSalesInsight?.productName || 'N/A'}</strong>
            </div>
            <div className="sales-insight-kpi">
              <span>Expected Units</span>
              <strong>{totalExpectedUnits.toLocaleString()}</strong>
            </div>
          </div>

          <div className="sales-insight-visual-row">
            <section className="sales-insight-panel">
              <div className="sales-insight-panel-head">
                <div>
                  <span>Demand Distribution</span>
                  <strong>{selectedForecastLabel}</strong>
                </div>
              </div>
              <div className="sales-demand-bars">
                {salesDemandBuckets.map((bucket) => (
                  <button
                    key={bucket.key}
                    type="button"
                    className={`sales-demand-bar ${bucket.tone} ${salesInsightFilter === bucket.key ? 'active' : ''}`}
                    onClick={() => setSalesInsightFilter(bucket.key)}
                  >
                    <div>
                      <span>{bucket.label}</span>
                      <strong>{bucket.count}</strong>
                    </div>
                    <div className="sales-demand-track">
                      <i style={{ width: bucket.count > 0 ? `${Math.max(8, (bucket.count / maxDemandBucketCount) * 100)}%` : 0 }} />
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="sales-insight-panel highlight">
              <div className="sales-insight-panel-head">
                <div>
                  <span>Action Focus</span>
                  <strong>{totalExpectedUnits.toLocaleString()} units</strong>
                </div>
              </div>
              <p>{forecastData.summary || 'Sales demand has been analyzed for the selected horizon.'}</p>
              <div className="sales-insight-action-mix">
                {salesDemandBuckets.map((bucket) => (
                  <span
                    key={bucket.key}
                    className={bucket.tone}
                    style={{ flexGrow: Math.max(bucket.count, 0.35) }}
                    title={`${bucket.label}: ${bucket.count}`}
                  />
                ))}
              </div>
              <div className="sales-insight-action-legend">
                {salesDemandBuckets.map((bucket) => (
                  <span key={bucket.key}><i className={bucket.tone} />{bucket.label}</span>
                ))}
              </div>
            </section>
          </div>

          <div className="sales-insight-table-panel">
            <div className="sales-insight-table-head">
              <div>
                <h4>Prioritized Sales Insights</h4>
                <p>Showing {Math.min(insightVisibleCount, filteredSalesInsightRows.length)} of {filteredSalesInsightRows.length} insights</p>
              </div>
              <div className="sales-insight-filter-pills">
                {salesInsightFilterOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={salesInsightFilter === option.key ? 'active' : ''}
                    onClick={() => setSalesInsightFilter(option.key)}
                  >
                    {option.label}
                    <span>{option.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="reports-table-wrapper">
              <table className="reports-table sales-insight-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Status</th>
                    <th>Expected</th>
                    <th>Range</th>
                    <th>Confidence</th>
                    <th>Recommended Action</th>
                    <th className="text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSalesInsightRows.length ? (
                    filteredSalesInsightRows.slice(0, insightVisibleCount).map((item) => (
                      <tr key={item.productId || item.sku || item.productName}>
                        <td>
                          <div className="product-cell">
                            <span className="product-name">{item.productName}</span>
                            <span className="sku-text">{item.sku || 'N/A'}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`insight-demand-pill ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                            {item.demandLevel || 'Moderate'} Demand
                          </span>
                        </td>
                        <td>{Number(item.expectedTotal || 0).toLocaleString()} units</td>
                        <td>{Number(item.rangeLow || 0).toLocaleString()}-{Number(item.rangeHigh || 0).toLocaleString()}</td>
                        <td>
                          <div className="sales-insight-confidence">
                            <strong>{item.probability || 0}%</strong>
                            <span>{item.urgencyLabel || item.priority.label}</span>
                          </div>
                        </td>
                        <td>
                          <span className="sales-insight-row-action">{item.recommendation || 'Monitor demand trend.'}</span>
                        </td>
                        <td className="text-center">
                          <div className="sales-insight-row-actions">
                            <button data-view-icon-only="true"
                              type="button"
                              className="action-icon-btn view-btn"
                              onClick={() => setSelectedInsight(item)}
                              aria-label={`View ${item.productName}`}
                              title={`View ${item.productName}`}
                            >
                              <ViewIcon />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <TableStateRow colSpan={7} state="empty" icon={Lightbulb} title="No insights match this demand filter" message="View all demand levels to return to the complete insight list." actionLabel="View all demand" onAction={() => setSalesInsightFilter('all')} actionIcon={X} />
                  )}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer insight-display-footer">
              <span aria-live="polite">Showing {Math.min(insightVisibleCount, filteredSalesInsightRows.length)} of {filteredSalesInsightRows.length} insights</span>
              {insightVisibleCount < filteredSalesInsightRows.length && <button type="button" onClick={() => setInsightVisibleCount((count) => count + 10)}>See More</button>}
            </div>
          </div>
        </div>
      ) : (
        <SystemState
          state="empty"
          icon={Lightbulb}
          title="No sales insights generated yet"
          message="Select a forecast horizon, then use Generate Insights beside Horizon to see demand expectations and recommended actions."
          supportingTitle="Insights use completed transaction history"
          supportingMessage="Products without enough history are identified clearly instead of showing placeholder forecasts."
          supportingIcon={Activity}
        />
      )}
    </div>
  );

  useEffect(() => {
    if (!setHeaderActions) return undefined;
    setHeaderActions(
      <div className="sales-header-actions">
        <ReportPeriodSelect label="Sales report period" value={dateFilter} options={DATE_FILTER_OPTIONS}
          onChange={option => {
            if (option === 'Custom Range') { openCustomRangeModal(); return; }
            setDateFilter(option);
            setPerformanceLimit(10);
            setProductRankingLimit(10);
          }} />
        <button
          className="export-report-btn sales-header-action owner-export-icon-btn"
          type="button"
          onClick={handleExportReport}
          disabled={!loadedSourceKeys.includes('Sales') || failedSources.includes('Sales')}
          aria-label="Export sales report"
          title="Export sales report"
        >
          <Upload size={18} />
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [dateFilter, handleExportReport, openCustomRangeModal, setHeaderActions, loadedSourceKeys, failedSources]);

  if (isLoading) {
    return <div className="sales-report-container"><LoadingSkeleton rows={8} label="Loading sales report" /></div>;
  }

  const unavailable = (keys) => keys.some((key) => !loadedSourceKeys.includes(key));
  const tabUnavailable = {
    summary: unavailable(['Sales', 'Products']),
    'performance-trend': unavailable(['Sales']),
    'product-category': unavailable(['Sales', 'Products']),
    replacements: unavailable(['Replacements', 'Sales']),
    'cash-reconciliation': unavailable(['Sales', 'Cash balance', 'Cash adjustments']) || !cashRead.hasData
  };
  const visibleTab = tabUnavailable[activeTab] ? '' : activeTab;

  return (
    <div className="sales-report-container">
      {loadError && <SystemState state="error" compact title="Report is incomplete" message={loadError} actionLabel="Retry unavailable sources" onAction={() => reloadReport()} />}
      {!unavailable(['Sales', 'Products']) && renderSalesInsights()}
      <div className="report-tabs">
        <button type="button" className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`} onClick={() => setActiveTab('summary')}><Clock size={16} />Summary</button>
        <button type="button" className={`tab-btn ${activeTab === 'performance-trend' ? 'active' : ''}`} onClick={() => setActiveTab('performance-trend')}><TrendingUp size={16} />Performance &amp; Trend</button>
        <button type="button" className={`tab-btn ${activeTab === 'product-category' ? 'active' : ''}`} onClick={() => setActiveTab('product-category')}><BarChart3 size={16} />Product &amp; Category</button>
        <button type="button" className={`tab-btn ${activeTab === 'replacements' ? 'active' : ''}`} onClick={() => setActiveTab('replacements')}><RotateCcw size={16} />Replacements</button>
        <button type="button" className={`tab-btn ${activeTab === 'cash-reconciliation' ? 'active' : ''}`} onClick={() => setActiveTab('cash-reconciliation')}><Wallet size={16} />Cash &amp; Reconciliation</button>
      </div>

      {activeTab === 'cash-reconciliation' && cashRead.error && cashRead.hasData && <SystemState state="error" compact title="Cash totals may be out of date" message={cashRead.error} actionLabel="Retry" onAction={cashRead.reload} />}
      {tabUnavailable[activeTab] && (activeTab === 'cash-reconciliation' && cashRead.loading
        ? <LoadingSkeleton compact label="Loading cash totals" />
        : <SystemState state="error" title="This section is unavailable" message={activeTab === 'cash-reconciliation' && cashSummaryError ? cashSummaryError : `Missing sources: ${failedSources.join(', ')}. Other report sections remain available.`} actionLabel="Retry" onAction={() => reloadReport()} />)}
      {visibleTab === 'summary' && (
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
                <h3>Net Sales Trend</h3>
                <p>Sales after discounts and before VAT across the selected period.</p>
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
              <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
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
              <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                <BarChart data={reportData.categoryData} margin={{ top: 12, right: 18, bottom: 8, left: 8 }}>
                  <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} interval={0} />
                  <YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Net Sales']} />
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
                    <th>GROSS</th>
                    <th>DISCOUNT</th>
                    <th>NET SALES</th>
                    <th>VAT</th>
                    <th>FINAL TOTAL</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecentTransactions.length === 0 ? (
                    <TableStateRow colSpan={9} state="empty" icon={ShoppingCart} title="No recent transactions in this range" message="Choose another report period or complete a sale to populate this table." />
                  ) : visibleRecentTransactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td><strong>{transaction.code}</strong></td>
                      <td>{transaction.dateLabel}, {transaction.timeLabel}</td>
                      <td>{transaction.items}</td>
                      <td>{formatCurrency(transaction.subtotal)}</td>
                      <td className="report-discount-value">{transaction.discountAmount > 0 ? `-${formatCurrency(transaction.discountAmount)}` : formatCurrency(0)}</td>
                      <td>{formatCurrency(transaction.taxableAmount)}</td>
                      <td>{formatCurrency(transaction.taxAmount)}</td>
                      <td>{formatCurrency(transaction.total)}</td>
                      <td>
                        <button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View details" aria-label={`View ${transaction.code}`} onClick={() => setSelectedTransaction(transaction)}>
                          <ViewIcon />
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

      {visibleTab === 'performance-trend' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard sales-performance-dashboard">
          <div className="summary-stats-grid performance-kpis">
            {[
              ['net', 'Net Sales', true, DollarSign],
              ['transactions', 'Total Transactions', false, ShoppingCart],
              ['average', 'Average Transaction Value', true, TrendingUp],
              ['items', 'Items Sold', false, Package],
              ['discounts', 'Total Discounts', true, Wallet]
            ].map(([key, label, money, Icon]) => (
              <div className="ir-kpi-card" key={key}>
                <div className="ir-kpi-head"><span>{label}</span><div className="ir-kpi-icon">{React.createElement(Icon, { size: 18 })}</div></div>
                <strong>{money ? formatCurrency(reportData.performance[key]) : formatCount(reportData.performance[key])}</strong>
                <p>{performanceComparison(reportData.performance[key], reportData.previousPerformance[key], reportData.performanceHasHistory)}</p>
              </div>
            ))}
          </div>
          <div className="performance-chart-grid">
            {[
              ['revenue', 'Net Sales Trend', 'Net sales (after discounts and before VAT)', true],
              ['transactions', 'Transaction Count Trend', 'Number of transactions per', false],
              ['average', 'Average Transaction Value Trend', 'Average net sales per transaction', true]
            ].map(([key, title, subtitle, money]) => {
              const interval = performanceIntervals[key] || defaultPerformanceInterval(reportData.dailySalesData.length);
              const series = (reportData.summaryTrendData[interval] || []).map(row => ({ ...row, average: row.transactions ? row.revenue / row.transactions : 0 }));
              const Chart = money ? AreaChart : BarChart;
              return <section className={`tab-content performance-trend-panel performance-trend-${key}`} key={key}>
                <div className="sr-panel-header">
                  <div><h3 className="chart-title">{title}</h3><p className="insights-subtitle">{key === 'transactions' ? `${subtitle} ${interval}` : subtitle}</p></div>
                  <StyledSelect className="performance-chart-interval" aria-label={`${title} interval`} value={interval} onChange={event => setPerformanceIntervals(current => ({ ...current, [key]: event.target.value }))}>
                    <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
                  </StyledSelect>
                </div>
                {reportData.performance.transactions === 0 ? <SystemState compact title={dateFilter === 'All Time' ? 'No completed sales yet' : 'No completed sales in this period'} message="Choose another period or complete a sale in POS to see the trend." /> :
                  <div className="performance-chart-frame" role="region" aria-label={`${title}, ${interval === 'day' ? 'daily' : interval === 'week' ? 'weekly' : 'monthly'} totals`}><div className="performance-trend-plot"><ResponsiveContainer debounce={50} width="100%" height="100%">
                    <Chart data={series} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                      <defs><linearGradient id={`performance-fill-${key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#639cf0" stopOpacity={0.32} /><stop offset="100%" stopColor="#639cf0" stopOpacity={0.06} /></linearGradient></defs>
                      <CartesianGrid stroke="#e7edf4" strokeDasharray={key === 'revenue' ? '4 4' : undefined} vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#75869b' }} tickLine={false} axisLine={{ stroke: '#d3deea' }} minTickGap={24} />
                      <YAxis allowDecimals={false} width={62} tick={{ fontSize: 10, fill: '#75869b' }} tickLine={false} axisLine={{ stroke: '#d3deea' }} tickFormatter={value => money ? `₱${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}` : formatCount(value)} />
                      <RechartsTooltip formatter={value => [money ? formatCurrency(value) : formatCount(value), title]} />
                      {money ? <Area type="monotone" dataKey={key} stroke="#4385ed" strokeWidth={2} fill={`url(#performance-fill-${key})`} dot={{ r: 3, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 4 }} /> : <Bar dataKey={key} fill="#b7d2fa" radius={[5, 5, 0, 0]} maxBarSize={38} />}
                    </Chart>
                  </ResponsiveContainer></div></div>}
              </section>;
            })}
            <section className="tab-content performance-summary-panel">
              <div className="sr-panel-header"><h3 className="chart-title"><span className="performance-heading-icon"><FileText size={18} /></span>Sales Performance Summary</h3></div>
              <div className="performance-summary-columns">
                {[
                  [['gross', 'Gross Sales'], ['discounts', 'Total Discounts'], ['net', 'Net Sales (before VAT)'], ['vat', 'VAT'], ['final', 'Final Sales Total']],
                  [['transactions', 'Total Transactions'], ['items', 'Items Sold'], ['average', 'Average Transaction Value']]
                ].map((fields, index) => <dl className="performance-summary-fields" key={index}>{fields.map(([key, label]) => <div key={key} className={`performance-summary-${key}`}><dt>{key === 'net' ? <><strong>Net Sales</strong> (before VAT)</> : label}</dt><dd>{['items', 'transactions'].includes(key) ? formatCount(reportData.performance[key]) : formatCurrency(reportData.performance[key])}</dd></div>)}</dl>)}
              </div>
            </section>
          </div>
          <section className="tab-content performance-peak-panel">
            <div className="sr-panel-header"><h3 className="chart-title"><span className="performance-heading-icon"><TrendingUp size={18} /></span>Peak Performance</h3></div>
            <div className="performance-peak-grid">
              {[
                ['Highest Sales Day', highestSalesDay, 'revenue', ArrowUp, 'positive'],
                ['Highest Transaction Day', highestTransactionDay, 'transactions', ShoppingCart, 'neutral'],
                ['Lowest Sales Day', lowestSalesDay, 'revenue', ArrowDown, 'negative']
              ].map(([label, row, key, Icon, tone]) => <div key={label}>
                <span className={`performance-peak-icon ${tone}`}>{React.createElement(Icon, { size: 21 })}</span>
                <div className="performance-peak-copy"><span>{label}</span><small>{reportData.performance.transactions && row?.dateKey ? new Date(`${row.dateKey}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No completed sales'}</small><strong>{key === 'transactions' ? `${formatCount(row?.[key] || 0)} transactions` : formatCurrency(row?.[key] || 0)}</strong></div>
              </div>)}
              <div><span className="performance-peak-icon neutral"><Clock size={21} /></span><div className="performance-peak-copy"><span>Average Daily Sales</span><small title="Includes days with no sales">Based on {formatCount(performanceDays.length)} days</small><strong>{formatCurrency(performanceDays.length ? reportData.performance.net / performanceDays.length : 0)}</strong></div></div>
            </div>
          </section>

          <div className="tab-content performance-transactions-panel sales-report-table-panel">
            <div className="sr-panel-header">
              <div>
                <h3 className="chart-title"><span className="performance-heading-icon"><FileText size={18} /></span>Transactions</h3>
                <p className="insights-subtitle">Detailed records behind the trend.</p>
              </div>
              <div className="performance-table-controls">
                <label className="performance-search"><Search size={16} /><input aria-label="Search transaction ID" placeholder="Search transaction ID..." value={performanceSearch} onChange={event => { setPerformanceSearch(event.target.value); setPerformanceLimit(10); }} />{performanceSearch && <button type="button" aria-label="Clear transaction search" onClick={() => { setPerformanceSearch(''); setPerformanceLimit(10); }}><X size={14} /></button>}</label>
                <label className="performance-sort"><Filter size={17} /><StyledSelect aria-label="Transaction order" title="Transaction order" value={performanceSort} onChange={event => { setPerformanceSort(event.target.value); setPerformanceLimit(10); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></StyledSelect></label>
              </div>
            </div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table recent-transactions-table sales-report-data-table">
                <thead>
                  <tr>
                    <th>TRANSACTION ID</th>
                    <th>DATE &amp; TIME</th>
                    <th>ITEMS</th>
                    <th>GROSS</th>
                    <th>DISCOUNT</th>
                    <th>NET SALES</th>
                    <th>VAT</th>
                    <th>FINAL TOTAL</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePerformanceTransactions.length === 0 ? (
                    <TableStateRow colSpan={9} state="empty" icon={Activity} title={performanceSearch.trim() ? 'No matching transactions' : dateFilter === 'All Time' ? 'No completed transactions yet' : 'No transactions in this range'} message={performanceSearch.trim() ? 'Clear or change the transaction ID search.' : 'Choose another report period or complete a sale in POS.'} />
                  ) : visiblePerformanceTransactions.map((transaction) => (
                    <tr key={`performance-${transaction.id}`}>
                      <td><strong>{transaction.code}</strong></td>
                      <td>{transaction.dateLabel}, {transaction.timeLabel}</td>
                      <td>{transaction.items}</td>
                      <td>{formatCurrency(transaction.subtotal)}</td>
                      <td className="report-discount-value">{transaction.discountAmount > 0 ? `-${formatCurrency(transaction.discountAmount)}` : formatCurrency(0)}</td>
                      <td>{formatCurrency(transaction.taxableAmount)}</td>
                      <td>{formatCurrency(transaction.taxAmount)}</td>
                      <td>{formatCurrency(transaction.total)}</td>
                      <td>
                        <button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View details" aria-label={`View ${transaction.code}`} onClick={() => setSelectedTransaction(transaction)}>
                          <ViewIcon />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visiblePerformanceTransactions.length} of {filteredPerformanceTransactions.length} transactions</span>
              {filteredPerformanceTransactions.length > performanceLimit && (
                <button type="button" onClick={() => setPerformanceLimit((count) => count + 10)}>
                  See More
                </button>
              )}
            </div>
          </div>

        </div>
      )}

      {visibleTab === 'product-category' && (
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
              <div className="ir-kpi-head"><span>Top Product by Net Revenue</span><div className="ir-kpi-icon"><DollarSign size={20} /></div></div>
              <strong>{formatCurrency(reportData.productPerformance.topRevenueProduct?.revenue || 0)}</strong>
              <p>{reportData.productPerformance.topRevenueProduct?.product || 'No sales yet'}</p>
            </div>
          </div>

          <div className="product-revenue-category-grid">
          <section className="ir-summary-panel product-revenue-chart-panel">
            <div className="sr-panel-header">
              <div><h3>Top Products by Net Revenue</h3><p>Discount-adjusted contribution for the selected period.</p></div>
              <div className="filter-dropdown-container sales-report-filter-dropdown" onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setProductFilterMenu(null);
              }} onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setProductFilterMenu(null);
                  event.currentTarget.querySelector('button')?.focus();
                }
              }}>
                <button
                  type="button"
                  className={`filter-dropdown-btn ${productFilterMenu === 'limit' || topProductLimit !== '5' ? 'active' : ''}`}
                  onClick={() => setProductFilterMenu((current) => (current === 'limit' ? null : 'limit'))}
                  aria-label="Top products horizon"
                  aria-expanded={productFilterMenu === 'limit'}
                >
                  <span>{topProductLimitLabel}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {productFilterMenu === 'limit' && (
                  <div className="filter-dropdown-menu">
                    {topProductLimitOptions.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={`filter-dropdown-item ${topProductLimit === option.value ? 'active' : ''}`}
                        onClick={() => {
                          setTopProductLimit(option.value);
                          setProductFilterMenu(null);
                        }}
                      >
                        {topProductLimit === option.value && <Check size={14} className="checkmark" />}
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {topRevenueProducts.length ? (
              <div className="product-category-list product-revenue-list">
                {topRevenueProducts.map((product, index) => (
                  <div className="product-category-row" key={product.sku || product.product}>
                    <div><strong><span className="product-revenue-rank">{index + 1}</span>{product.product}</strong><span>{formatCurrency(product.revenue)}</span></div>
                    <div className="product-category-track"><span style={{ width: `${Math.max(0, Math.min(100, topRevenueProducts[0]?.revenue > 0 ? product.revenue / topRevenueProducts[0].revenue * 100 : 0))}%` }} /></div>
                  </div>
                ))}
              </div>
            ) : <SystemState state="empty" compact icon={BarChart3} title="No product sales in this range" message="Choose another report period or complete a product sale." />}
          </section>

          <section className="ir-summary-panel product-category-contribution">
            <div className="sr-panel-header">
              <div><h3>Revenue by Category</h3><p>Category contribution to total product revenue.</p></div>
              <div className="filter-dropdown-container sales-report-filter-dropdown" onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setProductFilterMenu(null);
              }} onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setProductFilterMenu(null);
                  event.currentTarget.querySelector('button')?.focus();
                }
              }}>
                <button
                  type="button"
                  className={`filter-dropdown-btn ${productFilterMenu === 'category-limit' || topCategoryLimit !== '5' ? 'active' : ''}`}
                  onClick={() => setProductFilterMenu((current) => (current === 'category-limit' ? null : 'category-limit'))}
                  aria-label="Top categories limit"
                  aria-expanded={productFilterMenu === 'category-limit'}
                >
                  <span>{topCategoryLimitLabel}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {productFilterMenu === 'category-limit' && (
                  <div className="filter-dropdown-menu">
                    {topProductLimitOptions.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={`filter-dropdown-item ${topCategoryLimit === option.value ? 'active' : ''}`}
                        onClick={() => {
                          setTopCategoryLimit(option.value);
                          setProductFilterMenu(null);
                        }}
                      >
                        {topCategoryLimit === option.value && <Check size={14} className="checkmark" />}
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="product-category-list">
              {topRevenueCategories.length ? topRevenueCategories.map((category, index) => (
                <div className="product-category-row" key={category.name}>
                  <div><strong><span className="product-revenue-rank">{index + 1}</span>{category.name}</strong><span>{formatCurrency(category.amount)} · {category.percentage}%</span></div>
                  <div className="product-category-track"><span style={{ width: `${category.percentage}%` }} /></div>
                </div>
              )) : <SystemState state="empty" compact icon={Package} title="No category revenue in this range" message="Category contribution appears after categorized products are sold." />}
            </div>
          </section>

          </div>

          <section className="ir-summary-panel ir-attention-panel product-ranking-panel sales-report-table-panel">
            <div className="sr-panel-header">
              <div><h3>Product Ranking</h3><p>Sorted from synchronized transaction line items.</p></div>
              <div className="filter-dropdown-container sales-report-filter-dropdown" onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setProductFilterMenu(null);
              }} onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setProductFilterMenu(null);
                  event.currentTarget.querySelector('button')?.focus();
                }
              }}>
                <button
                  type="button"
                  className={`filter-dropdown-btn ${productFilterMenu === 'sort' || productRankingSort !== 'revenue' ? 'active' : ''}`}
                  onClick={() => setProductFilterMenu((current) => (current === 'sort' ? null : 'sort'))}
                  aria-label="Product ranking sort"
                  aria-expanded={productFilterMenu === 'sort'}
                >
                  <span>{productRankingSortLabel}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {productFilterMenu === 'sort' && (
                  <div className="filter-dropdown-menu">
                    {productRankingSortOptions.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={`filter-dropdown-item ${productRankingSort === option.value ? 'active' : ''}`}
                        onClick={() => {
                          setProductRankingSort(option.value);
                          setProductRankingLimit(10);
                          setProductFilterMenu(null);
                        }}
                      >
                        {productRankingSort === option.value && <Check size={14} className="checkmark" />}
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table id="product-ranking-table" className="reports-table product-ranking-table sales-report-data-table">
                <thead><tr><th>RANK</th><th>PRODUCT</th><th>CATEGORY</th><th>UNITS SOLD</th><th>REVENUE</th><th>% OF SALES</th></tr></thead>
                <tbody>
                  {visibleProductRanking.length ? visibleProductRanking.map((product, index) => (
                    <tr key={`ranking-${product.sku}-${product.product}`}>
                      <td>{index + 1}</td>
                      <td><div className="product-cell"><span className="product-name">{product.product}</span><span className="sku-text">{product.sku}</span></div></td>
                      <td>{product.category}</td>
                      <td>{formatCount(product.unitsSold)}</td>
                      <td>{formatCurrency(product.revenue)}</td>
                      <td>{product.salesShare.toFixed(1)}%</td>
                    </tr>
                  )) : <TableStateRow colSpan={6} state="empty" icon={ShoppingCart} title="No product sales in this range" message="Choose another report period to build the product ranking." />}
                </tbody>
              </table>
            </div>
            {sortedProductRanking.length > 0 && (
              <div className="ir-attention-footer recent-transactions-footer">
                <span aria-live="polite">Showing {visibleProductRanking.length} of {sortedProductRanking.length} products</span>
                {productRankingLimit < sortedProductRanking.length && (
                  <button type="button" aria-controls="product-ranking-table" onClick={() => setProductRankingLimit((count) => count + 10)}>See More</button>
                )}
                {productRankingLimit > 10 && (
                  <button type="button" aria-controls="product-ranking-table" onClick={() => setProductRankingLimit(10)}>Show Less</button>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {visibleTab === 'replacements' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="ir-kpi-grid replacement-kpi-grid">
            <div className="ir-kpi-card ir-kpi-feature">
              <div className="ir-kpi-head"><span>Pending Cases</span><div className="ir-kpi-icon"><RotateCcw size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.pending)}</strong>
              <p>{reportData.replacementTypeBreakdown.Pending}</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Approved</span><div className="ir-kpi-icon"><CheckCircle2 size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.approved)}</strong>
              <p>{reportData.replacementTypeBreakdown.Approved}</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Completed</span><div className="ir-kpi-icon"><CheckCircle2 size={20} /></div></div>
              <strong>{formatCount(reportData.replacementStatusCounts.completed)}</strong>
              <p>{reportData.replacementTypeBreakdown.Completed}</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Replacement & Exchange Case Rate</span><div className="ir-kpi-icon"><AlertTriangle size={20} /></div></div>
              <strong>{reportData.replacementMetrics.completedTransactions ? `${reportData.replacementMetrics.rate.toFixed(1)}%` : 'N/A'}</strong>
              <p>{formatCount(reportData.replacementMetrics.count)} cases / {formatCount(reportData.replacementMetrics.completedTransactions)} completed sales</p>
            </div>
            <div className="ir-kpi-card">
              <div className="ir-kpi-head"><span>Affected Transactions</span><div className="ir-kpi-icon"><ClipboardList size={20} /></div></div>
              <strong>{formatCount(reportData.replacementMetrics.affectedTransactions)}</strong>
              <p>Unique original sales with either case type</p>
            </div>
          </div>

          <div className="replacement-report-filters"><ReportCatalogFilter label="Type" value={caseType} defaultValue="All" onChange={(value) => { setCaseType(value); setShowAllReplacementRecords(false); }} options={['All', 'Replacement', 'Exchange'].map(value => ({ value, label: value }))} /><ReportCatalogFilter label="Status" value={caseStatus} defaultValue="All" onChange={(value) => { setCaseStatus(value); setShowAllReplacementRecords(false); }} options={['All', 'Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled'].map(value => ({ value, label: value }))} /><button type="button" onClick={() => { setCaseType('All'); setCaseStatus('All'); setShowAllReplacementRecords(false); }}>Reset filters</button><span>Mixed cases with any exchanged line are classified as Exchange. Case rate = filtered cases / completed sales in the period.</span></div>
          <section className="ir-summary-panel replacement-activity-panel">
            <div className="sr-panel-header"><div><h3>Replacement & Exchange Activity Over Time</h3><p>Cases raised per day in this period.</p></div></div>
            {reportData.replacementActivity.length ? (
              <div className="replacement-activity-chart">
                <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                  <BarChart data={reportData.replacementActivity} margin={{ top: 10, right: 18, bottom: 8, left: 8 }}>
                    <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} />
                    <RechartsTooltip cursor={false} formatter={(value, name) => [value, name]} />
                    <Legend /><Bar dataKey="Replacement" stackId="cases" fill="#3b82f6" maxBarSize={54} /><Bar dataKey="Exchange" stackId="cases" fill="#34c998" maxBarSize={54} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <SystemState state="empty" compact icon={RotateCcw} title="No case activity matches this view" message="Try another period or clear the type and status filters." />}
          </section>

          <section className="ir-summary-panel replacement-reasons-panel">
            <div className="sr-panel-header"><div><h3>Replacement & Exchange Reasons</h3><p>Recorded reason values from replacement and exchange cases.</p></div></div>
            {reportData.replacementsByReason.length ? <div className="replacement-reasons-layout">
              <div className="replacement-reasons-chart" role="img" aria-label="Reasons across replacement and exchange cases. Counts and percentages of cases are listed in the adjacent legend.">
                <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie {...pieEvents} data={reportData.replacementsByReason} dataKey="count" nameKey="reason" innerRadius={57} outerRadius={80} startAngle={90} endAngle={-270} strokeWidth={1}>
                      {reportData.replacementsByReason.map((item, index) => <Cell key={item.reason} fill={REASON_COLORS[index % REASON_COLORS.length]} />)}
                    </Pie>
                    <RechartsTooltip {...pieTooltipProps} formatter={(value, name) => [`${formatCount(value)} ${Number(value) === 1 ? 'case' : 'cases'}`, name]} contentStyle={{ borderRadius: 12, border: '1px solid #dbe4ef', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', maxWidth: 220, whiteSpace: 'normal', overflowWrap: 'anywhere' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="replacement-reasons-total"><strong>{formatCount(reportData.replacementRecords.length)}</strong><span>{reportData.replacementRecords.length === 1 ? 'Case' : 'Cases'}</span></div>
              </div>
              <div className="replacement-reason-list">
                {reportData.replacementsByReason.map((item, index) => (
                  <div key={item.reason}><span className="replacement-reason-label"><i aria-hidden="true" style={{ backgroundColor: REASON_COLORS[index % REASON_COLORS.length] }} />{item.reason}</span><strong>{formatCount(item.count)} <span>({item.percentage.toFixed(1)}%)</span></strong></div>
                ))}
                {reportData.replacementsByReason.reduce((sum, item) => sum + item.count, 0) > reportData.replacementRecords.length && <p className="replacement-reasons-note">A case may have multiple reasons. Percentages show the share of cases and may total more than 100%.</p>}
              </div>
            </div> : <SystemState state="empty" compact icon={ClipboardList} title="No replacement reasons in this range" message="Choose another report period or reset the type and status filters to find recorded case reasons." />}
          </section>

          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel replacement-records-panel">
            <div className="sr-panel-header"><div><h3>Replacement & Exchange Records</h3><p>Cases synchronized with the replacement workflow.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table sales-report-data-table replacement-records-table">
                <thead><tr><th>REPLACEMENT ID</th><th>ORIGINAL TRANSACTION</th><th>TYPE</th><th>PRODUCT</th><th>ORIGINAL ITEMS</th><th>ISSUED ITEMS</th><th>DATE</th><th>STATUS</th><th>REASON</th><th>ACTION</th></tr></thead>
                <tbody>
                  {visibleReplacementRecords.length ? visibleReplacementRecords.map((record) => (
                    <tr key={record.id}>
                      <td><strong>{record.code}</strong></td>
                      <td>{record.transactionCode}</td><td>{record.caseType}</td>
                      <td><div className="product-cell"><span className="product-name">{record.productLabel}{record.extraItemCount ? ` +${record.extraItemCount} more` : ''}</span><span className="sku-text">{record.productSku}</span></div></td>
                      <td><div className="replacement-item-list">{record.requestedItems.map((item, index) => <div key={index}><span>{item.name}</span><strong>×{item.quantity}</strong></div>)}</div></td><td><div className="replacement-item-list">{record.issuedItems.length ? record.issuedItems.map((item, index) => <div key={index}><span>{item.name}</span><strong>×{item.quantity}</strong></div>) : 'Not recorded'}</div></td><td>{record.dateLabel}</td>
                      <td><span className={`status-badge status-${record.status.toLowerCase()}`}>{record.status}</span></td>
                      <td>{record.reason}</td>
                      <td><button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View replacement" aria-label={`View ${record.code}`} onClick={() => setSelectedReplacement(record)}><ViewIcon /></button></td>
                    </tr>
                  )) : <TableStateRow colSpan={10} state="empty" icon={RotateCcw} title="No cases match this view" message="Choose another period or reset the filters. If no cases exist yet, create one in Item Replacements." />}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visibleReplacementRecords.length} of {reportData.replacementRecords.length} cases</span>
              {reportData.replacementRecords.length > 10 && <button type="button" onClick={() => setShowAllReplacementRecords((current) => !current)}>{showAllReplacementRecords ? 'Show Less' : 'See More'}</button>}
            </div>
          </section>
          </div>
      )}

      {visibleTab === 'cash-reconciliation' && (
        <div className="inventory-summary-dashboard sales-report-tab-dashboard">
          <div className="ir-kpi-grid cash-reconciliation-kpis">
            <div className="ir-kpi-card ir-kpi-feature"><div className="ir-kpi-head"><span>Current Cash Balance</span><div className="ir-kpi-icon"><Wallet size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.currentBalance)}</strong><p>All recorded cash activity</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Net Cash Movement</span><div className="ir-kpi-icon"><Clock size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodNetMovement)}</strong><p>Selected-period cash in less cash out</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Sales</span><div className="ir-kpi-icon"><TrendingUp size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong><p>Completed cash payments in this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash In</span><div className="ir-kpi-icon"><DollarSign size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong><p>Manual cash in during this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Out</span><div className="ir-kpi-icon"><TrendingDown size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong><p>Manual cash out during this period</p></div>
          </div>

          <section className="ir-summary-panel cash-activity-panel">
            <div className="sr-panel-header"><div><h3>Cash Activity Over Time</h3><p>Cash Sales shows completed cash payments. Cash In and Cash Out show manual cash movements in the selected period.</p></div></div>
            {reportData.reconciliationData.cashActivity.length ? <div className="cash-activity-chart">
              <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}><AreaChart data={reportData.reconciliationData.cashActivity} margin={{ top: 12, right: 18, bottom: 8, left: 12 }}>
                <defs><linearGradient id="cashSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10a760" stopOpacity={0.18} /><stop offset="100%" stopColor="#10a760" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="label" minTickGap={28} interval="preserveStartEnd" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} /><YAxis width={96} tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} /><RechartsTooltip formatter={(value, name) => [formatCurrency(value), name]} cursor={{ stroke: '#cbd5e1', strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="sales" name="Cash Sales" stroke="#10a760" strokeWidth={2.5} fill="url(#cashSalesFill)" /><Line type="monotone" dataKey="added" name="Cash In" stroke="#347de0" strokeWidth={2.5} dot={{ r: 3 }} /><Line type="monotone" dataKey="removed" name="Cash Out" stroke="#e65b19" strokeWidth={2.5} dot={{ r: 3 }} />
              </AreaChart></ResponsiveContainer>
              <div className="cash-chart-legend"><span className="sales">Cash Sales</span><span className="added">Cash In</span><span className="removed">Cash Out</span></div>
            </div> : <SystemState state="empty" compact icon={Wallet} title="No cash activity in this range" message="Choose another period or record cash activity in Payments & Cash." />}
          </section>

          <section className="ir-summary-panel cash-reconciliation-panel">
            <div className="sr-panel-header"><div><h3>Reconciliation Breakdown</h3><p>How the recorded cash position changed during this period.</p></div></div>
            <div className="cash-reconciliation-breakdown">
              <div className="cash-reconciliation-row positive"><span>Cash sales</span><strong>+{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong></div><div className="cash-reconciliation-row positive"><span>Manual cash in</span><strong>+{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong></div><div className="cash-reconciliation-row negative"><span>Manual cash out</span><strong>-{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong></div><div className="cash-reconciliation-row net"><span>Net movement</span><strong>{reportData.reconciliationData.periodNetMovement < 0 ? '-' : '+'}{formatCurrency(Math.abs(reportData.reconciliationData.periodNetMovement))}</strong></div>
              <p className="cash-reconciliation-note">Selected-period activity uses the same cash calculation as Payments &amp; Cash. Daily physical counts and discrepancies remain in the operational cash workspace.</p>
            </div>
          </section>

          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel cash-adjustments-panel">
            <div className="sr-panel-header"><div><h3>Cash Adjustment Records</h3><p>Manual cash in and cash out synchronized with Payments &amp; Cash.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper"><table className="reports-table sales-report-data-table cash-adjustments-table"><thead><tr><th>ADJUSTMENT ID</th><th>TYPE</th><th>AMOUNT</th><th>REASON</th><th>DATE &amp; TIME</th><th>ACTION</th></tr></thead><tbody>
              {visibleCashAdjustments.length ? visibleCashAdjustments.map((adjustment) => <tr key={adjustment.id}><td><strong>{adjustment.code}</strong></td><td><span className={`cash-adjustment-type ${adjustment.type}`}>{adjustment.typeLabel}</span></td><td className={adjustment.type === 'remove' ? 'cash-amount-remove' : 'cash-amount-add'}>{adjustment.type === 'remove' ? '-' : '+'}{formatCurrency(adjustment.amount)}</td><td>{adjustment.reason || 'Not specified'}</td><td>{adjustment.dateLabel}</td><td><button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View adjustment" aria-label={`View ${adjustment.code}`} onClick={() => setSelectedCashAdjustment(adjustment)}><ViewIcon /></button></td></tr>) : <TableStateRow colSpan={6} state="empty" icon={Wallet} title="No cash adjustments in this range" message="Choose another period or record an adjustment in Payments & Cash." />}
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
          <div className="sr-transaction-modal replacement-detail-modal" ref={replacementDialog} role="dialog" aria-modal="true" aria-labelledby="replacement-detail-title" tabIndex={-1} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
            if (event.key === 'Escape') { event.stopPropagation(); setSelectedReplacement(null); }
            if (event.key === 'Tab') {
              const controls = event.currentTarget.querySelectorAll('button, [href], input, select, textarea, [tabindex="0"]');
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
              else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
            }
          }}>
            <div className="insight-modal-header">
              <div><h3 id="replacement-detail-title">{selectedReplacement.code}</h3><p>Original transaction: {selectedReplacement.transactionCode}</p></div>
              <button type="button" className="modal-close-btn5" title="Close" onClick={() => setSelectedReplacement(null)}><X size={18} /></button>
            </div>

            <div className="replacement-detail-body">
            <div className="replacement-detail-summary">
              <div><span>Date</span><strong>{selectedReplacement.dateLabel}</strong></div>
              <div><span>Status</span><strong>{selectedReplacement.status}</strong></div>
              <div><span>Type</span><strong>{selectedReplacement.caseType}</strong></div><div><span>Recorded Price Difference</span><strong>{selectedReplacement.priceDifference === null ? 'Not recorded' : formatCurrency(selectedReplacement.priceDifference)}</strong></div><div><span>Reason</span><strong>{selectedReplacement.reason}</strong></div>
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
                  <h4>Replacement / Exchange Items {selectedReplacement.status !== 'Completed' ? '(Planned)' : ''}</h4>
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
                  ) : <SystemState state="empty" compact icon={Package} title="No replacement items released yet" message="Issued items will appear after this replacement is completed." />}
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
              }) : <SystemState state="empty" compact icon={ShoppingCart} title="No line items recorded" message="This transaction does not contain item details." />}
            </div>

            <div className="sr-receipt-divider dashed" />
            <div className="sr-receipt-totals">
              <div><span>Subtotal</span><span>{formatCurrency(selectedTransaction.subtotal)}</span></div>
              {selectedTransaction.discountAmount > 0 && <div><span>Discount ({selectedTransaction.discountType === 'amount' ? `Fixed ${formatCurrency(selectedTransaction.discountValue)}` : `${Number(selectedTransaction.discountValue || 0).toFixed(2).replace(/\.00$/, '')}%`})</span><span>-{formatCurrency(selectedTransaction.discountAmount)}</span></div>}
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
          const demandEvolutionData = buildDemandEvolutionData(selectedInsight, modalHorizon)
            .map((point) => ({ ...point, value: Math.round(Number(point.probability || 0)) }));
          const recentSalesHistoryData = buildRecentSalesHistoryData(selectedInsight, modalHorizon)
            .map((point) => ({ ...point, value: Math.round(Number(point.units || 0)) }));
          const maxSalesValue = Math.max(...recentSalesHistoryData.map((point) => point.value), 1);
          const hasRecentSalesData = recentSalesHistoryData.some((point) => point.value > 0);
          const demandScore = Math.max(0, Math.min(100, Math.round(Number(selectedInsight.probability || 0))));
          const priority = selectedInsight.priority || getSalesInsightPriority(selectedInsight);
          const expectedTotal = Math.max(0, Math.round(Number(selectedInsight.expectedTotal || 0)));
          const rangeLow = Math.max(0, Math.round(Number(selectedInsight.rangeLow || 0)));
          const rangeHigh = Math.max(0, Math.round(Number(selectedInsight.rangeHigh || 0)));
          const expectedRevenue = Math.max(0, Number(selectedInsight.revenue || selectedInsight.expectedRevenue || 0));
          const catalogSnapshot = products.find((product) => product._id === selectedInsight.productId || (selectedInsight.sku && product.sku === selectedInsight.sku));
          const action = insightNextStep({ ...selectedInsight, forecastDays: modalHorizon }, catalogSnapshot, selectedInsight.suggestedReorderQty ?? Math.max(0, expectedTotal - Number(catalogSnapshot?.stock || 0)));

          return (
            <div className="insight-modal-overlay" onClick={() => setSelectedInsight(null)}>
              <div ref={modalRef} className="insight-modal insight-modal-showcase insight-modal-showcase--sales" role="dialog" aria-modal="true" aria-label="Product sales insight" onClick={(event) => event.stopPropagation()}>
                <button type="button" className="insight-plain-close" aria-label="Close insight" onClick={() => setSelectedInsight(null)}><X size={20} /></button>
              <div className={`insight-showcase-hero ${priority.tone}`}>
                  <div className="insight-showcase-title">
                    <span className={`insight-priority-badge ${priority.tone}`}>{priority.label} Demand</span>
                    <h3>{selectedInsight.productName}</h3>
                    <p>{selectedInsight.sku || 'No SKU'} · {selectedInsight.unit || 'unit'} · {modalHorizon}-day forecast</p>
                  </div>

                  <div className="insight-showcase-risk">
                    <span>Demand Confidence</span>
                    <strong>{demandScore}%</strong>
                    <div className="insight-showcase-risk-track">
                      <i style={{ width: `${demandScore}%` }} />
                    </div>
                  </div>

                </div>

                <div className="insight-showcase-metrics">
                  <div>
                    <span>Expected units</span>
                    <strong>{expectedTotal.toLocaleString()} {selectedInsight.unit || 'unit'}</strong>
                  </div>
                  <div>
                    <span>Forecast range</span>
                    <strong>{rangeLow.toLocaleString()}-{rangeHigh.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span>Expected revenue</span>
                    <strong>{formatCurrency(expectedRevenue)}</strong>
                  </div>
                  <div>
                    <span>Horizon</span>
                    <strong>{modalHorizon} days</strong>
                  </div>
                </div>

                <div className="insight-showcase-layout"><InsightStockProjection stock={catalogSnapshot?.stock ?? selectedInsight.currentStock ?? 0} demand={expectedTotal} reorder={catalogSnapshot?.reorderLevel ?? 0} days={modalHorizon} />
                  <section className="insight-story-panel">
                    <section className="insight-next-step-card"><div className="insight-next-step-heading"><span className="insight-next-step-icon"><AlertTriangle size={19} /></span><div className="insight-modal-section-title">Recommended Next Step</div></div>
                    <div className="insight-modal-recommendation insight-showcase-recommendation">
                      <Lightbulb size={16} />
                      <span>{action.message}</span>
                    </div>
                    <ul className="insight-next-step-details">
                      <li>Review the forecast of {expectedTotal.toLocaleString()} units over the next {modalHorizon} days against {catalogSnapshot?.stock != null ? `${Number(catalogSnapshot.stock).toLocaleString()} units currently on hand` : 'the latest available stock count'}.</li>
                      <li>{action.kind === 'purchase'
                        ? 'Confirm the supplier, unit cost and expected delivery date in the pre-filled purchase order. Adjust the suggested quantity before submitting if needed.'
                        : action.kind === 'adjust'
                          ? 'Count the physical stock and compare it with recorded movements. Enter an adjustment only for a verified difference and include the reason.'
                          : 'Check recent sales, receipts and adjustments in Stock Movement to understand the change in demand before deciding whether to replenish.'}</li>
                      <li>{action.kind === 'purchase'
                        ? 'Check outstanding purchase orders first to avoid ordering the same stock twice.'
                        : 'Review this forecast again after new sales or stock changes; the current estimate is not a guarantee of future demand.'}</li>
                    </ul>
                  <button type="button" className="forecast-btn insight-context-action" disabled={!action.productId} onClick={() => runInsightNextStep(navigate, action, catalogSnapshot, selectedInsight)}>{action.label}</button></section>

                    <div className="insight-modal-meta insight-showcase-meta"><h4>Product Information</h4><div><span>Category</span><strong>{catalogSnapshot?.category || selectedInsight.category || 'Not recorded'}</strong></div>
                      <div><span>Supplier</span> <strong>{catalogSnapshot?.supplierName || catalogSnapshot?.supplier || selectedInsight.supplier || 'Not recorded'}</strong></div>
                      <div><span>On Hand</span> <strong>{catalogSnapshot?.stock ?? selectedInsight.currentStock ?? 'Not recorded'}</strong></div>
                      <div><span>Reorder Point</span> <strong>{catalogSnapshot?.reorderLevel ?? selectedInsight.reorderLevel ?? 'Not recorded'}</strong></div>
                      <div><span>Unit Cost</span> <strong>{catalogSnapshot?.cost != null ? formatCurrency(catalogSnapshot.cost) : 'Not recorded'}</strong></div>
                      <div><span>SKU</span> <strong>{selectedInsight.sku || 'N/A'}</strong></div>
                      <div><span>Unit</span> <strong>{selectedInsight.unit || 'unit'}</strong></div>
                      <div><span>Demand</span> <strong>{selectedInsight.demandLevel || 'Moderate'}</strong></div>
                      <div><span>Urgency</span> <strong>{selectedInsight.urgencyLabel || priority.label}</strong></div>
                    </div>
                  <InsightSummary bullets={[
                      `Forecast demand is ${expectedTotal.toLocaleString()} units within the next ${modalHorizon} days, with an expected range of ${rangeLow.toLocaleString()}–${rangeHigh.toLocaleString()} units.`,
                      `Expected revenue is ${formatCurrency(expectedRevenue)} over this forecast period.`,
                      `Demand confidence is ${demandScore}%.`,
                      action.kind === 'purchase' ? `${action.message}${catalogSnapshot?.cost != null ? ` Estimated order value: ${formatCurrency(action.quantity * catalogSnapshot.cost)}.` : ''}${catalogSnapshot?.supplierName || selectedInsight.supplier ? ` Supplier: ${catalogSnapshot?.supplierName || selectedInsight.supplier}.` : ''}` : action.message
                    ]} /></section>

                  <section className="insight-analytics-panel">
                    <div className="insight-analysis-card"><div className="insight-mini-chart-head">
                      <div>
                        <span>Demand Evolution</span>
                        <strong>{modalHorizon} days</strong>
                      </div>
                      <span className="insight-mini-chip">{demandScore}% current</span>
                    </div>
                    <div className="insight-chart-card line-chart showcase">
                      <div ref={demandChartRef} className="insight-recharts-shell showcase">
                        {insightChartWidths.demand > 0 && (
                          <RechartsLineChart
                            width={insightChartWidths.demand}
                            height={155}
                            data={demandEvolutionData}
                            margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                          >
                            <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" axisLine={{ stroke: '#9CA3AF' }} tickLine={{ stroke: '#9CA3AF' }} tick={{ fill: '#8B94A6', fontSize: 12 }} />
                            <YAxis domain={[0, 100]} axisLine={{ stroke: '#9CA3AF' }} tickLine={{ stroke: '#9CA3AF' }} tick={{ fill: '#8B94A6', fontSize: 12 }} tickFormatter={(value) => `${value}%`} />
                            <RechartsTooltip content={renderDemandTooltip} cursor={{ stroke: '#1E3A5F', strokeDasharray: '4 4' }} wrapperStyle={{ outline: 'none' }} />
                            <Line type="monotone" dataKey="value" stroke="#1E3A5F" strokeWidth={3} dot={{ r: 4, fill: '#1E3A5F' }} activeDot={{ r: 6, fill: '#F59E0B', stroke: '#1E3A5F', strokeWidth: 2 }} />
                          </RechartsLineChart>
                        )}
                      </div>
                    </div>

                    </div><div className="insight-analysis-card"><div className="insight-mini-chart-head">
                      <div>
                        <span>Recent Sales History</span>
                        <strong>{modalHorizon} days</strong>
                      </div>
                      <span className="insight-mini-chip">{hasRecentSalesData ? 'Live sales data' : 'No sales data'}</span>
                    </div>
                    <div className="insight-chart-card line-chart showcase">
                      <div ref={salesChartRef} className="insight-recharts-shell showcase">
                        {insightChartWidths.sales > 0 && (
                          <BarChart
                            width={insightChartWidths.sales}
                            height={155}
                            data={recentSalesHistoryData}
                            margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                          >
                            <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                            <XAxis dataKey="day" axisLine={{ stroke: '#9CA3AF' }} tickLine={{ stroke: '#9CA3AF' }} tick={{ fill: '#8B94A6', fontSize: 12 }} />
                            <YAxis domain={[0, maxSalesValue]} allowDecimals={false} axisLine={{ stroke: '#9CA3AF' }} tickLine={{ stroke: '#9CA3AF' }} tick={{ fill: '#8B94A6', fontSize: 12 }} />
                            <RechartsTooltip content={renderHistoryTooltip} cursor={{ stroke: '#1E3A5F', strokeDasharray: '4 4' }} wrapperStyle={{ outline: 'none' }} />
                            <Bar dataKey="value" name="Units sold" fill="#3985f7" radius={[3, 3, 0, 0]} maxBarSize={18} />
                          </BarChart>
                        )}
                      </div>
                      {!hasRecentSalesData && (
                        <InlineEmptyState className="insight-chart-empty" icon={Activity} title="No recent sales data" />
                      )}
                    </div>
                  </div></section>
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
