import InsightCoverage from '../../../components/InsightCoverage';
import { insightExclusionReason } from '../../../utils/insightEligibility.mjs';
import { useInsightSnapshot } from '../../../hooks/useInsightSnapshot';
import '../../../components/ReportHeaderActions.css';
import ReportPeriodSelect from '../../../components/ReportPeriodSelect';
import { currentReportAccess } from '../../../utils/reportPermissions';
import ViewIcon from '../../../components/ViewIcon';
import useOutsidePieTooltip from '../../../hooks/useOutsidePieTooltip';
import { summarizeReplacementReasons } from '../../../utils/replacementReasons.mjs';
import useInsightScrollLock from '../../../hooks/useInsightScrollLock';
import ProductInsightDialog from '../../../components/ProductInsightDialog';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { selectReplacementSources, replacementCaseType } from '../../../utils/replacementReport.mjs';
import { summarizePerformance, performanceComparison } from '../../../utils/salesPerformance.mjs';
import { useNavigate } from 'react-router-dom';
import { useInsightAction } from '../../../hooks/useInsightAction';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip
} from 'recharts';
import {
  Activity,
  ArrowUp,
  ArrowDown,
  Calendar,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  DollarSign,
  RotateCcw,
  Lightbulb,
  BarChart3,
  Clock,
  Package,
  Sparkles,
  Download,
  Wallet,
  ClipboardList,
  Check,
  ShoppingCart,
  Tags,
  ArrowLeftRight,
  X
} from 'lucide-react';
import '../../../styles/pages/SalesReports.css';
import '../../../styles/pages/CompactReports.css';
import '../../../styles/pages/SalesSummary.css';
import { cashAPI, productAPI, replacementAPI, salesAPI, insightsAPI } from '../../../services/api';
import SystemState, { InlineEmptyState, InsightLoader, LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { exportReportWithNotice } from '../../../utils/reportExport';
import { seasonalSummaryLine } from '../../../utils/seasonalPattern.mjs';
import { mostReplacedProducts, qualityBadge } from '../../../utils/productQuality.mjs';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { keepPreviousData } from '@tanstack/react-query';
import { loadAllReplacements } from '../../../utils/reportSources';
import { useErrorToast } from '../../../hooks/useErrorToast';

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

// Calendar date in the browser's own time zone, the same clock the report ranges use. The UTC date
// (toISOString) is a day behind until 8 AM in the Philippines, which dropped today's sales from the daily chart.
const toDateInputValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
// The dates a report period covers. "All Time" starts at the earliest record loaded.
const periodRange = (filter, customDateRange, earliestRecordTime) => {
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
};

// What the report asks the server for. A period needs its own sales and the equally long period before
// it ("vs previous period"); one extra day on each side keeps the edges whole whatever the time zone.
// Sales with an old embedded replacement always come along, because they are counted by their
// replacement date. "All Time" still reads everything.
const salesQueryFor = (filter, customDateRange) => {
  if (filter === 'All Time') return {};
  const { start, end } = periodRange(filter, customDateRange, Number.NaN);
  const days = Math.floor((end - start) / 86400000) + 1;
  const from = new Date(start);
  from.setDate(from.getDate() - days - 1);
  from.setHours(0, 0, 0, 0);
  // Only a custom range has a fixed end. Other periods end "now", so no end date is sent and a page left
  // open past midnight still receives the new day's sales.
  return { startDate: from.toISOString(), ...(filter === 'Custom Range' ? { endDate: end.toISOString() } : {}), includeReplacementHistory: 'true' };
};
const isReplacementSale = (sale) => (
  (Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0)
  || (Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0)
);
const isCompletedSale = (sale) => {
  const status = String(sale?.status || '').trim().toLowerCase();
  return ['completed', 'complete', 'paid', 'success', 'successful', 'done'].includes(status)
    || (isReplacementSale(sale) && ['approved', 'returned', 'partial return', 'partial-return', 'pending', 'rejected', 'cancelled'].includes(status));
};

const SalesReport = () => {
  const access = useMemo(() => currentReportAccess('salesReports'), []);
  const navigate = useNavigate();
  const [summaryTrendView, setSummaryTrendView] = useUrlTab('day', ['day', 'week', 'month'], 'trendTab');
  const [showAllRecentTransactions, setShowAllRecentTransactions] = useState(false);
  // Sales by Category shows the highest-earning categories first: top 5, 10 or 15.
  const [categoryLimit, setCategoryLimit] = useState(5);
  const [caseType, setCaseType] = useState('All');
  // Reasons panel only: show reasons for all cases, replacements only, or exchanges only.
  const [reasonType, setReasonType] = useState('All');
  // Sales Summary sections, one at a time so the page is not overwhelming. Overview opens first.
  const [sectionTabChoice, setSectionTab] = useState('overview');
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
  // Opens on the last 30 days: "All Time" downloads every sale ever recorded.
  const [dateFilter, setDateFilter] = useState('Last 30 Day Horizon');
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
  const salesQuery = useMemo(() => salesQueryFor(dateFilter, customDateRange), [dateFilter, customDateRange]);
  // The previous period's sales stay in memory while the next period loads, but are never shown as its figures.
  const salesRead = useCachedQuery('sales', salesQuery, () => salesAPI.getAll(salesQuery), { fallback: [], placeholderData: keepPreviousData });
  const productsRead = useCachedQuery('products', {}, () => productAPI.getAll(), { fallback: [] });
  const balanceRead = useCachedQuery('cash-balance', {}, () => cashAPI.getBalance());
  const adjustmentsRead = useCachedQuery('cash-adjustments', {}, () => cashAPI.getAdjustments(), { fallback: [] });
  const replacementsRead = useCachedQuery('all-replacements', {}, () => loadAllReplacements((query) => replacementAPI.list(query)), { fallback: [], refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: 30000 });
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
  const isLoading = sources.some(([, read]) => read.loading && !read.hasData);
  const loadError = failedSources.length ? `Unavailable: ${failedSources.join(', ')}. Previously loaded values may be out of date.` : '';
  const { data: forecastData, setData: setForecastData, horizon: forecastHorizon, setHorizon: setForecastHorizon } = useInsightSnapshot('sales');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const { processing: forecastLoading, cooldown: insightCooldown, run: runForecast } = useInsightAction();
  const [forecastError, setForecastError] = useState('');
  // Generate Insights errors show as a toast; the panel keeps its usual empty or last-generated view.
  useErrorToast(forecastError);
  const [selectedInsight, setSelectedInsight] = useState(null);
  useInsightScrollLock(Boolean(selectedInsight));
  const [insightVisibleCount, setInsightVisibleCount] = useState(10);
  const [salesInsightFilter, setSalesInsightFilterValue] = useState('all');
  const setSalesInsightFilter = (value) => { setSalesInsightFilterValue(value); setInsightVisibleCount(10); };
  const modalRef = useRef(null);


  useEffect(() => {
    if (!selectedInsight || !modalRef.current) return;
    modalRef.current.scrollTop = 0;
  }, [selectedInsight]);

  const earliestRecordTime = [...sales, ...cashAdjustments, ...replacementRequests].reduce((earliest, record) => {
    const time = new Date(record.createdAt).getTime();
    return Number.isFinite(time) ? Math.min(earliest, time) : earliest;
  }, Infinity);
  const resolveRange = useCallback((filter) => periodRange(filter, customDateRange, earliestRecordTime), [customDateRange, earliestRecordTime]);

  const forecastOptions = [
    { value: '7', label: '7 Day Horizon' },
    { value: '14', label: '14 Day Horizon' },
    { value: '30', label: '30 Day Horizon' }
  ];

  const selectedForecastLabel =
    forecastOptions.find((option) => option.value === forecastHorizon)?.label || '7 Day Horizon';
  const todayInputValue = toDateInputValue(new Date());
  const customRangeLabel = customDateRange.start && customDateRange.end
    ? `${customDateRange.start} to ${customDateRange.end}`
    : 'Set date range';
  const formatCurrency = useCallback((value) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0)), []);
  const allGeneratedInsights = Array.isArray(forecastData?.items) ? forecastData.items : [];
  const salesInsightItems = allGeneratedInsights.filter(item => !insightExclusionReason(item));
  const getSalesInsightPriority = (item) => {
    const expectedTotal = Number(item?.expectedTotal || item?.forecastDemand || 0);
    const highThreshold = (Number(forecastData?.forecastDays || forecastHorizon || 7) || 7) * 10;
    const mediumThreshold = (Number(forecastData?.forecastDays || forecastHorizon || 7) || 7) * 5;
    const demandLevel = String(item?.demandLevel || '').toLowerCase();

    // The server's demand level decides; the unit thresholds only cover snapshots without one.
    if (demandLevel === 'low') return { key: 'low', label: 'Low', tone: 'stable' };
    if (demandLevel === 'high' || expectedTotal >= highThreshold) {
      return { key: 'high', label: 'High', tone: 'danger' };
    }
    if (demandLevel === 'medium' || demandLevel === 'moderate' || expectedTotal >= mediumThreshold) {
      return { key: 'medium', label: 'Medium', tone: 'warning' };
    }
    return { key: 'low', label: 'Low', tone: 'stable' };
  };
  const salesInsightRows = salesInsightItems
    .map((item) => {
      const trend = Array.isArray(item?.trend) ? item.trend.map((value) => Number(value) || 0) : [];
      const expectedTotal = Math.max(0, Math.round(Number(item?.expectedTotal || item?.forecastDemand || 0)));
      const probability = item.probability ?? null;
      const rangeLow = Math.max(0, Math.round(Number(item?.rangeLow ?? (trend.length ? Math.min(...trend) : 0))));
      const rangeHigh = Math.max(0, Math.round(Number(item?.rangeHigh ?? (trend.length ? Math.max(...trend) : expectedTotal))));
      const normalizedItem = {
        ...item,
        probability,
        expectedTotal,
        // One standard deviation over the period, from this product's recorded daily variation.
        expectedSpread: Math.sqrt((Number(item?.historySummary?.dailyVariance) || 0) * (Number(forecastData?.forecastDays || forecastHorizon) || 7)),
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
      return Number(b.expectedTotal || 0) - Number(a.expectedTotal || 0);
    });
  const filteredSalesInsightRows = salesInsightFilter === 'all'
    ? salesInsightRows
    : salesInsightRows.filter((item) => item.priority.key === salesInsightFilter);
  const salesInsightCounts = salesInsightRows.reduce((counts, item) => {
    counts[item.priority.key] = (counts[item.priority.key] || 0) + 1;
    counts.all += 1;
    return counts;
  }, { all: 0, high: 0, medium: 0, low: 0 });
  const topSalesInsight = salesInsightRows.reduce((top, item) => (!top || Number(item.expectedTotal || 0) > Number(top.expectedTotal || 0) ? item : top), null);
  const insightDays = Number(forecastData?.forecastDays || forecastHorizon) || 7;
  // Week-over-week direction from the server; older snapshots only have the 7-day shape.
  const salesTrendOf = (item) => item.salesTrend || (item.trajectory === 'upward' ? 'rising' : item.trajectory === 'downward' ? 'falling' : 'steady');
  const totalExpectedRevenue = salesInsightRows.reduce((sum, item) => sum + (Number(item.expectedRevenue) || 0), 0);
  // One standard deviation around the total, from each product's recorded daily variation.
  const expectedSpread = Math.sqrt(salesInsightRows.reduce((sum, item) => sum + (Number(item.historySummary?.dailyVariance) || 0) * insightDays, 0));
  const salesTrendCounts = salesInsightRows.reduce((counts, item) => {
    counts[salesTrendOf(item)] += 1;
    return counts;
  }, { rising: 0, steady: 0, falling: 0 });
  const totalExpectedUnits = salesInsightRows.reduce((sum, item) => sum + Number(item.expectedTotal || 0), 0);
  const maxDemandBucketCount = Math.max(1, salesInsightCounts.high, salesInsightCounts.medium, salesInsightCounts.low);
  // The rule text mirrors the server's demand bands (server/utils/inventoryEvidence.js).
  const salesDemandBuckets = [
    { key: 'high', label: 'High Demand', rule: '10 or more units a day', count: salesInsightCounts.high, tone: 'danger' },
    { key: 'medium', label: 'Medium Demand', rule: '5 to under 10 units a day', count: salesInsightCounts.medium, tone: 'warning' },
    { key: 'low', label: 'Low Demand', rule: 'Under 5 units a day', count: salesInsightCounts.low, tone: 'stable' }
  ];
  const salesInsightFilterOptions = [
    { key: 'all', label: 'All', count: salesInsightCounts.all },
    { key: 'high', label: 'High', count: salesInsightCounts.high },
    { key: 'medium', label: 'Medium', count: salesInsightCounts.medium },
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
    if (!access.insights) return;

    setForecastError('');

    try {
      const rawData = await insightsAPI.generate({
        horizon: forecastHorizon,
        type: 'sales',
        reportData: []
      });

      const processedForecast = normalizeForecast(rawData);
      if (!Array.isArray(processedForecast?.items)) throw new Error('Incomplete insights response. Please retry.');
      setForecastData(processedForecast);
      setInsightVisibleCount(10);
      setSalesInsightFilter('all');
    } catch (error) {
      console.error('AI Insight Error:', error);
      const message = error?.response?.data?.error || error?.response?.data?.message || error?.message;
      setForecastError(message || 'Failed to generate insights. Please check your connection and try again.');
    }
  });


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
        helper: `${completionRate}% completed - avg ${formatCurrency(avgTransactionValue)}`,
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
      mostReplaced: mostReplacedProducts(replacementRecords, productRanking),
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
  }, [cashAdjustments, cashBalance, cashSummary, dateFilter, products, replacementRequests, resolveRange, sales, caseType, caseStatus, formatCurrency]);
  const reasonRecords = useMemo(() => (reasonType === 'All'
    ? reportData.replacementRecords
    : reportData.replacementRecords.filter((record) => record.caseType === reasonType)), [reasonType, reportData.replacementRecords]);
  const reasonsByType = useMemo(() => summarizeReplacementReasons(reasonRecords), [reasonRecords]);


  const summaryTrendSeries = reportData.summaryTrendData[summaryTrendView] || [];
  const visibleRecentTransactions = showAllRecentTransactions
    ? reportData.recentTransactions
    : reportData.recentTransactions.slice(0, 5);
  const visibleReplacementRecords = showAllReplacementRecords
    ? reportData.replacementRecords
    : reportData.replacementRecords.slice(0, 5);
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
    exportReportWithNotice({
      filename: 'sales-report',
      title: 'Sales Report',
      details: [['Period', reportData.rangeLabel]],
      summary: [
        ['Net sales (PHP)', reportData.performance.net, 'money'],
        ['Completed transactions', reportData.performance.transactions, 'number'],
        ['Average net sale (PHP)', reportData.performance.average, 'money'],
        ['Items sold', reportData.performance.items, 'number'],
        ['Discounts (PHP)', reportData.performance.discounts, 'money']
      ],
      columns: [
        { header: 'Transaction' }, { header: 'Date' }, { header: 'Time' }, { header: 'Customer' },
        { header: 'Items', type: 'number', total: true }, { header: 'Gross Subtotal (PHP)', type: 'money', total: true },
        { header: 'Discount Type' }, { header: 'Discount Value', type: 'auto' },
        { header: 'Discount Amount (PHP)', type: 'money', total: true }, { header: 'Net Sales (PHP)', type: 'money', total: true },
        { header: 'VAT (PHP)', type: 'money', total: true }, { header: 'Final Total (PHP)', type: 'money', total: true }, { header: 'Status' }
      ],
      rows
    }, `Exported ${rows.length} transaction${rows.length === 1 ? '' : 's'}.`);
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

      {forecastLoading ? (
        <InsightLoader subject="sales" />
      ) : forecastData ? (
        <div className="sales-insight-dashboard">
            {allGeneratedInsights.some(item => item.demoForecast) && <p role="status">LOCAL DEMO: FLOOR DRAIN uses sample sales for this preview. No POS sale, stock, or cash record was changed.</p>}
            <InsightCoverage items={allGeneratedInsights} />
          <div className="sales-insight-kpis">
            <div className="sales-insight-kpi">
              <span>Products Forecast</span>
              <strong>{salesInsightCounts.all.toLocaleString()}</strong>
            </div>
            <div className="sales-insight-kpi">
              <span>Expected Units, next {insightDays} days</span>
              <strong>{totalExpectedUnits.toLocaleString()}{expectedSpread >= 1 && <small title="Based on how much daily sales vary in your records. Not a guarantee."> likely {Math.max(0, Math.round(totalExpectedUnits - expectedSpread)).toLocaleString()} to {Math.round(totalExpectedUnits + expectedSpread).toLocaleString()}</small>}</strong>
            </div>
            <div className="sales-insight-kpi">
              <span>Expected Revenue, next {insightDays} days</span>
              <strong>{formatCurrency(totalExpectedRevenue)}</strong>
            </div>
            <div className="sales-insight-kpi">
              <span>Top Product by expected units</span>
              <strong>{topSalesInsight?.productName || 'N/A'}</strong>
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
              <p className="sales-demand-basis">Products are grouped by how many units each is expected to sell per day.</p>
              <div className="sales-demand-bars by-demand">
                {salesDemandBuckets.map((bucket) => (
                  <button
                    key={bucket.key}
                    type="button"
                    className={`sales-demand-bar ${bucket.tone} demand-${bucket.key} ${salesInsightFilter === bucket.key ? 'active' : ''}`}
                    onClick={() => setSalesInsightFilter(bucket.key)}
                  >
                    <div>
                      <span>{bucket.label}<small className="sales-demand-rule">{bucket.rule}</small></span>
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
                  <span>Forecast Summary</span>
                  <strong>{totalExpectedUnits.toLocaleString()} units · {formatCurrency(totalExpectedRevenue)}</strong>
                </div>
              </div>
              <p>{forecastData.aiSummary || `${salesInsightItems.length} ${salesInsightItems.length === 1 ? 'product is' : 'products are'} included in the ${forecastData.forecastDays || forecastHorizon}-day sales forecast. Estimated demand is divided into ${salesInsightCounts.high} high-demand, ${salesInsightCounts.medium} moderate-demand, and ${salesInsightCounts.low} low-demand products, with a total of ${totalExpectedUnits.toLocaleString()} units. Use this forecast to plan stock and sales actions, but do not treat it as guaranteed sales.${allGeneratedInsights.length > salesInsightItems.length ? ` ${allGeneratedInsights.length - salesInsightItems.length} ${allGeneratedInsights.length - salesInsightItems.length === 1 ? 'product was' : 'products were'} excluded because they still need more sales data.` : ''}`}</p>
              {seasonalSummaryLine(salesInsightItems) && <p className="sales-insight-seasonal">{seasonalSummaryLine(salesInsightItems)}</p>}
              <div className="sales-insight-trend-counts">
                <span className="rising">Rising <b>{salesTrendCounts.rising}</b></span>
                <span>Steady <b>{salesTrendCounts.steady}</b></span>
                <span className="falling">Falling <b>{salesTrendCounts.falling}</b></span>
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
                    <th>Demand</th>
                    <th>Expected, {insightDays} days</th>
                    <th>Trend</th>
                    <th className="text-center">Confidence</th>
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
                            <span className="product-name">{item.productName}{item.demoForecast ? ' (LOCAL DEMO)' : ''}</span>
                            <span className="sku-text">{item.sku || 'N/A'}</span>
                            {qualityBadge(item.quality) && <span className={`insight-quality-badge ${qualityBadge(item.quality).tone}`} title="Replacements or damaged stock in the last 90 days; open the product for details">{qualityBadge(item.quality).label}</span>}
                          </div>
                        </td>
                        <td>
                          <span className={`insight-demand-pill ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                            {item.demandLevel === 'Insufficient Data' ? 'Insufficient Data' : `${item.demandLevel || 'Medium'} Demand`}
                          </span>
                        </td>
                        <td>
                          {item.forecastEvidence === 'needs-review' ? 'Needs review' : item.forecastEvidence === 'insufficient' ? 'Insufficient Data' : (
                            <div className="sales-insight-expected">
                              <strong>{Number(item.expectedTotal || 0).toLocaleString()} {Number(item.expectedTotal) === 1 ? 'unit' : 'units'}</strong>
                              <span>{item.expectedSpread >= 1 ? `likely ${Math.max(0, Math.round(item.expectedTotal - item.expectedSpread)).toLocaleString()} to ${Math.round(item.expectedTotal + item.expectedSpread).toLocaleString()} · ` : ''}{Number.isFinite(Number(item.expectedRevenue)) && item.expectedRevenue !== null ? formatCurrency(item.expectedRevenue) : 'Price not set'}</span>
                            </div>
                          )}
                        </td>
                        <td>
                          {['insufficient', 'needs-review'].includes(item.forecastEvidence) ? 'Unavailable' : (
                            <span className={`sales-insight-trend ${salesTrendOf(item)}`} title="Last week's sales compared with the week before.">
                              {salesTrendOf(item) === 'rising' ? '▲ Rising' : salesTrendOf(item) === 'falling' ? '▼ Falling' : '▬ Steady'}
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="sales-insight-confidence sales-insight-confidence-center">
                            {Number.isFinite(item.confidencePercent)
                              ? <strong title={`Tested on ${item.confidencePeriods} past ${item.confidencePeriods === 1 ? 'period' : 'periods'} of ${forecastData.forecastDays || forecastHorizon} days: this is how close the estimate was to actual sales. It is not a guarantee.`}>{item.confidencePercent}%</strong>
                              : <strong title="There is not enough past sales data to test this estimate yet.">Not enough data</strong>}
                          </div>
                        </td>
                        <td>
                          <span className="sales-insight-row-action" title={item.recommendation || undefined}>{item.recommendation || 'AI recommendation unavailable. Generate insights again to retry.'}</span>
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
                    <TableStateRow colSpan={7} state="empty" icon={Lightbulb} title={salesInsightItems.length ? "No insights match this demand filter" : "No eligible forecasts"} message={salesInsightItems.length ? "View all demand levels to return to the complete insight list." : "Review the excluded products and their reasons above, then regenerate after updating sales history."} actionLabel="View all demand" onAction={() => setSalesInsightFilter('all')} actionIcon={X} />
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
          supportingTitle="Product forecasts vs. the reports below"
          supportingMessage="Insights estimate future demand and recommended actions for each product. The reports below summarize sales already recorded for your selected period. Products with insufficient history are identified."
          supportingIcon={Activity}
        />
      )}
    </div>
  );


  const SECTION_TABS = [
    ['overview', 'Overview', access.overview || access.trend || access.category || access.highlights],
    ['transactions', 'Transactions', access.transactions],
    ['replacements', 'Replacements', access.replacements || access.reasons || access.replacementRecords],
    ['cash', 'Cash', access.cash || access.cashRecords]
  ].filter(([, , allowed]) => allowed);
  const sectionTab = SECTION_TABS.some(([value]) => value === sectionTabChoice) ? sectionTabChoice : SECTION_TABS[0]?.[0];
  const sectionTabs = SECTION_TABS.length > 1 ? <div className="sales-report-segmented-toggle sales-section-tabs" role="tablist" aria-label="Sales summary sections">
    {SECTION_TABS.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={sectionTab === value}
      className={`tab-btn ${sectionTab === value ? 'active' : ''}`} onClick={() => setSectionTab(value)}>{label}</button>)}
  </div> : null;
  const summaryHeading = <header className="sales-overview-heading">
    <div><h2>Sales Summary</h2><p>Key sales metrics for the selected period. {reportData.rangeLabel}.</p></div>
    <div className="report-header-actions report-heading-actions"><div className="sales-overview-actions">
      <ReportPeriodSelect label="Sales summary period" value={dateFilter} options={DATE_FILTER_OPTIONS}
        onChange={(option) => { if (option === 'Custom Range') { openCustomRangeModal(); return; } setDateFilter(option); }} />
      {access.export && (<button type="button" className="sales-summary-export" onClick={handleExportReport}
        disabled={isLoading || salesRead.placeholder || !loadedSourceKeys.includes('Sales') || failedSources.includes('Sales')}>
        <Download size={16} /> Export summary
      </button>)}
    </div></div>
  </header>;

  if (isLoading) {
    return <div className="sales-report-container">{summaryHeading}<LoadingSkeleton rows={8} label="Loading sales report" /></div>;
  }

  const unavailable = (keys) => keys.some((key) => !loadedSourceKeys.includes(key));
  const unavailableSection = (title) => <SystemState state="error" compact title={title} message="Some required data could not be loaded. Other available sections are shown." actionLabel="Retry" onAction={reloadReport} />;

  // A new period is loading: insights stay, the summary waits for its own sales.
  if (salesRead.placeholder) {
    return (
      <div className="sales-report-container">
        {access.insights && !unavailable(['Sales', 'Products']) && renderSalesInsights()}
        <div className="sales-consolidated-summary sales-reference">
          {summaryHeading}
          <LoadingSkeleton rows={8} label={`Loading sales for ${dateFilter === 'Custom Range' ? 'the selected dates' : dateFilter.toLowerCase()}`} />
        </div>
      </div>
    );
  }

  return (
    <div className="sales-report-container">
      {loadError && <SystemState state="error" compact title="Report is incomplete" message={loadError} actionLabel="Retry unavailable sources" onAction={() => reloadReport()} />}
      {access.insights && !unavailable(['Sales', 'Products']) && renderSalesInsights()}
      <div className="sales-consolidated-summary sales-reference">
        <section className="ir-summary-panel sales-summary-snapshot">{summaryHeading}
        {!unavailable(['Sales']) && access.overview && (<div className="sales-overview-cards">
{[
  ['net', 'Net Sales', true, DollarSign],
  ['transactions', 'Completed Transactions', false, ShoppingCart],
  ['average', 'Average Net Sale', true, TrendingUp],
  ['items', 'Items Sold', false, Package],
  ['discounts', 'Total Discounts', true, Tags]
].map(([key, label, money, icon]) => <section className={`sales-overview-card sales-metric-${key}`} key={key}>
  <div>{React.createElement(icon, { size: 19, "aria-hidden": true })}<span>{label}</span></div>
  <strong>{money ? formatCurrency(reportData.performance[key]) : formatCount(reportData.performance[key])}</strong>
  {reportData.performanceHasHistory && reportData.previousPerformance[key] !== 0 ? <div className="sales-comparison"><span>vs previous period</span><span className={`sales-change ${reportData.performance[key] >= reportData.previousPerformance[key] ? 'up' : 'down'}`} title={performanceComparison(reportData.performance[key], reportData.previousPerformance[key], true)}>{React.createElement(reportData.performance[key] >= reportData.previousPerformance[key] ? ArrowUp : ArrowDown, { size: 12, 'aria-hidden': true })}{Math.abs((reportData.performance[key] - reportData.previousPerformance[key]) / reportData.previousPerformance[key] * 100).toFixed(1)}%</span></div> : <p>{dateFilter === 'All Time' ? 'All-time total; no comparison period' : performanceComparison(reportData.performance[key], reportData.previousPerformance[key], reportData.performanceHasHistory)}</p>}
</section>)}
</div>)}</section>
        {sectionTabs}
        {sectionTab === 'overview' && (!unavailable(['Sales']) ? <>{access.trend && (<section className="ir-summary-panel sales-summary-panel">
            <div className="sr-panel-header">
              <div>
                <h3>Sales Performance</h3>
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
            <div className="sales-performance-totals">{[
              ['Net Sales', formatCurrency(reportData.performance.net)],
              ['Transactions', formatCount(reportData.performance.transactions)],
              ['Items Sold', formatCount(reportData.performance.items)],
              ['Average Net Sale', formatCurrency(reportData.performance.average)],
            ].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
            {reportData.recentTransactions.length ? <div className="summary-trend-chart">
              <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                <AreaChart data={summaryTrendSeries} margin={{ top: 12, right: 18, bottom: 8, left: 8 }}>
                  <defs>
                    <linearGradient id="summaryTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#efb400" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#efb400" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} minTickGap={36} />
                  <YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Revenue']} />
                  <Area type="monotone" dataKey="revenue" stroke="#efb400" strokeWidth={2} fill="url(#summaryTrendFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div> : <InlineEmptyState title="No sales in this period" message="Choose another period or complete a sale to see the trend." />}
          </section>)}</> : unavailableSection('Sales totals unavailable'))}
        {sectionTab === 'overview' && (!unavailable(['Sales', 'Products']) ?           (access.category && (<div className="sales-reference-categories"><section className="ir-summary-panel sales-summary-panel">
            <div className="sr-panel-header">
              <div>
                <h3>Sales by Category</h3>
                <p>{reportData.categoryData.length > categoryLimit
                  ? `Top ${categoryLimit} of ${reportData.categoryData.length} categories by net sales.`
                  : 'Where recorded sales revenue is coming from.'}</p>
              </div>
              <div className="sales-report-segmented-toggle" role="group" aria-label="Number of categories shown">
                {[5, 10, 15].map((limit) => (
                  <button key={limit} type="button" className={`tab-btn ${categoryLimit === limit ? 'active' : ''}`} onClick={() => setCategoryLimit(limit)} aria-pressed={categoryLimit === limit}>
                    Top {limit}
                  </button>
                ))}
              </div>
            </div>
            {reportData.categoryData.length ? <div className="summary-category-chart">
              <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                <BarChart data={[...reportData.categoryData].sort((a, b) => b.amount - a.amount).slice(0, categoryLimit)} margin={{ top: 12, right: 18, bottom: 8, left: 8 }}>
                  <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                  {/* Names are tilted and shortened when there are many bars or the screen is narrow, so they do not run into each other. */}
                  <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: '#d7e1ec' }} interval={0}
                    {...(Math.min(categoryLimit, reportData.categoryData.length) > 5 || window.innerWidth < 640
                      ? { angle: -35, textAnchor: 'end', height: 72, tick: { fill: '#6b7b93', fontSize: 11 } }
                      : { tick: { fill: '#6b7b93', fontSize: 12 } })}
                    tickFormatter={(name) => (String(name).length > 14 ? `${String(name).slice(0, 13)}…` : name)} />
                  <YAxis width={88} tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} tickFormatter={(value) => formatCurrency(value).replace('.00', '')} />
                  <RechartsTooltip cursor={false} formatter={(value) => [formatCurrency(value), 'Net Sales']} />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} fill="#0754b8" maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div> : <InlineEmptyState title="No category sales in this period" message="Choose another report period to view category totals." />}
          </section><section className="ir-summary-panel sales-top-categories"><h3>Top Categories by Net Sales</h3>{reportData.categoryData.length ? <ol className="sales-reference-ranking">{[...reportData.categoryData].sort((a, b) => b.amount - a.amount).slice(0, 5).map(row => <li key={row.name}><div><div className="sales-ranked-label"><span>{row.name}</span><strong>{formatCurrency(row.amount)}</strong></div><div className="sales-rank-track"><span style={{ width: `${Math.max(0, row.amount) / reportData.categoryData.reduce((max, item) => Math.max(max, item.amount), 1) * 100}%` }} /></div></div></li>)}</ol> : <InlineEmptyState title="No category sales in this period" message="Choose another report period to review categories." />}{reportData.categoryData.length > 0 && (() => { const total = reportData.categoryData.reduce((sum, item) => sum + Math.max(0, item.amount), 0); const top = [...reportData.categoryData].sort((a, b) => b.amount - a.amount).slice(0, 5); const topTotal = top.reduce((sum, item) => sum + Math.max(0, item.amount), 0); return <div className="sales-top-categories-footer"><div><span>Top {top.length} share</span><strong>{total ? Math.round(topTotal / total * 100) : 0}%</strong></div><div><span>All categories</span><strong>{formatCurrency(total)}</strong></div><p>{reportData.categoryData.length > top.length ? `${top.length} of ${reportData.categoryData.length} categories shown; the rest make up ${formatCurrency(total - topTotal)}.` : `All ${reportData.categoryData.length} ${reportData.categoryData.length === 1 ? 'category is' : 'categories are'} shown.`}</p></div>; })()}</section></div>)) : unavailableSection('Category sales unavailable'))}
        {sectionTab === 'transactions' && (!unavailable(['Sales']) &&           (access.transactions && (<section className="ir-summary-panel ir-attention-panel sales-summary-panel sales-report-table-panel sales-reference-transactions">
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
          </section>)))}
        {sectionTab === 'replacements' && (!unavailable(['Replacements', 'Sales']) ? ((access.replacements || access.reasons || access.replacementRecords) && (<section className="sales-summary-group">
          <div className="sr-panel-header replacement-analysis-header"><div><h3>Replacement &amp; Exchange Analysis</h3><p>Items requested for replacement or exchange during the selected period.</p></div><div className="replacement-header-filters"><ReportCatalogFilter label="Type" value={caseType} defaultValue="All" onChange={(value) => { setCaseType(value); setReasonType('All'); setShowAllReplacementRecords(false); }} options={[['All', 'All Types'], ['Replacement', 'Replacement'], ['Exchange', 'Exchange']].map(([value, label]) => ({ value, label }))} /><ReportCatalogFilter label="Status" value={caseStatus} defaultValue="All" onChange={(value) => { setCaseStatus(value); setShowAllReplacementRecords(false); }} options={[['All', 'All Status'], ...['Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled'].map((value) => [value, value])].map(([value, label]) => ({ value, label }))} /></div></div>
          {access.replacements && <div className="sales-replacement-totals">{[
            ['Total Requests', reportData.replacementRecords.length, RotateCcw, 'requests'],
            ['Replacements', reportData.replacementRecords.filter(row => row.caseType === 'Replacement').length, Package, 'replacements'],
            ['Exchanges', reportData.replacementRecords.filter(row => row.caseType === 'Exchange').length, ArrowLeftRight, 'exchanges'],
            ['Units Affected', reportData.replacementRecords.reduce((sum, row) => sum + row.requestedItems.reduce((total, item) => total + Number(item.quantity || 0), 0), 0), Package, 'units'],
          ].map(([label, amount, icon, tone]) => <div key={label} className={tone}>{React.createElement(icon, { size: 21, 'aria-hidden': true })}<div><span>{label}</span><strong>{formatCount(amount)}</strong><small>Selected period and filters</small></div></div>)}</div>}

          {access.reasons && (<section className="ir-summary-panel replacement-reasons-panel">
            <div className="sr-panel-header">
              <div><h3>Replacement & Exchange Reasons</h3><p>{reasonType === 'All' ? 'Recorded reason values from replacement and exchange cases.' : `Recorded reason values from ${reasonType.toLowerCase()} cases only.`}</p></div>
              <div className="sales-report-segmented-toggle" role="group" aria-label="Case type shown in reasons">
                {['All', 'Replacement', 'Exchange'].map((type) => (
                  <button key={type} type="button" className={`tab-btn ${reasonType === type ? 'active' : ''}`} onClick={() => setReasonType(type)} aria-pressed={reasonType === type}>
                    {type === 'All' ? 'All' : `${type}s`}
                  </button>
                ))}
              </div>
            </div>
            {reasonsByType.length ? <div className="replacement-reasons-layout">
              <div className="replacement-reasons-chart" role="img" aria-label={`Reasons across ${reasonType === 'All' ? 'replacement and exchange' : reasonType.toLowerCase()} cases. Counts and percentages of cases are listed in the adjacent legend.`}>
                <ResponsiveContainer debounce={50} width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie {...pieEvents} data={reasonsByType} dataKey="count" nameKey="reason" innerRadius={57} outerRadius={80} startAngle={90} endAngle={-270} strokeWidth={1}>
                      {reasonsByType.map((item, index) => <Cell key={item.reason} fill={REASON_COLORS[index % REASON_COLORS.length]} />)}
                    </Pie>
                    <RechartsTooltip {...pieTooltipProps} formatter={(value, name) => [`${formatCount(value)} ${Number(value) === 1 ? 'case' : 'cases'}`, name]} contentStyle={{ borderRadius: 12, border: '1px solid #dbe4ef', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', maxWidth: 220, whiteSpace: 'normal', overflowWrap: 'anywhere' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="replacement-reasons-total"><strong>{formatCount(reasonRecords.length)}</strong><span>{reasonRecords.length === 1 ? 'Case' : 'Cases'}</span></div>
              </div>
              <div className="replacement-reason-list">
                {reasonsByType.map((item, index) => (
                  <div key={item.reason}><span className="replacement-reason-label"><i aria-hidden="true" style={{ backgroundColor: REASON_COLORS[index % REASON_COLORS.length] }} />{item.reason}</span><strong>{formatCount(item.count)} <span>({item.percentage.toFixed(1)}%)</span></strong></div>
                ))}
                {reasonsByType.reduce((sum, item) => sum + item.count, 0) > reasonRecords.length && <p className="replacement-reasons-note">A case may have multiple reasons. Percentages show the share of cases and may total more than 100%.</p>}
              </div>
            </div> : <SystemState state="empty" compact icon={ClipboardList}
              title={reasonType === 'All' ? 'No replacement reasons in this range' : `No ${reasonType.toLowerCase()} reasons in this range`}
              message={reasonType === 'All' ? 'Choose another report period or reset the type and status filters to find recorded case reasons.' : `No ${reasonType.toLowerCase()} cases match this period and filters. Choose All or another period.`}
              actionLabel={reasonType === 'All' ? undefined : 'Show all cases'} onAction={reasonType === 'All' ? undefined : () => setReasonType('All')} />}
          </section>)}
          {access.reasons && (<section className="ir-summary-panel most-replaced-panel">
            <div className="sr-panel-header"><div><h3>Most Replaced Products</h3><p>Units replaced in this period, compared with units sold in the same period. Rejected and cancelled requests are not counted.</p></div></div>
            {reportData.mostReplaced.length ? <ol className="most-replaced-list">
              {reportData.mostReplaced.map((row, index) => (
                <li key={`${row.sku}-${row.name}`}>
                  <span className="most-replaced-rank">{index + 1}</span>
                  <div className="most-replaced-main"><strong>{row.name}</strong><small>{row.sku || 'No SKU'} · {row.cases} {row.cases === 1 ? 'case' : 'cases'}{row.topReason ? ` · mostly "${row.topReason}"` : ''}</small>{row.supplier && <small className="most-replaced-supplier">Supplier: {row.supplier.name}{row.supplier.likely ? ' (likely)' : ''}{row.supplier.others > 0 ? ` and ${row.supplier.others} other${row.supplier.others === 1 ? '' : 's'}` : ''}</small>}</div>
                  <div className="most-replaced-figures"><strong>{formatCount(row.units)} {row.units === 1 ? 'unit' : 'units'}</strong>
                    <small>{row.rate === null ? 'none sold in this period' : `${row.rate}% of ${formatCount(row.unitsSold)} sold`}</small></div>
                </li>
              ))}
            </ol> : <SystemState state="empty" compact icon={ClipboardList} title="No replaced products in this range" message="Choose another report period or reset the type and status filters to see replaced products." />}
          </section>)}
          {access.replacementRecords && (<details className="sales-summary-details sales-reference-records"><summary>Replacement and exchange records</summary>          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel replacement-records-panel">
            <div className="sr-panel-header"><div><h3>Replacement & Exchange Records</h3><p>Cases synchronized with the replacement workflow.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper">
              <table className="reports-table sales-report-data-table replacement-records-table">
                <thead><tr><th>DATE &amp; TIME</th><th>ORIGINAL TXN</th><th>TYPE</th><th>ORIGINAL PRODUCT</th><th>QTY</th><th>REASON</th><th>REPLACEMENT / EXCHANGE PRODUCT</th><th>STATUS</th><th>DETAILS</th></tr></thead>
                <tbody>
                  {visibleReplacementRecords.length ? visibleReplacementRecords.map((record) => (
                    <tr key={record.id}>
                      <td>{record.dateLabel}</td><td>{record.transactionCode}</td>
                      <td><span className={`sales-case-type ${record.caseType.toLowerCase()}`}>{record.caseType}</span></td>
                      <td><div className="replacement-item-list">{record.requestedItems.map((item, index) => <div key={index}>{item.name}</div>)}</div></td>
                      <td>{formatCount(record.requestedItems.reduce((total, item) => total + Number(item.quantity || 0), 0))}</td>
                      <td>{record.reason}</td>
                      <td><div className="replacement-item-list">{record.issuedItems.length ? record.issuedItems.map((item, index) => <div key={index}><span>{item.name}</span><strong>x{item.quantity}</strong></div>) : 'Not recorded'}</div></td>
                      <td><span className={`status-badge status-${record.status.toLowerCase()}`}>{record.status}</span></td>
                      <td><button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View replacement" aria-label={`View ${record.code}`} onClick={() => setSelectedReplacement(record)}><ViewIcon /></button></td>
                    </tr>
                  )) : <TableStateRow colSpan={9} state="empty" icon={RotateCcw} title="No cases match this view" message="Choose another period or reset the filters. If no cases exist yet, create one in Item Replacements." />}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer recent-transactions-footer">
              <span>Showing {visibleReplacementRecords.length} of {reportData.replacementRecords.length} cases</span>
              {reportData.replacementRecords.length > 5 && <button type="button" onClick={() => setShowAllReplacementRecords((current) => !current)}>{showAllReplacementRecords ? 'Show Less' : 'See More'}</button>}
            </div>
          </section></details>)}
        </section>)) : unavailableSection('Replacement overview unavailable'))}
        {sectionTab === 'cash' && ((access.cash || access.cashRecords) && (<section className="sales-summary-group sales-reference-cash"><h3>Cash overview</h3>
          {cashRead.error && cashRead.hasData && <SystemState state="error" compact title="Cash totals may be out of date" message={cashRead.error} actionLabel="Retry" onAction={cashRead.reload} />}
          {cashRead.loading ? <LoadingSkeleton compact label="Loading cash totals" /> :
            unavailable(['Sales', 'Cash balance', 'Cash adjustments']) || !cashRead.hasData
              ? <SystemState state="error" compact title="Cash overview unavailable" message={cashSummaryError || 'Cash data could not be loaded.'} actionLabel="Retry" onAction={reloadReport} />
              : <>          {access.cash && (<div className="ir-kpi-grid cash-reconciliation-kpis">
            <div className="ir-kpi-card ir-kpi-feature"><div className="ir-kpi-head"><span>Current Cash Balance</span><div className="ir-kpi-icon"><Wallet size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.currentBalance)}</strong><p>All recorded cash activity</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Net Cash Movement</span><div className="ir-kpi-icon"><Clock size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodNetMovement)}</strong><p>Selected-period cash in less cash out</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Sales</span><div className="ir-kpi-icon"><TrendingUp size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong><p>Completed cash payments in this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash In</span><div className="ir-kpi-icon"><DollarSign size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong><p>Manual cash in during this period</p></div>
            <div className="ir-kpi-card"><div className="ir-kpi-head"><span>Cash Out</span><div className="ir-kpi-icon"><TrendingDown size={20} /></div></div><strong>{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong><p>Manual cash out during this period</p></div>
          </div>)}

          {access.cash && (<section className="ir-summary-panel cash-reconciliation-panel">
            <div className="sr-panel-header"><div><h3>Reconciliation Breakdown</h3><p>How the recorded cash position changed during this period.</p></div></div>
            <div className="cash-reconciliation-breakdown">
              <div className="cash-reconciliation-row positive"><span>Cash sales</span><strong>+{formatCurrency(reportData.reconciliationData.periodSalesAdded)}</strong></div><div className="cash-reconciliation-row positive"><span>Manual cash in</span><strong>+{formatCurrency(reportData.reconciliationData.periodCashAdded)}</strong></div><div className="cash-reconciliation-row negative"><span>Manual cash out</span><strong>-{formatCurrency(reportData.reconciliationData.periodCashRemoved)}</strong></div><div className="cash-reconciliation-row net"><span>Net movement</span><strong>{reportData.reconciliationData.periodNetMovement < 0 ? '-' : '+'}{formatCurrency(Math.abs(reportData.reconciliationData.periodNetMovement))}</strong></div>
              <p className="cash-reconciliation-note">Selected-period activity uses the same cash calculation as Payments &amp; Cash. Daily physical counts and discrepancies remain in the operational cash workspace.</p>
            </div>
          </section>)}{access.cashRecords && (<details className="sales-summary-details"><summary>View cash adjustment records</summary>          <section className="ir-summary-panel ir-attention-panel sales-report-table-panel cash-adjustments-panel">
            <div className="sr-panel-header"><div><h3>Cash Adjustment Records</h3><p>Manual cash in and cash out synchronized with Payments &amp; Cash.</p></div></div>
            <div className="reports-table-wrapper sales-report-table-wrapper"><table className="reports-table sales-report-data-table cash-adjustments-table"><thead><tr><th>ADJUSTMENT ID</th><th>TYPE</th><th>AMOUNT</th><th>REASON</th><th>DATE &amp; TIME</th><th>ACTION</th></tr></thead><tbody>
              {visibleCashAdjustments.length ? visibleCashAdjustments.map((adjustment) => <tr key={adjustment.id}><td><strong>{adjustment.code}</strong></td><td><span className={`cash-adjustment-type ${adjustment.type}`}>{adjustment.typeLabel}</span></td><td className={adjustment.type === 'remove' ? 'cash-amount-remove' : 'cash-amount-add'}>{adjustment.type === 'remove' ? '-' : '+'}{formatCurrency(adjustment.amount)}</td><td>{adjustment.reason || 'Not specified'}</td><td>{adjustment.dateLabel}</td><td><button data-view-icon-only="true" type="button" className="sr-icon-btn" title="View adjustment" aria-label={`View ${adjustment.code}`} onClick={() => setSelectedCashAdjustment(adjustment)}><ViewIcon /></button></td></tr>) : <TableStateRow colSpan={6} state="empty" icon={Wallet} title="No cash adjustments in this range" message="Choose another period or record an adjustment in Payments & Cash." />}
            </tbody></table></div>
            <div className="ir-attention-footer recent-transactions-footer"><span>Showing {visibleCashAdjustments.length} of {reportData.reconciliationData.cashAdjustmentRecords.length} cash adjustments</span>{reportData.reconciliationData.cashAdjustmentRecords.length > 5 && <button type="button" onClick={() => setShowAllCashAdjustments((current) => !current)}>{showAllCashAdjustments ? 'Show Less' : 'See More'}</button>}</div>
          </section></details>)}</>}
        </section>))}
        {sectionTab === 'overview' && (!unavailable(['Sales', 'Products']) && (access.highlights && (<section className="ir-summary-panel sales-product-highlights"><div className="sales-highlights-heading"><h3>Product Highlights</h3><span>Top 5 by units sold and net revenue</span></div>
<div className="sales-highlights-grid">{[
  ['Most units sold', [...reportData.productRanking].sort((a,b) => b.unitsSold - a.unitsSold), false],
  ['Highest net revenue', reportData.productRanking, true]
].map(([title, rows, money]) => <section key={title}><h3>{title}</h3>{rows.length ? <ol className="sales-reference-ranking">{rows.slice(0,5).map((row) => <li key={row.sku + row.product}><div><div className="sales-ranked-label"><span>{row.product}<small>{row.category}</small></span><strong>{money ? formatCurrency(row.revenue) : formatCount(row.unitsSold)}</strong></div><div className="sales-rank-track"><span style={{ width: `${Math.max(0, money ? row.revenue : row.unitsSold) / rows.reduce((max, item) => Math.max(max, money ? item.revenue : item.unitsSold), 1) * 100}%` }} /></div></div></li>)}</ol> : <InlineEmptyState title="No product sales in this period" message="Choose another report period to review product performance." />}</section>)}</div>
</section>)))}
        {sectionTab === 'overview' && (!unavailable(['Sales']) && (access.overview || access.category || access.highlights) && <aside className="sales-reference-insights"><Lightbulb size={25} aria-hidden="true" /><div><h3>Sales Insights &amp; Exceptions</h3><ul>
          {access.overview && <li>Net sales reached <strong>{formatCurrency(reportData.performance.net)}</strong> from <strong>{formatCount(reportData.performance.transactions)}</strong> completed transactions, with an average net sale of <strong>{formatCurrency(reportData.performance.average)}</strong>.</li>}
          {access.category && !unavailable(['Products']) && reportData.categoryData.length > 0 && <li><strong>{[...reportData.categoryData].sort((a, b) => b.amount - a.amount)[0].name}</strong> generated the highest category net sales.</li>}
          {access.highlights && !unavailable(['Products']) && reportData.productPerformance.topRevenueProduct && <li><strong>{reportData.productPerformance.topRevenueProduct.product}</strong> was the top product by net revenue.</li>}
          {access.replacements && !unavailable(['Replacements']) && <li><strong>{formatCount(reportData.replacementRecords.length)}</strong> replacement and exchange requests match the selected period and filters.</li>}
        </ul></div></aside>)}
      </div>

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

      {access.replacementRecords && selectedReplacement && (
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
                          <span>{entry.actor || 'System'} - {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Date not recorded'}</span>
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

      {access.transactions && selectedTransaction && (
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
                      <span>{quantity} x {formatCurrency(price)}{item.sku ? ` - ${item.sku}` : ''}</span>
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

      {access.cashRecords && selectedCashAdjustment && (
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

      {access.insights && forecastData && selectedInsight && <ProductInsightDialog
        insight={selectedInsight} product={products.find(product => product._id === selectedInsight.productId || (selectedInsight.sku && product.sku === selectedInsight.sku))} type="sales"
        days={forecastData?.forecastDays || forecastHorizon} priority={getSalesInsightPriority(selectedInsight)}
        canExport={access.export} navigate={navigate} onClose={() => setSelectedInsight(null)}
      />}


    </div>
  );
};

export default SalesReport;
