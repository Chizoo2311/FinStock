import ReportPeriodSelect from '../../../components/ReportPeriodSelect';
import ViewIcon from '../../../components/ViewIcon';
import PurchaseOrderReportDialog from '../../../components/PurchaseOrderReportDialog';
import useOutsidePieTooltip from '../../../hooks/useOutsidePieTooltip';
import useInsightScrollLock from '../../../hooks/useInsightScrollLock';
import InsightSummary from '../../../components/InsightSummary';
import InsightStockProjection from '../../../components/InsightStockProjection';
import { useUrlTab } from '../../../hooks/useUrlTab';
import { insightNextStep, runInsightNextStep } from '../../../utils/insightNextStep.mjs';
// src/pages/owner/Inventory/InventoryReports.jsx
import React, { useEffect, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  DollarSign,
  TrendingDown,
  BarChart3,
  Clock,
  TrendingUp,
  Upload,
  ChevronDown,
  Search,
  AlertCircle,
  FileText,
  Download,
  Lightbulb,
  Activity,
  Check,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Wallet,
  ClipboardList,
  Truck,
  SlidersHorizontal
} from 'lucide-react';
import '../CSS/Inventoryreports.css';
import '../CSS/CompactReports.css';
import { inventoryReportAPI, insightsAPI } from '../../../services/api';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { InlineEmptyState, InsightLoader, LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { getErrorMessage } from '../../../utils/errorMessages';
import { useInsightAction } from '../../../hooks/useInsightAction';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { csvRows } from '../../../utils/csvExport';

const InventoryInsightTooltip = ({ active, payload, label, valueFormatter }) => {
  if (!active || !payload || !payload.length) return null;
  const value = Number(payload[0].value || 0);
  return (
    <div className="dashboard-tooltip weekly-tooltip inventory-insight-tooltip">
      <div className="dashboard-tooltip-title">{label}</div>
      <div className="dashboard-tooltip-row orange">{valueFormatter(value)}</div>
    </div>
  );
};

const StockDistributionTooltip = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="dashboard-tooltip weekly-tooltip inventory-insight-tooltip">
      <div className="dashboard-tooltip-title">{item.status}</div>
      <div className="dashboard-tooltip-row orange">{item.percentage}%</div>
    </div>
  );
};

const MovementTrendTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="dashboard-tooltip weekly-tooltip inventory-insight-tooltip">
      <div className="dashboard-tooltip-title">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="dashboard-tooltip-row" style={{ color: entry.color }}>
          {entry.name}: {Number(entry.value || 0).toLocaleString()}
        </div>
      ))}
    </div>
  );
};

const InventoryReports = ({ setHeaderActions }) => {
  const navigate = useNavigate();
  const [stockFilters, setStockFilters] = useState({ search: '', category: '', supplier: '', status: '' });
  const [stockAttention, setStockAttention] = useState('all');
  const [stockDrill, setStockDrill] = useState(null);
  const [stockLimit, setStockLimit] = useState(10);
  const [activeTab, setActiveTab] = useUrlTab('summary', ['summary', 'stockStatus', 'stockMovement', 'procurement', 'inventoryValue']);
  const [selectedCategory, _setSelectedCategory] = useState('all');
  const [_isCategoryMenuOpen, _setIsCategoryMenuOpen] = useState(false);
  const [openReportFilter, setOpenReportFilter] = useState(null);
  useEffect(() => {
    if (!openReportFilter) return;
    const closeOutside = (event) => {
      if (!event.target.closest('.reports-filter-dropdown')) setOpenReportFilter(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenReportFilter(null);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openReportFilter]);
  const [lowStockSearchTerm, _setLowStockSearchTerm] = useState('');
  const [movementSearchTerm, setMovementSearchTerm] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const [poFilters, setPoFilters] = useState({ poSearch: '', poSupplier: '', poReceiving: '', poPayment: '' });
  const [poLimit, setPoLimit] = useState(5);
  const [poOutstandingView, setPoOutstandingView] = useUrlTab('delayed', ['delayed', 'outstanding'], 'poView');
  const [movementCategory, setMovementCategory] = useState('');
  const [movementSupplier, setMovementSupplier] = useState('');
  const [customDates, setCustomDates] = useState({ start: '', end: '' });
  const [appliedDates, setAppliedDates] = useState({});
  const [dateFilter, setDateFilter] = useState('All Time');
  const [insightHorizon, setInsightHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const { processing: forecastLoading, cooldown: insightCooldown, run: runForecast } = useInsightAction();
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  const { pieEvents, tooltipProps: pieTooltipProps } = useOutsidePieTooltip();
  useInsightScrollLock(Boolean(selectedInsight));
  const [insightVisibleCount, setInsightVisibleCount] = useState(10);
  const [insightPriorityFilter, setInsightPriorityFilterValue] = useState('all');
  const setInsightPriorityFilter = (value) => { setInsightPriorityFilterValue(value); setInsightVisibleCount(10); };
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [attentionVisibleCount, setAttentionVisibleCount] = useState(10);
  const [categoryVisibleCount, setCategoryVisibleCount] = useState(5);
  const [valueCategoryVisibleCount, setValueCategoryVisibleCount] = useState(5);
  const [valueProductVisibleCount, setValueProductVisibleCount] = useState(10);
  const [fastestVisibleCount, setFastestVisibleCount] = useState(5);
  const [noMovementVisibleCount, setNoMovementVisibleCount] = useState(5);
  const [lowMovementVisibleCount, setLowMovementVisibleCount] = useState(5);
  const [logVisibleCount, setLogVisibleCount] = useState(5);
  const [selectedMovement, setSelectedMovement] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const renderReportDropdown = ({ id, value, defaultLabel, options, onChange, ariaLabel }) => {
    const selected = options.find((option) => option.value === value);
    const isOpen = openReportFilter === id;
    const currentLabel = selected?.label || defaultLabel;

    return (
      <div className={`reports-filter-dropdown ${isOpen ? 'open' : ''}`}>
        <button
          type="button"
          className={`reports-filter-btn ${value ? 'active' : ''}`}
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          onClick={() => setOpenReportFilter((current) => (current === id ? null : id))}
        >
          <span>{currentLabel}</span>
          <ChevronDown size={16} />
        </button>
        {isOpen && (
          <div className="reports-filter-menu">
            {[{ value: '', label: defaultLabel }, ...options].map((option) => {
              const active = value === option.value;
              return (
                <button
                  key={`${id}-${option.value || 'all'}`}
                  type="button"
                  className={`reports-filter-item ${active ? 'active' : ''}`}
                  onClick={() => {
                    onChange(option.value);
                    setOpenReportFilter(null);
                  }}
                >
                  {active && <Check size={14} />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };
  const [insightChartWidths, setInsightChartWidths] = useState({ demand: 0, sales: 0 });
  const demandChartRef = useRef(null);
  const salesChartRef = useRef(null);
  const reportRead = useCachedQuery('inventory-report', { dateFilter, ...appliedDates, ...poFilters }, () => inventoryReportAPI.getReport({ dateFilter, ...appliedDates, ...poFilters }), { fallback: {
    summary: {
      totalInventoryValue: 0,
      totalSkus: 0,
      lowStockItems: 0,
      categories: 0
    },
    insights: [],
    insightItems: [],
    lowStockItems: [],
    supplierData: [],
    categoryValueData: [],
    stockDistribution: [],
    movementHistory: []
  } });
  const reportData = reportRead.data;
  const isLoading = reportRead.loading;
  const loadError = reportRead.error;

  useEffect(() => {
    if (!selectedInsight) return undefined;

    let frameId = 0;
    let observer = null;

    const measureCharts = () => {
      const demandWidth = demandChartRef.current?.clientWidth || 0;
      const salesWidth = salesChartRef.current?.clientWidth || 0;
      setInsightChartWidths({
        demand: demandWidth,
        sales: salesWidth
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

  const formatCurrency = (value) => `\u20B1${Number(value || 0).toLocaleString()}`;

  const formatMovementDate = (value) => {
    if (!value) return 'N/A';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  };

  const getMovementReferenceLabel = (movement) => {
    const existingReference = String(movement?.reference || movement?.referenceLabel || '').trim();
    if (existingReference) return existingReference;

    const normalizedType = String(movement?.type || movement?.movementType || '').trim().toLowerCase();
    const prefix = normalizedType === 'stock in'
      ? 'SI'
      : normalizedType === 'adjustment'
        ? 'ADJ'
        : 'SO';
    const parsedDate = movement?.date ? new Date(movement.date) : null;
    const dateStamp = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? `${parsedDate.getFullYear()}${String(parsedDate.getMonth() + 1).padStart(2, '0')}${String(parsedDate.getDate()).padStart(2, '0')}`
      : '00000000';
    const suffixSource = String(
      movement?._id ||
      movement?.id ||
      movement?.productId ||
      movement?.code ||
      movement?.sku ||
      movement?.product ||
      '000000'
    ).replace(/[^a-zA-Z0-9]/g, '');
    const suffix = (suffixSource.slice(-6) || '000000').toUpperCase();

    return `${prefix}-${dateStamp}-${suffix}`;
  };

  const getTrendSeries = (item) => {
    const length = Number(insightHorizon) || 7;
    const existingTrend = Array.isArray(item?.trend) ? item.trend : [];
    if (existingTrend.length >= length) return existingTrend.slice(0, length);

    return Array.from({ length }, (_, idx) => {
      const drift = item?.demandLevel === 'High' ? 0.8 : item?.demandLevel === 'Low' ? -0.2 : 0.35;
      const wave = Math.sin((idx / Math.max(length - 1, 1)) * Math.PI * 2) * 2;
      const base = Number(item?.probability || 50);
      const value = Math.max(1, Math.min(99, Math.round(base + (idx - length / 2) * drift + wave)));
      return value;
    });
  };

  const _getTrendBarClass = (value) => {
    if (value >= 80) return 'critical';
    if (value >= 60) return 'elevated';
    return 'stable';
  };

  const _getTrendTooltipText = (value, index) => {
    const safeValue = Math.round(Number(value) || 0);
    const band = safeValue >= 80
      ? 'Critical risk'
      : safeValue >= 60
        ? 'Elevated risk'
        : 'Stable to lower risk';
    return `Day ${index + 1}: ${safeValue}% - ${band}`;
  };

  const parseNumericQuantity = (raw) => {
    const value = Number(String(raw ?? 0).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(value) ? value : 0;
  };

  const getInsightRecommendation = (item) => {
    const raw = String(item?.recommendation || 'No recommendation available.').trim();
    const firstSentence = (raw.match(/.*?[.!?](?:\s|$)/)?.[0] || raw).trim();
    const base = firstSentence.replace(/[.!?]+$/, '');

    if (String(item?.volatilityTag || 'stable') !== 'seasonal_volatile') {
      return `${base}.`;
    }

    if (base.toLowerCase().includes('volatile')) {
      return `${base}.`;
    }

    return `${base}, and review more frequently with smaller, staggered purchase orders.`;
  };

  const getVolatilityLevel = (score) => {
    const safeScore = Math.max(0, Math.round(Number(score) || 0));
    if (safeScore >= 151) return 'High Volatility';
    if (safeScore >= 76) return 'Moderate Volatility';
    return 'Low Volatility';
  };

  const getRecentSalesHistory = (item, days = 14) => {
    const horizon = Math.max(7, Number(days) || 14);
    const points = [];
    const movementHistory = Array.isArray(reportData?.movementHistory) ? reportData.movementHistory : [];
    const sku = String(item?.sku || '').toLowerCase();
    const productName = String(item?.productName || item?.name || '').toLowerCase();
    const daily = new Map();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = horizon - 1; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      daily.set(key, 0);
    }

    movementHistory.forEach((movement) => {
      const movementDate = movement?.date ? new Date(movement.date) : null;
      if (!movementDate || Number.isNaN(movementDate.getTime())) return;
      movementDate.setHours(0, 0, 0, 0);
      const key = movementDate.toISOString().slice(0, 10);
      if (!daily.has(key)) return;

      const movementSku = String(movement?.code || '').toLowerCase();
      const movementProduct = String(movement?.product || '').toLowerCase();
      const skuMatches = sku && movementSku === sku;
      const productMatches = productName && movementProduct === productName;
      if (!skuMatches && !productMatches) return;

      const type = String(movement?.type || '').toLowerCase();
      if (type === 'stock in') return;

      const quantity = Math.abs(parseNumericQuantity(movement?.quantity));
      daily.set(key, Number(daily.get(key) || 0) + quantity);
    });

    daily.forEach((value, key) => {
      const date = new Date(key);
      points.push({
        key,
        label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: Math.round(value)
      });
    });

    return points;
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


  const downloadForecastReport = () => {
    const items = forecastData?.items || [];
    if (!items.length) return;
    const headers = [
      'Product',
      'SKU',
      'Unit',
      'Current Stock',
      'Reorder Level',
      'Forecast Demand',
      'Probability',
      'Demand Level',
      'Urgency',
      'Suggested Reorder Qty',
      'Recommendation'
    ];
    const rows = items.map((item) => ([
      item.productName,
      item.sku || '',
      item.unit || 'unit',
      item.currentStock ?? 0,
      item.reorderLevel ?? 0,
      item.forecastDemand ?? 0,
      item.probability ?? 0,
      item.demandLevel || 'Moderate',
      item.urgencyLabel || 'Monitor',
      item.suggestedReorderQty ?? 0,
      item.recommendation || ''
    ]));
    const csv = csvRows([headers, ...rows]);
    const horizon = forecastData?.forecastDays || insightHorizon || '7';
    downloadTextFile(`inventory-insights-${horizon}d.csv`, csv, 'text/csv;charset=utf-8;');
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <div className="sales-header-actions inventory-report-header-actions">
      <div className="inventory-report-period">
        <ReportPeriodSelect label="Inventory report period" value={dateFilter}
          options={['All Time', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days', 'This Year', 'Custom']}
          onChange={value => { setDateFilter(value); setAppliedDates({}); }} />
      </div>
      {dateFilter === 'Custom' && <div className="inventory-report-period">
        <label>From <input type="date" value={customDates.start} onChange={(event) => setCustomDates((dates) => ({ ...dates, start: event.target.value }))} /></label>
        <label>To <input type="date" value={customDates.end} onChange={(event) => setCustomDates((dates) => ({ ...dates, end: event.target.value }))} /></label>
        <button disabled={!customDates.start || !customDates.end || customDates.start > customDates.end} onClick={() => setAppliedDates({ ...customDates })}>Apply dates</button>
        <span>{appliedDates.start ? `${appliedDates.start} to ${appliedDates.end}` : 'Choose dates and apply. Showing last 30 days until applied.'}</span>
      </div>}

        <button
          className="export-report-btn owner-export-icon-btn"
          type="button"
          onClick={downloadForecastReport}
          aria-label="Export inventory report"
          title="Export inventory report"
        >
          <Upload size={18} />
        </button>
      </div>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, forecastData, insightHorizon, dateFilter, customDates, appliedDates]);

  const normalizeForecast = (forecast) => {
    if (!forecast) return null;
    if (forecast.groups) return forecast;
    const items = Array.isArray(forecast.items) ? forecast.items : [];
    const groups = {
      highDemandStockoutRisk: [],
      mediumDemandMonitor: [],
      lowDemandStable: []
    };
    items.forEach((item) => {
      const demandLevel = String(item?.demandLevel || '').toLowerCase();
      if (demandLevel === 'high') groups.highDemandStockoutRisk.push(item);
      else if (demandLevel === 'low') groups.lowDemandStable.push(item);
      else groups.mediumDemandMonitor.push(item);
    });
    return { ...forecast, groups };
  };

  const normalizeText = (value) => String(value ?? '').toLowerCase();

  const getCatalogSnapshot = (item) => {
    const lookupSku = normalizeText(item?.sku);
    const lookupId = normalizeText(item?.catalogProductId || item?.productId);
    const sourceItems = Array.isArray(reportData?.insightItems) ? reportData.insightItems : [];

    return sourceItems.find((entry) => {
      const entrySku = normalizeText(entry?.sku);
      const entryId = normalizeText(entry?.catalogProductId || entry?.productId);
      return (lookupSku && entrySku === lookupSku) || (lookupId && entryId === lookupId);
    }) || null;
  };

  const movementTypeOptions = [
    { value: 'all', label: 'All Types' },
    { value: 'stock-in', label: 'Stock In' },
    { value: 'stock-out', label: 'Stock Out' },
    { value: 'adjustment', label: 'Adjustment' }
  ];

  const _filteredLowStockItems = reportData.lowStockItems.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (!lowStockSearchTerm) return true;
    const query = normalizeText(lowStockSearchTerm);
    return (
      normalizeText(item.name).includes(query) ||
      normalizeText(item.sku).includes(query) ||
      normalizeText(item.category).includes(query)
    );
  });

  const _categoryOptions = Array.from(
    new Set(
      (reportData.lowStockItems || [])
        .map((item) => item.category)
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const filteredMovementHistory = reportData.movementHistory.filter((movement) => {
    if (movementCategory && movement.category !== movementCategory) return false;
    if (movementSupplier && movement.supplier !== movementSupplier) return false;
    if (movementTypeFilter !== 'all') {
      const normalizedType = normalizeText(movement.type);
      if (movementTypeFilter === 'stock-in' && normalizedType !== 'stock in') return false;
      if (movementTypeFilter === 'stock-out' && normalizedType !== 'stock out') return false;
      if (movementTypeFilter === 'adjustment' && normalizedType !== 'adjustment') return false;
    }
    if (!movementSearchTerm) return true;
    const query = normalizeText(movementSearchTerm);
    return (
      normalizeText(movement.product).includes(query) ||
      normalizeText(movement.code).includes(query) ||
      normalizeText(movement.type).includes(query) ||
      normalizeText(movement.reference).includes(query) ||
      normalizeText(movement.performedBy).includes(query) || normalizeText(movement.reason).includes(query) || normalizeText(movement.source).includes(query)
    );
  });

  const forecastOptions = [
    { value: '7', label: '7 Day Horizon' },
    { value: '14', label: '14 Day Horizon' },
    { value: '30', label: '30 Day Horizon' }
  ];
  const selectedForecastLabel =
    forecastOptions.find((option) => option.value === insightHorizon)?.label || '7-day horizon';
  const hasSelectedForecast = Boolean(insightHorizon);
  const inventoryItems = Array.isArray(reportData?.insightItems) ? reportData.insightItems : [];
  const reportMovementHistory = Array.isArray(reportData?.movementHistory) ? reportData.movementHistory : [];
  const generatedInsightItems = Array.isArray(forecastData?.items) ? forecastData.items : [];
  const getInsightPriority = (item) => {
    const probability = Number(item?.probability || 0);
    const demandLevel = String(item?.demandLevel || '').toLowerCase();
    const currentStock = Number(item?.currentStock ?? item?.currentQty ?? 0);
    const reorderLevel = Number(item?.reorderLevel ?? 0);

    if (currentStock <= 0 || probability >= 80 || demandLevel === 'high') {
      return { key: 'critical', label: 'Critical', tone: 'danger' };
    }
    if (probability >= 60 || currentStock <= reorderLevel) {
      return { key: 'warning', label: 'Warning', tone: 'warning' };
    }
    if (demandLevel === 'low' || probability <= 35) {
      return { key: 'stable', label: 'Stable', tone: 'stable' };
    }
    return { key: 'opportunity', label: 'Opportunity', tone: 'opportunity' };
  };
  const insightDashboardRows = generatedInsightItems
    .map((item) => {
      const priority = getInsightPriority(item);
      const currentStock = Math.max(0, Number(item?.currentStock ?? item?.currentQty ?? 0));
      const reorderLevel = Math.max(0, Number(item?.reorderLevel ?? 0));
      const probability = Math.round(Number(item?.probability || 0));
      const recommendation = getInsightRecommendation(item);
      const summary = item?.subtitle || `${item?.demandLevel || 'Moderate'} demand with ${probability}% stockout risk`;

      return {
        ...item,
        currentStock,
        reorderLevel,
        probability,
        recommendation,
        insightSummary: summary,
        priority
      };
    })
    .sort((a, b) => {
      const order = { critical: 0, warning: 1, opportunity: 2, stable: 3 };
      if (order[a.priority.key] !== order[b.priority.key]) return order[a.priority.key] - order[b.priority.key];
      return Number(b.probability || 0) - Number(a.probability || 0);
    });
  const filteredInsightRows = insightPriorityFilter === 'all'
    ? insightDashboardRows
    : insightDashboardRows.filter((item) => item.priority.key === insightPriorityFilter);
  const insightCounts = insightDashboardRows.reduce((counts, item) => {
    counts[item.priority.key] = (counts[item.priority.key] || 0) + 1;
    return counts;
  }, { all: insightDashboardRows.length, critical: 0, warning: 0, opportunity: 0, stable: 0 });
  const topInsightOpportunity = insightDashboardRows.find((item) => item.priority.key === 'opportunity')
    || insightDashboardRows[0]
    || null;
  const totalSuggestedReorder = insightDashboardRows.reduce((sum, item) => (
    sum + Math.max(0, Number(item.suggestedReorderQty || item.forecastDemand || 0))
  ), 0);
  const maxRiskBucketCount = Math.max(1, insightCounts.critical, insightCounts.warning, insightCounts.opportunity, insightCounts.stable);
  const insightRiskBuckets = [
    { key: 'critical', label: 'Critical', count: insightCounts.critical, tone: 'danger' },
    { key: 'warning', label: 'Warning', count: insightCounts.warning, tone: 'warning' },
    { key: 'opportunity', label: 'Opportunity', count: insightCounts.opportunity, tone: 'opportunity' },
    { key: 'stable', label: 'Stable', count: insightCounts.stable, tone: 'stable' }
  ];
  const insightFilterOptions = [
    { key: 'all', label: 'All', count: insightCounts.all },
    ...insightRiskBuckets
  ];
  const totalUnitsInStock = inventoryItems.reduce((sum, item) => (
    sum + Math.max(0, Number(item.currentQty || item.currentStock || 0))
  ), 0);

  const getInventoryStatus = (item) => {
    const currentStock = Math.max(0, Number(item?.currentQty ?? item?.currentStock ?? 0));
    const minimumLevel = Math.max(0, Number(item?.reorderLevel ?? 0));

    if (currentStock === 0) return { label: 'Out of Stock', tone: 'out' };
    if (currentStock <= minimumLevel) return { label: 'Low Stock', tone: 'low' };
    return { label: 'Sufficient', tone: 'good' };
  };

  const stockStatusCounts = inventoryItems.reduce((counts, item) => {
    const { tone } = getInventoryStatus(item);
    return {
      ...counts,
      [tone]: counts[tone] + 1
    };
  }, { good: 0, low: 0, out: 0 });

  const stockHealthData = [
    { status: 'Sufficient', count: stockStatusCounts.good, percentage: inventoryItems.length ? Math.round((stockStatusCounts.good / inventoryItems.length) * 100) : 0, color: '#00A859' },
    { status: 'Low Stock', count: stockStatusCounts.low, percentage: inventoryItems.length ? Math.round((stockStatusCounts.low / inventoryItems.length) * 100) : 0, color: '#E69800' },
    { status: 'Out of Stock', count: stockStatusCounts.out, percentage: inventoryItems.length ? Math.round((stockStatusCounts.out / inventoryItems.length) * 100) : 0, color: '#E50012' }
  ].filter((item) => item.count > 0);

  const inventoryByCategoryData = Array.from(
    inventoryItems.reduce((totals, item) => {
      const category = item.category || 'Uncategorized';
      const currentStock = Math.max(0, Number(item.currentQty || item.currentStock || 0));
      totals.set(category, (totals.get(category) || 0) + currentStock);
      return totals;
    }, new Map())
  )
    .map(([category, quantity]) => ({ category, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  const attentionItems = inventoryItems
    .map((item) => {
      const currentStock = Math.max(0, Number(item.currentQty || item.currentStock || 0));
      const minimumLevel = Math.max(0, Number(item.reorderLevel || 0));
      const maximumLevel = Math.max(0, Number(item.maxStock || item.reorderQuantity || 0));
      const unitCost = Number(item.cost || 0);
      const status = getInventoryStatus(item);
      const pendingPurchaseOrderQty = Math.max(0, Number(item.pendingPurchaseOrderQty || 0));
      const pendingPurchaseOrderCount = Math.max(0, Number(item.pendingPurchaseOrderCount || 0));

      return {
        ...item,
        currentStock,
        minimumLevel,
        maximumLevel,
        unitCost,
        pendingPurchaseOrderQty,
        pendingPurchaseOrderCount,
        inventoryValue: currentStock * unitCost,
        statusLabel: status.label,
        statusTone: status.tone
      };
    })
    .filter((item) => item.currentStock <= item.minimumLevel)
    .sort((a, b) => {
      if (a.statusTone !== b.statusTone) return a.statusTone === 'out' ? -1 : 1;
      if (a.currentStock !== b.currentStock) return a.currentStock - b.currentStock;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

  const getProductActionReason = (product) => {
    if (!product) return 'No selected product.';
    const currentStock = Math.max(0, Number(product.currentStock || 0));
    const minimumLevel = Math.max(0, Number(product.minimumLevel || 0));
    if (currentStock <= 0) return 'This product is out of stock and cannot fulfill new demand until stock is received or adjusted.';
    if (currentStock <= minimumLevel) return `Current stock is at or below the reorder level by ${Math.max(0, minimumLevel - currentStock).toLocaleString()} unit${Math.max(0, minimumLevel - currentStock) === 1 ? '' : 's'}.`;
    if (typeof product.idleDays === 'number') return 'This product has limited recent movement in the selected report window.';
    return 'This product is included for review based on the selected report context.';
  };

  const getSuggestedReorderQuantity = (product) => {
    if (!product) return 0;
    const currentStock = Math.max(0, Number(product.currentStock || 0));
    const minimumLevel = Math.max(0, Number(product.minimumLevel || 0));
    const maximumLevel = Math.max(0, Number(product.maximumLevel || 0));
    const targetLevel = maximumLevel > minimumLevel ? maximumLevel : minimumLevel;
    return Math.max(1, targetLevel - currentStock);
  };

  const getRecentMovementForProduct = (product) => {
    if (!product) return null;
    const keys = [product.sku, product.catalogProductId, product.productId, product.name].filter(Boolean).map((value) => String(value).trim().toLowerCase());
    return reportMovementHistory.find((movement) => keys.some((key) => (
      String(movement.code || '').trim().toLowerCase() === key
      || String(movement.product || '').trim().toLowerCase() === key
    ))) || null;
  };

  const handleCreatePOForProduct = (product) => {
    if (!product) return;
    navigate('/owner/inventory/supply-procurement', {
      state: {
        createPurchaseOrder: {
          requestKey: `${product.productId || product.catalogProductId || product.sku || product.name}-${Date.now()}`,
          productId: product.productId || product.catalogProductId,
          quantity: getSuggestedReorderQuantity(product)
        }
      }
    });
  };

  const handleAdjustStockForProduct = (product) => {
    navigate('/owner/inventory/stock-management', { state: { quickAction: 'stock-adjustment', productId: product?.productId || product?.catalogProductId || null } });
  };

  const movementTypeLabel = movementTypeOptions.find((option) => option.value === movementTypeFilter)?.label || 'All Types';
  const movementPeriod = reportData?.reportPeriod;
  const movementDateWindow = movementPeriod ? Math.max(1, Math.round((new Date(movementPeriod.endKey) - new Date(movementPeriod.startKey)) / 86400000) + 1) : 0;
  const normalizedMovementRecords = filteredMovementHistory.map((movement, index) => {
    const quantityValue = Math.abs(parseNumericQuantity(movement?.quantity));
    const parsedDate = movement?.date ? new Date(movement.date) : null;
    const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const productName = String(movement?.product || 'Unknown Product').trim() || 'Unknown Product';
    const sku = String(movement?.code || '').trim();
    const movementType = String(movement?.type || '').trim();
    const movementKey = String(movement?.id || `${productName}-${sku}-${movement?.date || index}-${movementType}`);

    return {
      ...movement,
      id: movementKey,
      quantityValue,
      dateObject: validDate,
      dateKey: movement.dateKey || (validDate ? validDate.toISOString().slice(0, 10) : ''),
      productName,
      sku,
      movementType
    };
  });

  const filteredNormalizedMovementRecords = normalizedMovementRecords;

  const movementSummary = filteredNormalizedMovementRecords.reduce((summary, movement) => {
    const normalizedType = normalizeText(movement.movementType);
    const quantityValue = Math.abs(Number(movement.quantityValue || 0));

    if (normalizedType === 'stock in') {
      summary.stockInUnits += quantityValue;
      summary.stockInCount += 1;
    } else if (normalizedType === 'stock out') {
      summary.stockOutUnits += quantityValue;
      summary.stockOutCount += 1;
    } else if (normalizedType === 'adjustment') {
      summary.adjustmentUnits += quantityValue;
      summary.adjustmentCount += 1;
    }

    summary.activeProductKeys.add(movement.productId || `${normalizeText(movement.productName)}|${normalizeText(movement.sku)}`);
    return summary;
  }, {
    stockInUnits: 0,
    stockOutUnits: 0,
    adjustmentUnits: 0,
    stockInCount: 0,
    stockOutCount: 0,
    adjustmentCount: 0,
    activeProductKeys: new Set()
  });

  const movementDateBuckets = new Map();
  const movementChartDates = dateFilter === 'All Time' || movementDateWindow > 366
    ? [...new Set(filteredNormalizedMovementRecords.map((movement) => movement.dateKey).filter(Boolean))].sort()
    : Array.from({ length: movementDateWindow }, (_, index) => {
      const date = new Date(`${movementPeriod.startKey}T12:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      return date.toISOString().slice(0, 10);
    });
  movementChartDates.forEach((key) => {
    const date = new Date(`${key}T12:00:00`);
    movementDateBuckets.set(key, {
      key,
      label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }),
      stockIn: 0, stockOut: 0, adjustment: 0
    });
  });

  filteredNormalizedMovementRecords.forEach((movement) => {
    if (!movement.dateKey || !movementDateBuckets.has(movement.dateKey)) return;
    const bucket = movementDateBuckets.get(movement.dateKey);
    const normalizedType = normalizeText(movement.movementType);
    if (normalizedType === 'stock in') bucket.stockIn += movement.quantityValue;
    if (normalizedType === 'stock out') bucket.stockOut += movement.quantityValue;
    if (normalizedType === 'adjustment') bucket.adjustment += movement.quantityValue;
  });

  const movementTrendData = Array.from(movementDateBuckets.values());
  const movementTrendPeak = Math.max(
    0,
    ...movementTrendData.map((entry) => entry.stockIn + entry.stockOut + entry.adjustment)
  );

  const productMovementMap = filteredNormalizedMovementRecords.reduce((groups, movement) => {
    const groupKey = movement.productId || `${normalizeText(movement.productName)}|${normalizeText(movement.sku)}`;
    const current = groups.get(groupKey) || {
      key: groupKey,
      product: movement.productName,
      sku: movement.sku || 'N/A',
      category: inventoryItems.find((item) => (
        normalizeText(item?.name) === normalizeText(movement.productName)
        || (movement.sku && normalizeText(item?.sku) === normalizeText(movement.sku))
      ))?.category || 'Uncategorized',
      stockIn: 0,
      stockOut: 0,
      adjustment: 0,
      total: 0,
      recordCount: 0,
      lastMovementDate: null,
      onHand: Number(
        inventoryItems.find((item) => (
          normalizeText(item?.name) === normalizeText(movement.productName)
          || (movement.sku && normalizeText(item?.sku) === normalizeText(movement.sku))
        ))?.currentQty
        ?? inventoryItems.find((item) => (
          normalizeText(item?.name) === normalizeText(movement.productName)
          || (movement.sku && normalizeText(item?.sku) === normalizeText(movement.sku))
        ))?.currentStock
        ?? 0
      )
    };

    const normalizedType = normalizeText(movement.movementType);
    if (normalizedType === 'stock in') current.stockIn += movement.quantityValue;
    if (normalizedType === 'stock out') current.stockOut += movement.quantityValue;
    if (normalizedType === 'adjustment') current.adjustment += movement.quantityValue;
    current.recordCount += 1;
    if (normalizedType !== 'adjustment') current.total += movement.quantityValue;

    if (!current.lastMovementDate || (movement.dateObject && movement.dateObject > current.lastMovementDate)) {
      current.lastMovementDate = movement.dateObject;
    }

    groups.set(groupKey, current);
    return groups;
  }, new Map());

  const rankedMovementProducts = Array.from(productMovementMap.values()).filter((item) => item.stockOut > 0)
    .sort((a, b) => {
      if (b.stockOut !== a.stockOut) return b.stockOut - a.stockOut;
      return a.product.localeCompare(b.product);
    });

  const allInventoryMovementRows = inventoryItems.filter((item) => (!movementCategory || item.category === movementCategory) && (!movementSupplier || item.supplier === movementSupplier) && (!movementSearchTerm || [item.name, item.sku].some((value) => normalizeText(value).includes(normalizeText(movementSearchTerm))))).map((item) => {
    const lookupKey = item.productId || `${normalizeText(item?.name)}|${normalizeText(item?.sku)}`;
    const movementRow = productMovementMap.get(lookupKey);
    const currentStock = Math.max(0, Number(item?.currentQty ?? item?.currentStock ?? 0));
    const lastMovementDate = item.lastMovementDate || null;
    const idleDays = item.daysSinceLastMovement ?? null;

    return {
      ...item,
      key: lookupKey,
      recordCount: movementRow?.recordCount || 0,
      product: item?.name || 'Unnamed Product',
      sku: item?.sku || 'N/A',
      category: item?.category || 'Uncategorized',
      onHand: currentStock,
      stockIn: movementRow?.stockIn || 0,
      stockOut: movementRow?.stockOut || 0,
      adjustment: movementRow?.adjustment || 0,
      total: movementRow?.total || 0,
      idleDays,
      lastMovementDate
    };
  });

  const noMovementProducts = allInventoryMovementRows
    .filter((item) => item.recordCount === 0)
    .sort((a, b) => {
      if (b.idleDays !== a.idleDays) return b.idleDays - a.idleDays;
      if (b.onHand !== a.onHand) return b.onHand - a.onHand;
      return a.product.localeCompare(b.product);
    });
  const lowMovementProducts = allInventoryMovementRows
    .filter((item) => item.recordCount > 0 && item.recordCount <= 3)
    .sort((a, b) => {
      if (a.recordCount !== b.recordCount) return a.recordCount - b.recordCount;
      if (b.idleDays !== a.idleDays) return b.idleDays - a.idleDays;
      return a.product.localeCompare(b.product);
    });

  const inventoryValueProducts = inventoryItems
    .map((item) => {
      const currentStock = Math.max(0, Number(item.currentQty ?? item.currentStock ?? 0));
      const unitCost = Math.max(0, Number(item.cost ?? 0));
      const minimumLevel = Math.max(0, Number(item.reorderLevel ?? 0));
      const maximumLevel = Math.max(0, Number(item.maxStock ?? item.reorderQuantity ?? 0));
      const inventoryValue = currentStock * unitCost;
      const status = getInventoryStatus(item);

      return {
        ...item,
        currentStock,
        unitCost,
        minimumLevel,
        maximumLevel,
        inventoryValue,
        statusLabel: status.label,
        statusTone: status.tone,
        category: item.category || 'Uncategorized'
      };
    })
    .sort((a, b) => {
      if (b.inventoryValue !== a.inventoryValue) return b.inventoryValue - a.inventoryValue;
      if (b.currentStock !== a.currentStock) return b.currentStock - a.currentStock;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

  const totalInventoryValue = inventoryValueProducts.reduce((sum, item) => sum + Number(item.inventoryValue || 0), 0);
  const totalValuedSkus = inventoryValueProducts.length;
  const averageValuePerProduct = totalValuedSkus ? totalInventoryValue / totalValuedSkus : 0;
  const highestValueSku = inventoryValueProducts[0] || null;

  const inventoryValueByCategory = Array.from(
    inventoryValueProducts.reduce((groups, item) => {
      const key = item.category || 'Uncategorized';
      const current = groups.get(key) || { category: key, units: 0, value: 0 };
      current.units += Number(item.currentStock || 0);
      current.value += Number(item.inventoryValue || 0);
      groups.set(key, current);
      return groups;
    }, new Map()).values()
  )
    .map((item) => ({
      ...item,
      share: totalInventoryValue ? (Number(item.value || 0) / totalInventoryValue) * 100 : 0
    }))
    .sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      return String(a.category || '').localeCompare(String(b.category || ''));
    });

  const topValueCategory = inventoryValueByCategory[0] || null;
  const visibleValueCategories = inventoryValueByCategory.slice(0, valueCategoryVisibleCount);
  const visibleValueProducts = inventoryValueProducts.slice(0, valueProductVisibleCount);
  const valueChartPalette = ['#FF5B00', '#109A8F', '#1F5A73', '#FFB703', '#FF9F1C', '#18213E', '#1890C8', '#12A150', '#E59B00', '#64748B'];
  const inventoryValueDistribution = inventoryValueByCategory.map((item, index) => ({
    ...item,
    fill: valueChartPalette[index % valueChartPalette.length]
  }));

  const handleGenerateForecast = () => runForecast(async () => {
    if (isLoading || loadError) return;
    if (!insightHorizon) {
      setForecastError('Select an insights horizon to continue.');
      return;
    }

    setForecastError('');

    try {
      const sourceItems = Array.isArray(reportData?.insightItems) && reportData.insightItems.length
        ? reportData.insightItems
        : (Array.isArray(reportData.lowStockItems) ? reportData.lowStockItems : []);
      if (!sourceItems.length) {
        setForecastError('No inventory products are available to analyze. Add products or reload the report, then try again.');
        return;
      }

      // 1. Loop through inventory items and attach their 14-day history array
      const historyDays = 14;
      const enrichedInventoryItems = sourceItems.map(item => {
        // Use your existing helper function to get the data points
        const salesHistory = getRecentSalesHistory(item, historyDays);

        // Map it into a flat array of numbers (e.g., [2, 0, 5, 1, 0...])
        const recentDailySales = salesHistory.map(point => point.value);

        return {
          ...item,
          recentDailySales
        };
      });

      // 2. Pass the enriched payload to Agentic AI
      const rawData = await insightsAPI.generate({
        horizon: insightHorizon,
        type: 'inventory',
        reportData: enrichedInventoryItems
      });

      const processedForecast = normalizeForecast(rawData);
      if (!Array.isArray(processedForecast?.items) || !processedForecast.items.length) {
        throw new Error('The insights response was empty. Please try generating again.');
      }
      setForecastData(processedForecast);
      setInsightVisibleCount(10);
      setInsightPriorityFilter('all');
    } catch (error) {
      console.error("AI Insight Error:", error);
      const message = getErrorMessage(error, 'Failed to generate insights. Please check your connection and try again.');
      setForecastError(message);
    }
  });

  const renderSummaryTab = () => {
    const maxCategoryQuantity = Math.max(1, ...inventoryByCategoryData.map((item) => Number(item.quantity) || 0));
    const axisSteps = [1, 0.75, 0.5, 0.25, 0];
    const visibleAttentionItems = attentionItems.slice(0, attentionVisibleCount);
    const attentionInventoryValue = attentionItems.reduce((sum, item) => sum + Number(item.inventoryValue || 0), 0);

    return (
      <div className="summary-content inventory-summary-dashboard">
        <div className="ir-kpi-grid">
          <div className="summary-metric-card ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Total Products</span>
              <div className="ir-kpi-icon"><Package size={20} /></div>
            </div>
            <strong>{Number(reportData.summary.totalSkus || inventoryItems.length).toLocaleString()}</strong>
            <p>Active SKUs</p>
          </div>
          <div className="summary-metric-card ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Units In Stock</span>
              <div className="ir-kpi-icon"><BarChart3 size={20} /></div>
            </div>
            <strong>{totalUnitsInStock.toLocaleString()}</strong>
            <p>All categories</p>
          </div>
          <div className="summary-metric-card ir-kpi-card ir-kpi-feature">
            <div className="ir-kpi-head">
              <span>Total Inventory Value</span>
              <div className="ir-kpi-icon"><DollarSign size={20} /></div>
            </div>
            <strong>{formatCurrency(reportData.summary.totalInventoryValue)}</strong>
            <p>At cost price</p>
          </div>
          <div className="summary-metric-card ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Low Stock Items</span>
              <div className="ir-kpi-icon"><AlertCircle size={20} /></div>
            </div>
            <strong className="warning">{stockStatusCounts.low.toLocaleString()}</strong>
            <p>Need attention</p>
          </div>
          <div className="summary-metric-card ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Out Of Stock</span>
              <div className="ir-kpi-icon"><TrendingDown size={20} /></div>
            </div>
            <strong className="danger">{stockStatusCounts.out.toLocaleString()}</strong>
            <p>Zero on hand</p>
          </div>
        </div>

        <div className="ir-summary-chart-grid">
          <section className="ir-summary-panel ir-category-panel">
            <h3>Inventory by Category</h3>
            <p>Stock quantity per category — where inventory is concentrated.</p>
            <div className="ir-category-chart">
              <div className="ir-chart-y-axis">
                {axisSteps.map((ratio) => (
                  <span key={ratio}>{Math.round(maxCategoryQuantity * ratio).toLocaleString()}</span>
                ))}
              </div>
              <div className="ir-category-chart-area">
                <div className="ir-chart-grid-lines">
                  {axisSteps.map((ratio) => <span key={ratio} />)}
                </div>
                <div className="ir-bars">
                  {inventoryByCategoryData.map((item) => {
                    const height = Math.max(14, (Number(item.quantity || 0) / maxCategoryQuantity) * 100);
                    return (
                      <div key={item.category} className="ir-bar-item">
                        <div
                          className="ir-bar"
                          style={{ height: `${height}%` }}
                          title={`${item.category}: ${Number(item.quantity || 0).toLocaleString()}`}
                        />
                        <span>{item.category}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="ir-summary-panel ir-health-panel">
            <h3>Inventory Health</h3>
            <p>Products by current stock status.</p>
            <div className="report-health-layout">
            <div className="report-health-donut">
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie {...pieEvents}
                  data={stockHealthData}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius="64%"
                  outerRadius="92%"
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={5}
                >
                  {stockHealthData.map((item) => (
                    <Cell key={item.status} fill={item.color} />
                  ))}
                </Pie>
                <RechartsTooltip {...pieTooltipProps} content={<StockDistributionTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="report-health-total"><strong>{stockHealthData.reduce((sum, item) => sum + item.count, 0).toLocaleString()}</strong><span>products</span></div>
            </div>
            <div className="report-health-legend">
              {stockHealthData.map((item) => (
                <div key={item.status}>
                  <div className="report-health-label">
                  <i style={{ background: item.color }} />
                  <span>{item.status}</span><strong>{item.count.toLocaleString()}</strong>
                  <small>{item.percentage}%</small>
                  </div>
                  <div className="report-health-track"><i style={{ background: item.color, width: `${item.percentage}%` }} /></div>
                </div>
              ))}
            </div>
            </div>
          </section>
        </div>

        <section className="ir-summary-panel ir-attention-panel">
          <h3>Products Requiring Attention</h3>
          <p>Out of stock first, then products at or below minimum level.</p>
          <div className="ir-attention-table-wrap">
            <table className="reports-table ir-attention-table">
              <thead>
                <tr>
                  <th className="report-text">Product</th>
                  <th className="report-text">Category</th>
                  <th className="report-number text-center">Current Stock</th>
                  <th className="report-number text-center">Minimum Level</th>
                  <th className="report-text">Status</th>
                  <th className="report-action text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleAttentionItems.length ? (
                  visibleAttentionItems.map((item) => (
                    <tr key={item.productId || item.sku || item.name}>
                      <td className="report-text"><span className="product-name">{item.name}</span></td>
                      <td className="report-text">{item.category || 'Uncategorized'}</td>
                      <td className="report-number text-center">{item.currentStock.toLocaleString()}</td>
                      <td className="report-number text-center">{item.minimumLevel.toLocaleString()}</td>
                      <td className="report-text"><span className={`ir-attention-badge ${item.statusTone}`}>{item.statusLabel}</span></td>
                      <td className="report-action text-center">
                        <button data-view-icon-only="true"
                          type="button"
                          className="action-icon-btn view-btn"
                          onClick={() => setSelectedProduct(item)}
                          aria-label={`View ${item.name}`}
                          title={`View ${item.name}`}
                        >
                          <ViewIcon />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={6} state="empty" icon={CheckCircle2} title="No products require attention" message="All tracked products are currently above their minimum stock level." />
                )}
              </tbody>
            </table>
          </div>
          <div className="ir-attention-footer">
            <span>
              Showing {visibleAttentionItems.length} of {attentionItems.length} products · total inventory value {formatCurrency(attentionInventoryValue)}
            </span>
            {visibleAttentionItems.length < attentionItems.length && (
              <button type="button" onClick={() => setAttentionVisibleCount((count) => count + 10)}>
                Show More
              </button>
            )}
          </div>
        </section>
      </div>
    );
  };

  const renderStockStatusTab = () => {
    const reset = () => { setStockFilters({ search: '', category: '', supplier: '', status: '' }); setStockAttention('all'); setStockDrill(null); setStockLimit(5); };
    const update = (key, value) => { setStockFilters((previous) => ({ ...previous, [key]: value })); setStockDrill(null); setStockLimit(5); };
    const rows = inventoryItems.map((item) => ({ ...item, category: item.category || 'Uncategorized', currentStock: Number(item.currentQty ?? 0), minimumLevel: Number(item.reorderLevel || 0), maximumLevel: Number(item.maxStock || 0), unitCost: Number(item.cost || 0), inventoryValue: Number(item.currentQty || 0) * Number(item.cost || 0), statusTone: getInventoryStatus(item).tone, statusLabel: getInventoryStatus(item).label })).filter((item) =>
      (!stockFilters.category || item.category === stockFilters.category)
      && (!stockFilters.supplier || item.supplier === stockFilters.supplier)
      && (!stockFilters.status || (stockFilters.status === 'replaced' ? item.hasReplacementActivity : item.statusTone === stockFilters.status))
      && (!stockFilters.search || [item.name, item.sku, item.category].some((value) => String(value || '').toLowerCase().includes(stockFilters.search.toLowerCase()))));
    const counts = { good: 0, low: 0, out: 0, replaced: 0 };
    const groups = new Map();
    rows.forEach((item) => {
      counts[item.statusTone] += 1;
      if (item.hasReplacementActivity) counts.replaced += 1;
      const group = groups.get(item.category) || { category: item.category, total: 0, good: 0, low: 0, out: 0, replaced: 0 };
      group.total += 1; group[item.statusTone] += 1;
      if (item.hasReplacementActivity) group.replaced += 1;
      groups.set(item.category, group);
    });
    const categories = [...groups.values()].sort((a, b) => a.category.localeCompare(b.category));
    const statuses = [['good', 'Sufficient Stock', '#00a859'], ['low', 'Low Stock', '#e69800'], ['out', 'Out of Stock', '#e50012'], ['replaced', 'With Replacements', '#487bff']];
    const stockCategoryOptions = [...new Set(inventoryItems.map((item) => item.category || 'Uncategorized'))].sort().map((value) => ({ value, label: value }));
    const stockSupplierOptions = [...new Set(inventoryItems.map((item) => item.supplier).filter(Boolean))].sort().map((value) => ({ value, label: value }));
    const stockStatusOptions = statuses.map(([value, label]) => ({ value, label }));
    const attention = rows.filter((item) => item.statusTone !== 'good').sort((a, b) => a.currentStock - b.currentStock);
    const critical = attention.filter((item) => item.currentStock === 0 || item.currentStock < item.minimumLevel / 2);
    const detailRows = stockDrill ? rows.filter((item) => item.category === stockDrill.category && (stockDrill.status === 'all' || (stockDrill.status === 'replaced' ? item.hasReplacementActivity : item.statusTone === stockDrill.status))) : attention.filter((item) => stockAttention === 'all' || (stockAttention === 'critical' ? critical.includes(item) : item.statusTone === stockAttention));
    const exportRows = () => downloadTextFile('stock-status.csv', csvRows([
      ['Product', 'SKU', 'Category', 'Supplier', 'Current quantity', 'Reorder level', 'Status', 'Pending PO quantity', 'Replacement activity in report period'],
      ...rows.map((item) => [item.name, item.sku, item.category, item.supplier, item.currentStock, item.minimumLevel, item.statusLabel, item.pendingPurchaseOrderQty || 0, item.hasReplacementActivity ? 'Yes' : 'No'])
    ]), 'text/csv;charset=utf-8;');
    return <div className="summary-content inventory-summary-dashboard ir-stock-report">
      <div className="ir-stock-controls">
        <div className="search-box report-search-box">
          <Search size={18} color="#64748b" />
          <input aria-label="Search stock products" placeholder="Search product, SKU, or category" maxLength={SEARCH_MAX_LENGTH} value={stockFilters.search} onChange={(event) => update('search', sanitizeSearchInput(event.target.value))} />
          {stockFilters.search && <button type="button" className="search-clear-btn" onClick={() => update('search', '')} aria-label="Clear stock search"><X size={14} /></button>}
        </div>
        {renderReportDropdown({ id: 'stock-category', value: stockFilters.category, defaultLabel: 'All Categories', options: stockCategoryOptions, onChange: (value) => update('category', value), ariaLabel: 'Stock category filter' })}
        {renderReportDropdown({ id: 'stock-supplier', value: stockFilters.supplier, defaultLabel: 'All Suppliers', options: stockSupplierOptions, onChange: (value) => update('supplier', value), ariaLabel: 'Stock supplier filter' })}
        {renderReportDropdown({ id: 'stock-status', value: stockFilters.status, defaultLabel: 'All Stock Status', options: stockStatusOptions, onChange: (value) => update('status', value), ariaLabel: 'Stock status filter' })}
        <button type="button" className="ir-filter-reset-btn" onClick={reset}>Reset</button>
      </div>
      <div className="ir-stock-summary">{[['total', 'Total Products', '#487bff'], ...statuses].map(([key, label, color]) => {
        const Icon = key === 'replaced' ? RefreshCw : key === 'out' ? AlertCircle : Package;
        const count = key === 'total' ? rows.length : counts[key];
        return <div className={`summary-metric-card ir-status-kpi-card ${key}`} key={key} style={{ '--stock-color': color }}>
          <div className="ir-stock-card-icon">{React.createElement(Icon, { size: 22 })}</div><div className="ir-stock-card-body"><span>{label}</span><strong>{count.toLocaleString()}</strong><small>{key === 'total' ? `Across ${categories.length} categories` : `${rows.length ? (count / rows.length * 100).toFixed(1) : 0}% of total products`}</small>{key !== 'total' && <progress value={count} max={rows.length || 1} />}</div>
        </div>;
      })}</div>
      {!rows.length && <SystemState state="empty" title={inventoryItems.length ? 'No products match these filters' : 'No inventory products yet'} message={inventoryItems.length ? 'Reset filters to view all products.' : 'Add products in the Product Catalog to build this report.'} actionLabel={inventoryItems.length ? 'Reset filters' : 'Open Product Catalog'} onAction={inventoryItems.length ? reset : () => navigate('/owner/inventory/product-catalog')} />}
      <div className="ir-stock-overview">
        <section className="ir-status-category-panel ir-stock-distribution"><h3>Stock Distribution</h3><p>Proportion of products by stock status.</p>
          {rows.length > 0 && <div className="ir-stock-chart-layout"><div className="ir-stock-donut"><ResponsiveContainer width="100%" height={190}><PieChart><Pie {...pieEvents} data={statuses.slice(0, 3).map(([key, name]) => ({ name, value: counts[key] }))} dataKey="value" innerRadius={57} outerRadius={80} strokeWidth={1}>{statuses.slice(0, 3).map(([key, , color]) => <Cell key={key} fill={color} />)}</Pie><RechartsTooltip {...pieTooltipProps} /></PieChart></ResponsiveContainer><div className="ir-stock-donut-total"><strong>{rows.length.toLocaleString()}</strong><span>Products</span></div></div><div className="ir-stock-legend">{statuses.map(([key, label, color]) => <div key={key}><i style={{ backgroundColor: color }} /><span>{label}</span><strong>{counts[key]}</strong><small>{(counts[key] / rows.length * 100).toFixed(1)}%</small></div>)}</div></div>}
          <p className="ir-stock-chart-note">Replacement activity overlaps stock statuses and is shown separately.</p>
        </section>
        <section className="ir-status-category-panel"><h3>Stock Status by Category</h3><p>How each category’s products are distributed across stock states.</p><div className="reports-table-wrapper"><table className="ir-status-category-table"><thead><tr><th>Category</th>{['Products', 'Sufficient', 'Low', 'Out', 'Replaced'].map((label) => <th className="ir-stock-count-cell" key={label}>{label}</th>)}<th>Action</th></tr></thead><tbody>{categories.slice(0, categoryVisibleCount).map((group) => <tr key={group.category}><td>{group.category}</td>{['total', 'good', 'low', 'out', 'replaced'].map((key) => <td className="ir-stock-count-cell" key={key}><button className={`ir-stock-count ${key}`} aria-label={`${group.category}: ${group[key]} ${key} products`} onClick={() => { setStockDrill({ category: group.category, status: key === 'total' ? 'all' : key }); setStockLimit(5); }}><span aria-hidden="true" />{group[key].toLocaleString()}</button></td>)}<td><button data-view-icon-only="true" className="ir-category-view" aria-label={`View ${group.category} products`} onClick={() => { setStockDrill({ category: group.category, status: 'all' }); setStockLimit(5); }}><ViewIcon /></button></td></tr>)}</tbody></table></div><div className="ir-category-footer"><span>Showing {Math.min(categoryVisibleCount, categories.length)} of {categories.length} categories</span>{categories.length > categoryVisibleCount && <button onClick={() => setCategoryVisibleCount((count) => count + 5)}>See More</button>}</div></section>
      </div>
      <section className="ir-status-category-panel">
        <div className="ir-stock-section-head"><div><h3>{stockDrill ? `${stockDrill.category} / ${stockDrill.status === 'all' ? 'All Products' : statuses.find(([key]) => key === stockDrill.status)?.[1]}` : 'Products Requiring Attention'}</h3><p>Products that are low in stock or out of stock based on their reorder level.</p></div><div className="ir-stock-head-actions"><button disabled={!rows.length} onClick={exportRows}><Download size={13} /> Export CSV</button>{detailRows.length > stockLimit && <button onClick={() => setStockLimit((count) => count + 5)}>See More</button>}</div></div>
        {stockDrill ? <button className="ir-stock-back" onClick={() => { setStockDrill(null); setStockLimit(5); }}>Back to attention items</button> : <div className="ir-stock-attention-tabs">{[['all', 'All', attention.length], ['low', 'Low Stock', counts.low], ['out', 'Out of Stock', counts.out], ['critical', 'Critical', critical.length]].map(([key, label, count]) => <button key={key} className={stockAttention === key ? 'active' : ''} aria-pressed={stockAttention === key} onClick={() => { setStockAttention(key); setStockLimit(5); }}>{label} ({count})</button>)}</div>}
        <div className="reports-table-wrapper"><table className="ir-status-category-table ir-stock-detail-table"><thead><tr>{['Product', 'SKU', 'Category', 'Current Stock', 'Reorder Level', 'Status', 'Supplier', 'Last Movement', 'Action'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{detailRows.slice(0, stockLimit).map((item) => {
          const movement = getRecentMovementForProduct(item);
          return <tr key={item.productId}><td><strong>{item.name}</strong></td><td>{item.sku || '-'}</td><td>{item.category}</td><td className={item.statusTone === 'out' ? 'ir-stock-zero' : ''}>{item.currentStock.toLocaleString()}</td><td>{item.minimumLevel.toLocaleString()}</td><td><span className={`ir-stock-status-badge ${item.statusTone}`}>{item.statusLabel}</span></td><td>{item.supplier}</td><td>{movement ? formatMovementDate(movement.date) : 'No movement in period'}</td><td><button data-view-icon-only="true" className="ir-stock-eye" aria-label={`View details for ${item.name}`} onClick={() => setSelectedProduct(item)}><ViewIcon /></button></td></tr>;
        })}{!detailRows.length && <TableStateRow colSpan={9} state="empty" title="No products in this selection" message="Choose another status or reset the filters." />}</tbody></table></div><div className="ir-attention-footer"><span>Showing {Math.min(stockLimit, detailRows.length)} of {detailRows.length} products</span></div>
      </section>
      <div className="ir-stock-rankings">{[['low', 'Top Categories by Low Stock'], ['out', 'Top Categories by Out of Stock']].map(([key, title]) => <section key={key} className={`ir-status-category-panel ir-stock-rank-${key}`}><h3>{title}</h3><p>Categories with the highest number of {key === 'low' ? 'low-stock' : 'out-of-stock'} products.</p><div className="reports-table-wrapper"><table className="ir-status-category-table"><thead><tr><th>Rank</th><th>Category</th><th>Total Products</th><th>{key === 'low' ? 'Low Stock' : 'Out of Stock'}</th><th>% {key === 'low' ? 'Low Stock' : 'Out of Stock'}</th></tr></thead><tbody>{[...categories].sort((a, b) => b[key] - a[key]).slice(0, 5).map((group, index) => <tr key={group.category}><td>{index + 1}</td><td>{group.category}</td><td>{group.total}</td><td>{group[key]}</td><td><div className="ir-stock-percent"><span>{(group[key] / group.total * 100).toFixed(1)}%</span><progress value={group[key]} max={group.total} /></div></td></tr>)}{!categories.length && <TableStateRow colSpan={5} state="empty" title="No categories in this view" message="Reset filters to view available categories." />}</tbody></table></div></section>)}</div>

    </div>;
  };

  const renderStockMovementsTab = () => {
    const movementRows = filteredMovementHistory.map((movement) => {
      const inventoryMatch = inventoryItems.find((item) => (
        normalizeText(item?.name) === normalizeText(movement?.product)
        || (movement?.code && normalizeText(item?.sku) === normalizeText(movement?.code))
      ));
      const currentStock = Math.max(0, Number(inventoryMatch?.currentQty ?? inventoryMatch?.currentStock ?? 0));
      const minimumLevel = Math.max(0, Number(inventoryMatch?.reorderLevel ?? 0));
      const maximumLevel = Math.max(0, Number(inventoryMatch?.maxStock ?? inventoryMatch?.reorderQuantity ?? 0));
      const unitCost = Number(inventoryMatch?.cost ?? 0);
      const status = getInventoryStatus(inventoryMatch || {});

      return {
        ...movement,
        currentStock,
        minimumLevel,
        maximumLevel,
        unitCost,
        inventoryValue: currentStock * unitCost,
        statusLabel: status.label,
        performerName: movement.performedBy || 'N/A',
        performerEmail: movement.performedByEmail || 'N/A',
        referenceLabel: getMovementReferenceLabel(movement)
      };
    });
    const visibleFastestProducts = rankedMovementProducts.slice(0, fastestVisibleCount);
    const visibleNoMovementProducts = noMovementProducts.slice(0, noMovementVisibleCount);
    const visibleLowMovementProducts = lowMovementProducts.slice(0, lowMovementVisibleCount);
    const visibleMovementRows = movementRows.slice(0, logVisibleCount);
    const movementCategoryOptions = [...new Set(inventoryItems.map((item) => item.category).filter(Boolean))].sort().map((value) => ({ value, label: value }));
    const movementSupplierOptions = [...new Set(inventoryItems.map((item) => item.supplier).filter(Boolean))].sort().map((value) => ({ value, label: value }));
    const movementTypeDropdownOptions = movementTypeOptions.filter((option) => option.value !== 'all');
    const resetMovementFilters = () => { setMovementCategory(''); setMovementSupplier(''); setMovementSearchTerm(''); setMovementTypeFilter('all'); setLogVisibleCount(5); };

    return (
      <div className="summary-content inventory-summary-dashboard ir-stock-report ir-movement-report">
        <div className="table-controls movements-controls">
          <div className="ir-movement-products-heading">
            <Package size={22} />
            <div>
              <div className="ir-movement-products-title">
                <h3>Products</h3>
                <span>{inventoryItems.length.toLocaleString()}</span>
              </div>
              <p>All items available for sale</p>
            </div>
          </div>
          <span className="ir-movement-result-count">{filteredMovementHistory.length} movement{filteredMovementHistory.length === 1 ? '' : 's'}</span>
          <div className="reports-filter-group movement-filter-group">
            <div className="search-box movement-search-box">
              <Search size={18} color="#94a3b8" />
              <input
                type="text"
                placeholder="Search product, SKU, type, reference, or user..."
                value={movementSearchTerm}
                onChange={(e) => setMovementSearchTerm(sanitizeSearchInput(e.target.value))}
                maxLength={SEARCH_MAX_LENGTH}
              />
              {movementSearchTerm && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setMovementSearchTerm('')}
                  aria-label="Clear movement search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {renderReportDropdown({ id: 'movement-category', value: movementCategory, defaultLabel: 'All Categories', options: movementCategoryOptions, onChange: (value) => { setMovementCategory(value); setLogVisibleCount(5); }, ariaLabel: 'Movement category filter' })}
            {renderReportDropdown({ id: 'movement-supplier', value: movementSupplier, defaultLabel: 'All Suppliers', options: movementSupplierOptions, onChange: (value) => { setMovementSupplier(value); setLogVisibleCount(5); }, ariaLabel: 'Movement supplier filter' })}
            {renderReportDropdown({ id: 'movement-type', value: movementTypeFilter === 'all' ? '' : movementTypeFilter, defaultLabel: 'All Movement Types', options: movementTypeDropdownOptions, onChange: (value) => { setMovementTypeFilter(value || 'all'); setLogVisibleCount(5); }, ariaLabel: 'Movement type filter' })}
            <button type="button" className="ir-filter-reset-btn" onClick={resetMovementFilters}>Reset</button>
          </div>
        </div>

        <p className="ir-movement-period-note">{movementPeriod ? `${movementPeriod.startKey} to ${movementPeriod.endKey}` : dateFilter}. Filters update all movement sections immediately. Stock on hand is current; last activity is measured through the period end.</p>
        <div className="ir-movement-kpi-grid">
          <div className="summary-metric-card ir-movement-kpi-card"><div className="ir-movement-kpi-head"><span>Total Movement</span><Activity size={22} /></div><strong>{(movementSummary.stockInUnits + movementSummary.stockOutUnits + movementSummary.adjustmentUnits).toLocaleString()}</strong><p>{movementRows.length} movement records</p></div>
          <div className="summary-metric-card ir-movement-kpi-card stock-in">
            <div className="ir-movement-kpi-head">
              <span>Stock In</span>
              <div className="ir-movement-kpi-icon"><TrendingUp size={22} /></div>
            </div>
            <strong>{movementSummary.stockInUnits.toLocaleString()}</strong>
            <p>{movementSummary.stockInCount.toLocaleString()} movement{movementSummary.stockInCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="summary-metric-card ir-movement-kpi-card stock-out">
            <div className="ir-movement-kpi-head">
              <span>Stock Out</span>
              <div className="ir-movement-kpi-icon"><TrendingDown size={22} /></div>
            </div>
            <strong>{movementSummary.stockOutUnits.toLocaleString()}</strong>
            <p>{movementSummary.stockOutCount.toLocaleString()} movement{movementSummary.stockOutCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="summary-metric-card ir-movement-kpi-card adjustment">
            <div className="ir-movement-kpi-head">
              <span>Adjustment</span>
              <div className="ir-movement-kpi-icon"><RefreshCw size={22} /></div>
            </div>
            <strong>{movementSummary.adjustmentUnits.toLocaleString()}</strong>
            <p>{movementSummary.adjustmentCount.toLocaleString()} correction{movementSummary.adjustmentCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="summary-metric-card ir-movement-kpi-card active">
            <div className="ir-movement-kpi-head">
              <span>Active Products</span>
              <div className="ir-movement-kpi-icon"><Activity size={22} /></div>
            </div>
            <strong>{movementSummary.activeProductKeys.size.toLocaleString()}</strong>
            <p>Products with {movementTypeFilter === 'all' ? 'recorded movement' : movementTypeLabel.toLowerCase()} in {dateFilter.toLowerCase()}</p>
          </div>
        </div>

        <section className="ir-status-category-panel ir-movement-trend-panel">
          <div className="ir-movement-panel-head">
            <div>
              <h3>Stock Movement Trend</h3>
              <p>Daily totals for Stock In, Stock Out, and Adjustment. {dateFilter === 'All Time' ? 'Showing dates with recorded activity.' : 'Showing the selected report period.'}</p>
            </div>
            <div className="ir-movement-trend-meta">Peak daily volume: {movementTrendPeak.toLocaleString()}</div>
          </div>
          <div className="ir-movement-chart-shell">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={movementTrendData} margin={{ top: 12, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="irMovementIn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00A859" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#00A859" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="irMovementOut" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E55B13" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#E55B13" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="irMovementAdjust" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2F6DF6" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2F6DF6" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#d7e1ec" strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} minTickGap={18} />
                <YAxis tick={{ fill: '#6b7b93', fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#d7e1ec' }} allowDecimals={false} />
                <RechartsTooltip content={<MovementTrendTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Legend verticalAlign="bottom" height={28} iconType="circle" />
                <Area type="monotone" dataKey="stockIn" name="Stock In" stroke="#00A859" fill="url(#irMovementIn)" strokeWidth={3} />
                <Area type="monotone" dataKey="stockOut" name="Stock Out" stroke="#E55B13" fill="url(#irMovementOut)" strokeWidth={3} />
                <Area type="monotone" dataKey="adjustment" name="Adjustment" stroke="#2F6DF6" fill="url(#irMovementAdjust)" strokeWidth={3} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="ir-movement-table-grid">
          <section className="ir-status-category-panel ir-movement-table-panel">
            <h3>Fastest Moving Products</h3>
            <p>Ranked by stock-out units in the selected period. Administrative adjustments are excluded from ranking and total units.</p>
            <div className="reports-table-wrapper" style={{ border: 'none' }}>
              <table className="ir-movement-summary-table">
                <thead>
                  <tr>
                    <th className="report-text">Product</th>
                    <th className="report-number">Stock In</th>
                    <th className="report-number">Stock Out</th>
                    <th className="report-number">Net</th><th className="report-number">Current Stock</th>
                    <th className="report-number">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleFastestProducts.length ? (
                    visibleFastestProducts.map((item) => (
                      <tr key={item.key}>
                        <td className="report-text">
                          <div className="product-cell">
                            <span className="product-name">{item.product}</span>
                            <span className="sku-text">{item.sku}</span>
                          </div>
                        </td>
                        <td className="report-number">{item.stockIn.toLocaleString()}</td>
                        <td className="report-number">{item.stockOut.toLocaleString()}</td>
                        <td className="report-number">{(item.stockIn - item.stockOut).toLocaleString()}</td><td className="report-number">{item.onHand.toLocaleString()}</td>
                        <td className="report-number"><strong>{item.total.toLocaleString()}</strong></td>
                      </tr>
                    ))
                  ) : (
                    <TableStateRow colSpan={6} state="empty" icon={Activity} title="No movement data in this report window" message="Choose another period or record stock activity to build this ranking." />
                  )}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer">
              <span>
                Showing {visibleFastestProducts.length} of {rankedMovementProducts.length} products
              </span>
              {visibleFastestProducts.length < rankedMovementProducts.length && (
                <button type="button" onClick={() => setFastestVisibleCount((count) => count + 5)}>
                  See More
                </button>
              )}
            </div>
          </section>

          <section className="ir-status-category-panel ir-movement-table-panel">
            <h3>No Movement Products</h3>
            <p>No matching movement records in the selected period. Last activity includes all types through the period end.</p>
            <div className="reports-table-wrapper" style={{ border: 'none' }}>
              <table className="ir-movement-summary-table slow-table">
                <thead>
                  <tr>
                    <th className="report-text">Product</th>
                    <th className="report-number">On Hand</th>
                    <th className="report-text">Last Movement</th><th className="report-number">Days Idle</th>
                    <th className="report-action">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleNoMovementProducts.length ? (
                    visibleNoMovementProducts.map((item) => (
                      <tr key={item.key}>
                        <td className="report-text">
                          <div className="product-cell">
                            <span className="product-name">{item.product}</span>
                            <span className="sku-text">{item.sku}</span>
                          </div>
                        </td>
                        <td className="report-number">{item.onHand.toLocaleString()}</td>
                        <td>{item.lastMovementDate ? formatMovementDate(item.lastMovementDate) : 'Not recorded'}</td><td className="report-number">
                          <span className="ir-idle-pill">{item.idleDays === null ? 'Not recorded' : `${item.idleDays}d`}</span>
                        </td>
                        <td className="report-action">
                          <button data-view-icon-only="true"
                            type="button"
                            className="action-icon-btn view-btn"
                            onClick={() => setSelectedProduct({
                              ...item,
                              name: item.product,
                              currentStock: item.onHand,
                              minimumLevel: Number(item.reorderLevel || 0),
                              maximumLevel: Number(item.maxStock || 0),
                              unitCost: Number(item.cost || 0),
                              inventoryValue: item.onHand * Number(item.cost || 0),
                              idleDays: item.idleDays,
                              reportWindow: movementDateWindow,
                              lastMovementDateLabel: item.lastMovementDate
                                ? formatMovementDate(item.lastMovementDate)
                                : 'No recorded movement',
                              statusLabel: item.lastMovementDate
                                ? `Last movement ${formatMovementDate(item.lastMovementDate)}`
                                : 'No recorded movement'
                            })}
                            aria-label={`View ${item.product}`}
                            title={`View ${item.product}`}
                          >
                            <ViewIcon />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <TableStateRow colSpan={5} state="empty" icon={CheckCircle2} title="Every tracked product has movement" message="There are no inactive products in the current report window." />
                  )}
                </tbody>
              </table>
            </div>
            <div className="ir-attention-footer">
              <span>
                Showing {visibleNoMovementProducts.length} of {noMovementProducts.length} products
              </span>
              {visibleNoMovementProducts.length < noMovementProducts.length && (
                <button type="button" onClick={() => setNoMovementVisibleCount((count) => count + 5)}>
                  See More
                </button>
              )}
            </div>
          </section>
        </div>

        <section className="ir-status-category-panel ir-movement-table-panel">
          <h3>Low Movement Products</h3>
          <p>Products with 1 to 3 matching movement records in the selected period. Last activity includes all movement types through the period end.</p>
          <div className="reports-table-wrapper"><table className="ir-movement-summary-table"><thead><tr>{['Product / SKU', 'Category', 'Movements', 'Last Movement', 'Days Since', 'Current Stock', 'Action'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{visibleLowMovementProducts.map((item) => <tr key={item.key}><td>{item.product}<small className="ir-stock-sku">{item.sku}</small></td><td>{item.category}</td><td>{item.recordCount}</td><td>{item.lastMovementDate ? formatMovementDate(item.lastMovementDate) : 'Not recorded'}</td><td>{item.idleDays ?? 'Not recorded'}</td><td>{item.onHand}</td><td><button data-view-icon-only="true" aria-label={`View ${item.product}`} onClick={() => setSelectedProduct({ ...item, name: item.product, currentStock: item.onHand, minimumLevel: item.reorderLevel, maximumLevel: item.maxStock, unitCost: item.cost, inventoryValue: item.onHand * item.cost, statusLabel: getInventoryStatus(item).label })}><ViewIcon /></button></td></tr>)}{!visibleLowMovementProducts.length && <TableStateRow colSpan={7} state="empty" title="No low-movement products" message="No products have 1 to 3 matching movements in this period." />}</tbody></table></div>
          <div className="ir-attention-footer">
            <span>
              Showing {visibleLowMovementProducts.length} of {lowMovementProducts.length} products
            </span>
            {visibleLowMovementProducts.length < lowMovementProducts.length && (
              <button type="button" onClick={() => setLowMovementVisibleCount((count) => count + 5)}>
                See More
              </button>
            )}
          </div>
        </section>

        <section className="ir-status-category-panel ir-movement-table-panel">
          <div className="ir-movement-log-header">
            <div className="ir-movement-log-heading">
              <h3>Recent Movement Log</h3>
              <p>All totals and charts use these same filtered records. Unavailable historical balances are shown as not recorded.</p>
            </div>
          <button type="button" className="ir-movement-export-btn" aria-label="Export movement log" title="Export movement log" disabled={!movementRows.length} onClick={() => downloadTextFile('stock-movements.csv', csvRows([
            ['Date and Time', 'Product', 'SKU', 'Type', 'Quantity', 'Previous Stock', 'Resulting Stock', 'Source', 'Reason', 'Reference', 'Processed By'],
            ...movementRows.map((item) => [new Date(item.date).toLocaleString(), item.product, item.code, item.type, item.quantity, item.previousStock ?? 'Not recorded', item.resultingStock ?? 'Not recorded', item.source, item.reason, item.reference, item.performedBy])
          ]), 'text/csv;charset=utf-8;')}><Download size={18} aria-hidden="true" /></button>
          </div>
          <div className="reports-table-wrapper"><table className="reports-table recent-movement-log-table"><colgroup>{[10, 14, 9, 7, 8, 8, 15, 12, 12, 5].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup><thead><tr>{['Date & Time', 'Product / SKU', 'Type', 'Quantity', 'Previous Stock', 'New Stock', 'Source / Reason', 'Reference', 'Processed By', 'Action'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{visibleMovementRows.map((movement) => <tr key={movement.id}><td><span className="movement-log-date">{formatMovementDate(movement.date)}</span><small className="ir-stock-sku">{new Date(movement.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></td><td>{movement.product}<small className="ir-stock-sku">{movement.code}</small></td><td><span className={`ir-stock-status-badge ${movement.type === 'Stock Out' ? 'out' : movement.type === 'Adjustment' ? 'low' : 'good'}`}>{movement.type}</span></td><td>{movement.quantity}</td><td>{movement.previousStock ?? 'Not recorded'}</td><td>{movement.resultingStock ?? 'Not recorded'}</td><td>{movement.source}<small className="ir-stock-sku">{movement.reason}</small></td><td>{movement.reference}</td><td>{movement.performedBy}</td><td><button data-view-icon-only="true" aria-label={`View movement for ${movement.product}`} onClick={() => setSelectedMovement(movement)}><ViewIcon /></button></td></tr>)}{!visibleMovementRows.length && <TableStateRow colSpan={10} state="empty" title="No movements match this view" message="Reset filters or choose another reporting period." />}</tbody></table></div>
          <div className="ir-attention-footer">
            <span>
              Showing {visibleMovementRows.length} of {movementRows.length} movements
            </span>
            {visibleMovementRows.length < movementRows.length && (
              <button type="button" onClick={() => setLogVisibleCount((count) => count + 5)}>
                See More
              </button>
            )}
          </div>
        </section>
      </div>
    );
  };

  const _renderByCategoryTab = () => (
    <div className="category-content">
      <div className="category-chart-card">
        <h3>Inventory Value by Category</h3>
        <div className="horizontal-bar-chart">
          {reportData.categoryValueData.map((item, index) => {
            const maxValue = Math.max(
              1,
              ...reportData.categoryValueData.map((c) => Number(c.value) || 0)
            );
            const safeValue = Number(item.value) || 0;
            const widthPercentage = (safeValue / maxValue) * 100;
            return (
              <div key={index} className="h-bar-row">
                <div className="h-bar-label">{item.category}</div>
                <div className="h-bar-container">
                  <div className="h-bar" style={{ width: `${widthPercentage}%` }}>
                    {widthPercentage > 20 && (
                      <span className="h-bar-inner-value">{formatCurrency(safeValue / 1000)}K</span>
                    )}
                  </div>
                </div>
                <div className="h-bar-value">{formatCurrency(safeValue / 1000)}K</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderProcurementTab = () => {
    const procurementData = reportData.procurementData || {
      procurementSpend: 0,
      purchaseOrdersCount: 0,
      delayedOrdersCount: 0,
      avgLeadTime: 0,
      receivedLeadTimeCount: 0,
      spendingOverTime: [],
      supplierPerformance: []
    };

    const compactMoney = (value) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 2 }).format(Number(value) || 0);
    const orders = [...(procurementData.orderReports || [])].sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));
    const receivingCounts = ['Pending', 'Partially Received', 'Received', 'Cancelled'].map((name, index) => ({ name, value: orders.filter((po) => po.receivingStatus === name).length, color: ['#ffb611', '#3b82f6', '#10b981', '#94a3b8'][index] }));
    const paymentCounts = ['Paid', 'Unpaid'].map((name, index) => ({ name, value: orders.filter((po) => po.paymentStatus === name).length, color: ['#10b981', '#ef5569'][index] }));
    const openOrder = (po) => setSelectedOrder(po);
    const resetPO = () => { setPoFilters({ poSearch: '', poSupplier: '', poReceiving: '', poPayment: '' }); setPoLimit(5); };
    const updatePOFilter = (key, value) => { setPoFilters((previous) => ({ ...previous, [key]: value })); setPoLimit(5); };
    const poSupplierOptions = (procurementData.supplierOptions || []).map((supplier) => ({ value: supplier, label: supplier }));
    const poReceivingOptions = ['Pending', 'Partial', 'Received', 'Cancelled'].map((status) => ({ value: status, label: status === 'Partial' ? 'Partially Received' : status }));
    const poPaymentOptions = ['Paid', 'Unpaid'].map((status) => ({ value: status, label: status }));
    const statusChart = (title, entries) => <section className="ir-summary-panel"><h3>{title}</h3><p>Distribution of purchase orders based on {title.includes('Payment') ? 'payment' : 'receiving'} status.</p><div className="ir-stock-chart-layout"><div className="ir-stock-donut"><ResponsiveContainer width="100%" height={180}><PieChart><Pie {...pieEvents} data={entries} dataKey="value" innerRadius={58} outerRadius={80}>{entries.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><RechartsTooltip {...pieTooltipProps} /></PieChart></ResponsiveContainer><div className="ir-stock-donut-total"><strong>{orders.length}</strong><span>Purchase Orders</span></div></div><div className="ir-stock-legend">{entries.map((entry) => <div key={entry.name}><i style={{ background: entry.color }} /><span>{entry.name}</span><strong>{entry.value}</strong><small>{orders.length ? (entry.value / orders.length * 100).toFixed(1) : 0}%</small></div>)}</div></div></section>;
    const poDate = (value) => value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set';
    const receivingBadge = (po) => <span className={`ir-stock-status-badge ${po.receivingStatus === 'Received' ? 'good' : po.receivingStatus === 'Partially Received' ? 'partial' : 'low'}`}>{po.receivingStatus}</span>;
    const poTable = (list, compact = false) => <>
      <div className="reports-table-wrapper"><table className={`reports-table procurement-po-table ${compact ? 'compact' : ''}`}>
        <thead><tr>{(compact ? ['PO Number', 'Supplier', 'Expected Date', 'Days', 'Receiving Status', 'Remaining', 'Action'] : ['PO Number', 'Supplier', 'Order Date', 'Expected Date', 'Total Amount', 'Receiving Status', 'Payment Status', 'Received', 'Remaining', 'Action']).map((label) => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{list.slice(0, poLimit).map((po) => <tr key={po.id || po.poNumber}>
          <td data-label="PO Number">{po.poNumber}</td><td data-label="Supplier">{po.supplier}</td>
          {!compact && <td>{poDate(po.orderDate)}</td>}
          <td data-label="Expected Date">{poDate(po.expectedDate)}</td>
          {compact ? <><td data-label="Days" className={po.daysUntil < 0 ? 'ir-po-overdue' : 'ir-po-upcoming'}>{po.daysUntil == null ? '—' : `${Math.abs(po.daysUntil)}${po.daysUntil < 0 ? ' overdue' : ' left'}`}</td><td data-label="Receiving Status">{receivingBadge(po)}</td></> : <>
            <td>{formatCurrency(po.total)}</td><td data-label="Receiving Status">{receivingBadge(po)}</td>
            <td><span className={`ir-stock-status-badge ${po.paymentStatus === 'Paid' ? 'good' : 'out'}`}>{po.paymentStatus}</span></td>
            <td title={`${po.receivedQty} / ${po.orderedQty} units`}>{po.progress == null ? 'Not recorded' : `${po.progress}%`}</td>
          </>}
          <td data-label="Remaining" title={(po.remainingItems || []).map((item) => `${item.product}: ${item.remaining}`).join('; ')}>{po.progress == null ? 'Not recorded' : `${Math.max(0, 100 - po.progress)}%`}</td>
          <td data-label="Action"><button data-view-icon-only="true" className="ir-po-view" disabled={!po.id} aria-label={`View ${po.poNumber}`} onClick={() => openOrder(po)}><ViewIcon /></button></td>
        </tr>)}{!list.length && <TableStateRow colSpan={compact ? 7 : 10} state="empty" title="No purchase orders in this view" message="Change the filters or report period to review other orders." />}</tbody>
      </table></div>
      <div className="ir-attention-footer"><span>Showing {Math.min(poLimit, list.length)} of {list.length} orders</span>{list.length > poLimit && <button onClick={() => setPoLimit((limit) => limit + 5)}>See More</button>}</div>
    </>;


    return (
      <div className="procurement-content inventory-summary-dashboard ir-stock-report ir-procurement-report">
        <div className="ir-stock-controls">
          <div className="search-box report-search-box">
            <Search size={18} color="#64748b" />
            <input aria-label="Search purchase orders" placeholder="Search PO number, supplier, product..." maxLength={SEARCH_MAX_LENGTH} value={poFilters.poSearch} onChange={(event) => updatePOFilter('poSearch', sanitizeSearchInput(event.target.value))} />
            {poFilters.poSearch && <button type="button" className="search-clear-btn" onClick={() => updatePOFilter('poSearch', '')} aria-label="Clear purchase order search"><X size={14} /></button>}
          </div>
          {renderReportDropdown({ id: 'po-supplier', value: poFilters.poSupplier, defaultLabel: 'All Suppliers', options: poSupplierOptions, onChange: (value) => updatePOFilter('poSupplier', value), ariaLabel: 'Purchase order supplier filter' })}
          {renderReportDropdown({ id: 'po-receiving', value: poFilters.poReceiving, defaultLabel: 'All Receiving Statuses', options: poReceivingOptions, onChange: (value) => updatePOFilter('poReceiving', value), ariaLabel: 'Purchase order receiving status filter' })}
          {renderReportDropdown({ id: 'po-payment', value: poFilters.poPayment, defaultLabel: 'All Payment Statuses', options: poPaymentOptions, onChange: (value) => updatePOFilter('poPayment', value), ariaLabel: 'Purchase order payment status filter' })}
          <button type="button" className="ir-filter-reset-btn" onClick={resetPO}>Reset</button>
        </div>
        <p className="ir-movement-period-note">POs created in the selected reporting period. Receiving, payment and delay information reflects current status. Cancelled orders are excluded from committed spend.</p>
        <div className="ir-procurement-kpis">
          {[
            { label: 'Procurement Spend', value: procurementData.procurementSpend >= 1000000 ? compactMoney(procurementData.procurementSpend) : formatCurrency(procurementData.procurementSpend), note: dateFilter, icon: Wallet, tone: 'purple' },
            { label: 'Total Purchase Orders', value: orders.length.toLocaleString(), note: 'In selected period', icon: ClipboardList, tone: 'blue' },
            ...receivingCounts.slice(0, 3).map((entry, index) => ({ label: ['Pending POs', 'Partially Received', 'Received POs'][index], value: entry.value, note: `${orders.length ? (entry.value / orders.length * 100).toFixed(1) : 0}% of total POs`, icon: [Clock, Truck, CheckCircle2][index], tone: ['amber', 'blue', 'green'][index] })),
            { label: 'Delayed POs', value: procurementData.delayedOrdersCount, note: `${orders.length ? (procurementData.delayedOrdersCount / orders.length * 100).toFixed(1) : 0}% of total POs`, icon: AlertTriangle, tone: 'red' }
          ].map(({ label, value, note, icon: Icon, tone }) => <div className={`summary-metric-card ir-procurement-kpi ${tone}`} key={label}><div className="ir-procurement-kpi-icon">{React.createElement(Icon, { size: 22 })}</div><div><span>{label}</span><strong title={label === 'Procurement Spend' ? formatCurrency(procurementData.procurementSpend) : String(value)}>{value}</strong><p>{note}</p></div></div>)}
        </div>
        <div className="ir-procurement-charts">
                {/* Spending Over Time Chart */}
        <section className="ir-summary-panel ir-procurement-chart-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
            <div>
              <h3>Procurement Spend Over Time</h3>
              <p>Committed procurement spend per period (cancelled orders excluded).</p>
            </div>
          </div>
          {!procurementData.spendingOverTime.length ? <InlineEmptyState icon={BarChart3} title="No procurement spend in this period" /> : <div style={{ height: '230px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={procurementData.spendingOverTime} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={compactMoney} width={72} />
                <RechartsTooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="spend" fill="#235580" radius={[4, 4, 0, 0]} maxBarSize={100} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
        </section>

          {statusChart('Purchase Order Status', receivingCounts.filter((entry) => entry.name !== 'Cancelled' || entry.value > 0))}
          {statusChart('Purchase Order Payment Status', paymentCounts)}
        <section className="ir-summary-panel"><h3>Procurement Spend by Supplier</h3><p>Top 5 suppliers with the highest procurement spend.</p>{!procurementData.supplierPerformance.length ? <InlineEmptyState icon={Truck} title="No supplier spend in this period" /> : <div className="ir-supplier-spend-list">{procurementData.supplierPerformance.slice(0, 5).map((supplier) => <div className="ir-supplier-spend-row" key={supplier.supplier}>
          <span className="ir-supplier-spend-name" title={supplier.supplier}>{supplier.supplier}</span>
          <div className="ir-supplier-spend-track" role="img" aria-label={`${supplier.supplier}: ${formatCurrency(supplier.spend)}`}><span style={{ width: `${Math.max(0, supplier.spend) / Math.max(1, ...procurementData.supplierPerformance.map((item) => item.spend)) * 100}%` }} /></div>
          <span className="ir-supplier-spend-value" title={formatCurrency(supplier.spend)}>{supplier.spend >= 1000000 ? compactMoney(supplier.spend) : formatCurrency(supplier.spend)}</span>
        </div>)}</div>}</section>
        </div>

        <section className="ir-summary-panel"><div className="ir-stock-section-head"><div><h3>Purchase Order Report</h3><p>Receiving progress and outstanding quantities by order.</p></div><button disabled={!orders.length} onClick={() => downloadTextFile('purchase-order-report.csv', csvRows([['PO Number', 'Supplier', 'Order Date', 'Expected Date', 'Total', 'Receiving Status', 'Payment Status', 'Received Quantity', 'Ordered Quantity', 'Progress %', 'Remaining Quantity', 'Remaining Items'], ...orders.map((po) => [po.poNumber, po.supplier, formatMovementDate(po.orderDate), po.expectedDate ? formatMovementDate(po.expectedDate) : '', po.total, po.receivingStatus, po.paymentStatus, po.receivedQty, po.orderedQty, po.progress ?? '', po.remainingQty ?? '', po.remainingItems.map((item) => `${item.product}: ${item.remaining}`).join('; ')])]), 'text/csv;charset=utf-8;')}><Download size={14} /> Export</button></div>{poTable(orders)}</section>
        <div className="ir-stock-rankings"><section className="ir-summary-panel"><h3>Delayed / Outstanding Purchase Orders</h3><div className="ir-stock-attention-tabs">{['delayed', 'outstanding'].map((view) => <button key={view} className={poOutstandingView === view ? 'active' : ''} onClick={() => setPoOutstandingView(view)}>{view === 'delayed' ? 'Delayed' : 'All Outstanding'}</button>)}</div>{poTable(orders.filter((po) => poOutstandingView === 'delayed' ? po.delayed : po.outstanding), true)}</section><section className="ir-summary-panel"><h3>Upcoming Receipts</h3><p>Outstanding orders expected within the next 7 days.</p>{poTable(orders.filter((po) => po.outstanding && po.daysUntil !== null && po.daysUntil >= 0 && po.daysUntil <= 7), true)}</section></div>
        {/* Supplier Performance */}
        <section className="ir-summary-panel ir-procurement-supplier-panel">
          <div className="ir-stock-section-head"><h3>Supplier Performance</h3>{procurementData.supplierPerformance.length > poLimit && <button onClick={() => setPoLimit((limit) => limit + 5)}>See More</button>}</div>
          <p>Ranked by spend in {dateFilter.toLowerCase()}. Performance reflects delayed-order rate.</p>

          <div className="reports-table-wrapper" style={{ border: 'none', marginTop: '20px' }}>
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Rank</th><th className="report-text">Supplier</th>
                  <th className="report-number text-center">Orders</th>
                  <th className="report-number">Spend</th>
                  <th className="report-number text-center">Received</th>
                  <th className="report-number text-center">Delayed</th>
                  <th className="report-number text-center">Avg Lead</th>
                  <th>Delayed Rate</th><th className="report-text text-right">Performance</th>
                </tr>
              </thead>
              <tbody>
                {procurementData.supplierPerformance.length > 0 ? (
                  procurementData.supplierPerformance.slice(0, poLimit).map((sup, index) => (
                    <tr key={sup.supplier}>
                      <td>{index + 1}</td><td style={{ fontWeight: 600 }} className="report-text">{sup.supplier}</td>
                      <td className="report-number text-center">{sup.orders}</td>
                      <td className="report-number">{formatCurrency(sup.spend)}</td>
                      <td className="report-number text-center">{sup.received}</td>
                      <td className="report-number text-center">{sup.delayed > 0 ? <span style={{ color: '#E50012' }}>{sup.delayed}</span> : sup.delayed}</td>
                      <td className="report-number text-center">{sup.avgLeadTime ? `${sup.avgLeadTime}d` : '—'}</td>
                      <td>{sup.orders ? (sup.delayed / sup.orders * 100).toFixed(1) : 0}%</td><td className="report-text text-right">
                        <span className={`ir-perf-badge ${sup.performance.replace(' ', '-').toLowerCase()}`}>
                          {sup.performance}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={9} state="empty" icon={Truck} title="No supplier performance data yet" message="Purchase orders and receiving records will build this supplier report." />
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  };

  const renderInventoryValueTab = () => (
    <div className="inventory-value-content inventory-summary-dashboard">
      <div className="ir-value-kpi-grid">
        <div className="summary-metric-card ir-movement-kpi-card active">
          <div className="ir-movement-kpi-head">
            <span>Total Inventory Value</span>
            <div className="ir-movement-kpi-icon"><Wallet size={20} /></div>
          </div>
          <strong>{formatCurrency(totalInventoryValue)}</strong>
          <p>At cost price</p>
        </div>
        <div className="summary-metric-card ir-movement-kpi-card">
          <div className="ir-movement-kpi-head">
            <span>Avg Value Per Product</span>
            <div className="ir-movement-kpi-icon"><Package size={20} /></div>
          </div>
          <strong>{formatCurrency(Math.round(averageValuePerProduct))}</strong>
          <p>Across {totalValuedSkus.toLocaleString()} SKUs</p>
        </div>
        <div className="summary-metric-card ir-movement-kpi-card">
          <div className="ir-movement-kpi-head">
            <span>Top Category Share</span>
            <div className="ir-movement-kpi-icon"><Activity size={20} /></div>
          </div>
          <strong>{Math.round(Number(topValueCategory?.share || 0))}%</strong>
          <p>{topValueCategory?.category || 'No category data'}</p>
        </div>
        <div className="summary-metric-card ir-movement-kpi-card">
          <div className="ir-movement-kpi-head">
            <span>Highest-Value SKU</span>
            <div className="ir-movement-kpi-icon"><DollarSign size={20} /></div>
          </div>
          <strong>{formatCurrency(highestValueSku?.inventoryValue || 0)}</strong>
          <p>{highestValueSku?.name || 'No products available'}</p>
        </div>
      </div>

      <div className="ir-value-overview-grid">
        <section className="ir-summary-panel ir-value-chart-panel">
          <h3>Value Distribution by Category</h3>
          <p>Share of total inventory capital per category.</p>
          <div className="ir-value-donut-shell">
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie {...pieEvents}
                  data={inventoryValueDistribution}
                  dataKey="value"
                  nameKey="category"
                  cx="50%"
                  cy="48%"
                  innerRadius={72}
                  outerRadius={116}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={5}
                >
                  {inventoryValueDistribution.map((item) => (
                    <Cell key={item.category} fill={item.fill} />
                  ))}
                </Pie>
                <RechartsTooltip {...pieTooltipProps}
                  formatter={(value, _name, payload) => {
                    const share = Number(payload?.payload?.share || 0);
                    return [`${formatCurrency(value)} (${share.toFixed(1)}%)`, 'Value'];
                  }}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #dbe3ef', boxShadow: '0 12px 30px rgba(15, 23, 42, 0.12)' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="ir-value-legend">
              {inventoryValueDistribution.map((item) => (
                <span key={item.category}>
                  <i style={{ background: item.fill }} />
                  {item.category}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="ir-summary-panel ir-value-table-panel">
          <h3>Capital Concentration</h3>
          <p>Where inventory capital is tied up, by category.</p>
          <div className="reports-table-wrapper">
            <table className="ir-movement-summary-table ir-value-summary-table">
              <thead>
                <tr>
                  <th className="report-text">Category</th>
                  <th className="report-number text-center">Units</th>
                  <th className="report-number">Value</th>
                  <th className="report-number text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {visibleValueCategories.length ? (
                  visibleValueCategories.map((item) => (
                    <tr key={item.category}>
                      <td className="report-text"><span className="product-name">{item.category}</span></td>
                      <td className="report-number text-center">{item.units.toLocaleString()}</td>
                      <td className="report-number">{formatCurrency(item.value)}</td>
                      <td className="report-number text-right">
                        <div className="ir-value-share-cell">
                          <div className="ir-value-share-bar">
                            <span style={{ width: item.share > 0 ? `${Math.max(4, Math.min(100, item.share))}%` : 0 }} />
                          </div>
                          <strong>{item.share.toFixed(1)}%</strong>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={4} state="empty" icon={Wallet} title="No category value data yet" message="Add products with categories, stock, and unit cost to calculate capital concentration." />
                )}
              </tbody>
            </table>
          </div>
          {inventoryValueByCategory.length > visibleValueCategories.length && (
            <div className="ir-attention-footer">
              <button
                type="button"
                className="ir-see-more-btn"
                onClick={() => setValueCategoryVisibleCount((count) => count + 10)}
              >
                See More
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="ir-summary-panel ir-value-products-panel">
        <h3>Highest-Value Products</h3>
        <p>Top SKUs by capital tied up in current stock.</p>
        <div className="reports-table-wrapper">
          <table className="reports-table ir-value-products-table">
            <thead>
              <tr>
                <th className="report-number text-center">#</th>
                <th className="report-text">Product</th>
                <th className="report-text">Category</th>
                <th className="report-number text-center">Stock</th>
                <th className="report-number">Unit Cost</th>
                <th className="report-number">Inventory Value</th>
                <th className="report-number text-center">% of Total</th>
                <th className="report-text">Status</th>
                <th className="report-action text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleValueProducts.length ? (
                visibleValueProducts.map((item, index) => (
                  <tr key={item.productId || item.sku || item.name}>
                    <td className="report-number text-center">{index + 1}</td>
                    <td className="report-text"><span className="product-name">{item.name}</span></td>
                    <td className="report-text">{item.category}</td>
                    <td className="report-number text-center">{item.currentStock.toLocaleString()}</td>
                    <td className="report-number">{formatCurrency(item.unitCost)}</td>
                    <td className="report-number"><strong>{formatCurrency(item.inventoryValue)}</strong></td>
                    <td className="report-number text-center">{totalInventoryValue ? `${((item.inventoryValue / totalInventoryValue) * 100).toFixed(1)}%` : '0.0%'}</td>
                    <td className="report-text"><span className={`ir-attention-badge ${item.statusTone}`}>{item.statusLabel}</span></td>
                    <td className="report-action text-center">
                      <button data-view-icon-only="true"
                        type="button"
                        className="action-icon-btn view-btn"
                        onClick={() => setSelectedProduct(item)}
                        aria-label={`View ${item.name}`}
                      >
                        <ViewIcon />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <TableStateRow colSpan={9} state="empty" icon={DollarSign} title="No inventory value data yet" message="Products need current stock and unit cost before their inventory value can be ranked." />
              )}
            </tbody>
          </table>
        </div>
        {inventoryValueProducts.length > visibleValueProducts.length && (
          <div className="ir-attention-footer">
            <button
              type="button"
              className="ir-see-more-btn"
              onClick={() => setValueProductVisibleCount((count) => count + 10)}
            >
              See More
            </button>
          </div>
        )}
      </section>
    </div>
  );

  const _renderBySupplierTab = () => (
    <div className="supplier-content">
      <div className="supplier-grid">
        {reportData.supplierData.map((supplier, index) => (
          <div key={index} className="supplier-card">
            <h4>{supplier.name}</h4>
            <div className="supplier-metrics">
              <div className="supplier-metric">
                <span className="metric-label">Products</span>
                <span className="metric-value">{supplier.products}</span>
              </div>
              <div className="supplier-metric">
                <span className="metric-label">Categories</span>
                <span className="metric-value">{supplier.categories}</span>
              </div>
              <div className="supplier-metric">
                <span className="metric-label">On-time Rate</span>
                <span className="metric-value metric-success">{supplier.onTimeRate}%</span>
              </div>
              <div className="supplier-metric">
                <span className="metric-label">Avg Lead Time</span>
                <span className="metric-value">{supplier.avgLeadTime}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="inventory-reports-container">
      {/* Smart Insights */}
      <div className="smart-insights-section sales-insights-overview">
        <div className="insights-header">
          <div className="insights-title-row">
            <div className="insights-title">
              <Lightbulb size={20} />
              Inventory Insights
            </div>
          </div>
          <p className="insights-subtitle">
            Inventory analysis and recommendations for the selected horizon.
          </p>
          <div className="insights-toolbar insights-controls">
            <div className={`insights-dropdown ${isForecastMenuOpen ? 'open' : ''} ${insightHorizon !== '7' || isForecastMenuOpen ? 'active' : ''}`}>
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
                        option.value === insightHorizon ? 'active' : ''
                      }`}
                      onClick={() => {
                        setInsightHorizon(option.value);
                        setIsForecastMenuOpen(false);
                      }}
                    >
                      {option.value === insightHorizon && (
                        <Check size={16} className="insights-dropdown-check" />
                      )}
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className={`insights-generate-btn ${hasSelectedForecast ? 'active' : ''}`}
              disabled={!hasSelectedForecast || forecastLoading || insightCooldown > 0 || isLoading || Boolean(loadError)}
              onClick={handleGenerateForecast}
            >
              <Sparkles size={16} />
              {isLoading ? 'Loading inventory...' : forecastLoading ? 'Generating...' : insightCooldown > 0 ? `Try again in ${insightCooldown}s` : 'Generate Insights'}
            </button>
          </div>
        </div>

        {forecastError && <div className="insights-error">{forecastError}</div>}

        {isLoading ? (
          <LoadingSkeleton rows={3} label="Loading inventory for insights" />
        ) : loadError && !reportRead.hasData ? (
          <SystemState state="error" title="Inventory data is not ready" message={loadError} actionLabel="Retry report" onAction={() => reportRead.reload()} />
        ) : forecastError && !forecastData?.items?.length && !forecastLoading ? (
          <SystemState state="error" title="Inventory insights could not be generated" message={forecastError} actionLabel={insightCooldown > 0 ? undefined : 'Retry insights'} onAction={insightCooldown > 0 ? undefined : handleGenerateForecast} />
        ) : forecastLoading ? (
          <InsightLoader subject="inventory" />
        ) : forecastData?.items?.length ? (
          <div className="insight-dashboard sales-insight-dashboard">
            <div className="insight-executive-grid sales-insight-kpis">
              <div className="insight-kpi sales-insight-kpi">
                <span>Products Analyzed</span>
                <strong>{insightCounts.all.toLocaleString()}</strong>
              </div>
              <div className="insight-kpi sales-insight-kpi danger">
                <span>Critical Risks</span>
                <strong>{insightCounts.critical.toLocaleString()}</strong>
              </div>
              <div className="insight-kpi sales-insight-kpi">
                <span>Top Opportunity</span>
                <strong>{topInsightOpportunity?.productName || 'N/A'}</strong>
              </div>
              <div className="insight-kpi sales-insight-kpi">
                <span>Suggested Reorder</span>
                <strong>{totalSuggestedReorder.toLocaleString()}</strong>
              </div>
            </div>

            <div className="insight-visual-row sales-insight-visual-row">
              <section className="insight-visual-panel sales-insight-panel">
                <div className="insight-panel-head sales-insight-panel-head">
                  <div>
                    <span>Risk Distribution</span>
                    <strong>{selectedForecastLabel}</strong>
                  </div>
                </div>
                <div className="insight-risk-bars sales-demand-bars">
                  {insightRiskBuckets.map((bucket) => (
                    <button
                      key={bucket.key}
                      type="button"
                      className={`insight-risk-bar sales-demand-bar ${bucket.tone} ${insightPriorityFilter === bucket.key ? 'active' : ''}`}
                      onClick={() => setInsightPriorityFilter(bucket.key)}
                    >
                      <div>
                        <span>{bucket.label}</span>
                        <strong>{bucket.count}</strong>
                      </div>
                      <div className="sales-demand-track">
                        <i style={{ width: bucket.count > 0 ? `${Math.max(8, (bucket.count / maxRiskBucketCount) * 100)}%` : 0 }} />
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="insight-visual-panel sales-insight-panel highlight">
                <div className="insight-panel-head sales-insight-panel-head">
                  <div>
                    <span>Action Mix</span>
                    <strong>{totalSuggestedReorder.toLocaleString()} units</strong>
                  </div>
                </div>
                <p>{forecastData.summary || 'Inventory risk has been analyzed for the selected horizon.'}</p>
                <div className="insight-action-meter sales-insight-action-mix">
                  {insightRiskBuckets.map((bucket) => (
                    <span
                      key={bucket.key}
                      className={bucket.tone}
                      style={{ flexGrow: Math.max(bucket.count, 0.35) }}
                      title={`${bucket.label}: ${bucket.count}`}
                    />
                  ))}
                </div>
                <div className="insight-action-legend sales-insight-action-legend">
                  {insightRiskBuckets.map((bucket) => (
                    <span key={bucket.key}><i className={bucket.tone} />{bucket.label}</span>
                  ))}
                </div>
              </section>
            </div>

            <div className="insight-table-panel sales-insight-table-panel">
              <div className="insight-table-toolbar sales-insight-table-head">
                <div>
                  <h4>Prioritized Product Insights</h4>
                  <p>Showing {Math.min(insightVisibleCount, filteredInsightRows.length)} of {filteredInsightRows.length} insights</p>
                </div>
                <div className="insight-filter-pills sales-insight-filter-pills">
                  {insightFilterOptions.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      className={insightPriorityFilter === option.key ? 'active' : ''}
                      onClick={() => setInsightPriorityFilter(option.key)}
                    >
                      {option.label}
                      <span>{option.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="insight-table-wrap reports-table-wrapper">
                <table className="reports-table insight-priority-table sales-insight-table">
                  <thead>
                    <tr>
                      <th className="report-text">Product</th>
                      <th className="report-text">Category</th>
                      <th className="report-text">Status</th>
                      <th className="report-text">Key Metric</th>
                      <th className="report-text">Recommended Action</th>
                      <th className="report-text text-center">Priority</th>
                      <th className="report-action text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInsightRows.length ? (
                      filteredInsightRows.slice(0, insightVisibleCount).map((item) => (
                        <tr key={item.productId || item.sku || item.productName}>
                          <td className="report-text">
                            <div className="product-cell">
                              <span className="product-name">{item.productName}</span>
                              <span className="sku-text">{item.sku || 'N/A'}</span>
                            </div>
                          </td>
                          <td className="report-text">{item.category || 'Uncategorized'}</td>
                          <td className="report-text">
                            <span className={`insight-demand-pill ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                              {item.demandLevel || 'Moderate'} Demand
                            </span>
                          </td>
                          <td className="report-text">
                            <div className="insight-key-metric sales-insight-confidence">
                              <strong>{item.probability}% risk</strong>
                              <span>{item.currentStock} on hand / reorder {item.reorderLevel}</span>
                            </div>
                          </td>
                          <td className="report-text">
                            <span className="insight-row-action sales-insight-row-action">{item.recommendation}</span>
                          </td>
                          <td className="report-text text-center">
                            <span className={`insight-priority-badge ${item.priority.tone}`}>
                              {item.priority.label}
                            </span>
                          </td>
                          <td className="report-action text-center">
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
                      <TableStateRow colSpan={7} state="empty" icon={Lightbulb} title="No insights match this priority" message="View all priorities to return to the complete insight list." actionLabel="View all priorities" onAction={() => setInsightPriorityFilter('all')} actionIcon={X} />
                    )}
                  </tbody>
                </table>
              </div>
            <div className="ir-attention-footer insight-display-footer">
              <span aria-live="polite">Showing {Math.min(insightVisibleCount, filteredInsightRows.length)} of {filteredInsightRows.length} insights</span>
              {insightVisibleCount < filteredInsightRows.length && <button type="button" onClick={() => setInsightVisibleCount((count) => count + 10)}>See More</button>}
            </div>
            </div>
          </div>
        ) : (
          <SystemState
            state="empty"
            icon={Lightbulb}
            title="No inventory insights generated yet"
            message="Select a forecast horizon, then use Generate Insights beside Horizon to identify stockout risk and recommended actions."
            supportingTitle="Insights use current inventory and movement history"
            supportingMessage="Products without enough history are labeled clearly instead of receiving placeholder forecasts."
            supportingIcon={Package}
          />
        )}
      </div>

      {selectedInsight && (() => {
        const catalogSnapshot = getCatalogSnapshot(selectedInsight);
        const supplierLabel = selectedInsight.supplier || catalogSnapshot?.supplier || 'Unknown';
        const currentStock = Number(
          selectedInsight.currentStock
          ?? catalogSnapshot?.currentQty
          ?? catalogSnapshot?.currentStock
          ?? 0
        );
        const reorderLevel = Number(selectedInsight.reorderLevel ?? catalogSnapshot?.reorderLevel ?? 0);
        const reorderQty = Number(selectedInsight.maxStock ?? catalogSnapshot?.maxStock ?? 0);
        const costValue = Number(selectedInsight.cost ?? catalogSnapshot?.cost ?? 0);
        const categoryLabel = selectedInsight.category || catalogSnapshot?.category || 'Uncategorized';
        const unitLabel = selectedInsight.unit || catalogSnapshot?.unit || 'unit';
        const modalHorizon = Number(forecastData?.forecastDays || insightHorizon || 7);
        const probabilityTrend = getTrendSeries(selectedInsight).slice(0, modalHorizon);
        const salesSeries = getRecentSalesHistory(selectedInsight, modalHorizon);
        const demandChartData = probabilityTrend.map((value, idx) => ({
          day: `Day ${idx + 1}`,
          value: Math.round(Number(value || 0))
        }));
        const salesChartData = salesSeries.map((point, idx) => ({
          day: `Day ${idx + 1}`,
          value: Math.round(Number(point.value || 0))
        }));
        const maxSales = Math.max(...salesChartData.map((point) => point.value), 1);
        const hasRecentSalesData = salesSeries.some((point) => point.value > 0);
        const riskScore = Math.max(0, Math.min(100, Math.round(Number(selectedInsight.probability || 0))));
        const priority = getInsightPriority(selectedInsight);
        const forecastDemand = Math.max(
          0,
          Math.round(Number(selectedInsight.forecastDemand ?? selectedInsight.predictedDemand ?? selectedInsight.demandForecast ?? 0))
        );
        const suggestedReorder = Math.max(
          0,
          Math.round(Number(selectedInsight.suggestedReorderQty ?? selectedInsight.suggestedOrderQty ?? reorderQty ?? 0))
        );

        const action = insightNextStep({ ...selectedInsight, forecastDays: modalHorizon }, catalogSnapshot, suggestedReorder);
        const productMovements = reportMovementHistory.filter((movement) => (catalogSnapshot?.productId && movement.productId === catalogSnapshot.productId) || (selectedInsight.sku && movement.code === selectedInsight.sku)).sort((a, b) => new Date(b.date) - new Date(a.date));
        const recentMovements = productMovements.slice(0, 7);
        const saleMovements = productMovements.filter((movement) => movement.source === 'POS Sale' || movement.reason === 'Sale');
        const observedStart = dateFilter === 'All Time' ? (productMovements.at(-1)?.date || null) : reportData.reportPeriod?.start;
        const observedDays = observedStart ? Math.max(1, Math.ceil((Math.min(Date.now(), new Date(reportData.reportPeriod?.end || Date.now()).getTime()) - new Date(observedStart).getTime()) / 86400000)) : null;
        const averageMonthlySales = observedDays ? saleMovements.reduce((sum, movement) => sum + Math.abs(parseNumericQuantity(movement.quantity)), 0) / observedDays * 30 : null;

        return (
          <div className="insight-modal-overlay" onClick={() => setSelectedInsight(null)}>
            <div className="insight-modal insight-modal-showcase" role="dialog" aria-modal="true" aria-label="Product inventory insight" tabIndex={-1} onKeyDown={(event) => { if (event.key === 'Escape') setSelectedInsight(null); }} onClick={(event) => event.stopPropagation()}>
              <button type="button" className="insight-plain-close" aria-label="Close insight" onClick={() => setSelectedInsight(null)}><X size={20} /></button>
              <div className={`insight-showcase-hero ${priority.tone}`}>
                <div className="insight-showcase-title">
                  <span className={`insight-priority-badge ${priority.tone}`}>{priority.label}</span>
                  <h3>{selectedInsight.productName}</h3>
                  <p>{selectedInsight.sku || 'N/A'} · {categoryLabel} · {modalHorizon}-day forecast</p>
                </div>

                <div className="insight-showcase-risk">
                  <span>Stockout Risk</span>
                  <strong>{riskScore}%</strong>
                  <div className="insight-showcase-risk-track">
                    <i style={{ width: `${riskScore}%` }} />
                  </div>
                </div>
                <div className="insight-hero-stat"><span>Demand Forecast ({modalHorizon} days)</span><strong>{forecastDemand.toLocaleString()} {unitLabel}</strong></div>
                <div className="insight-hero-stat"><span>Recommended Reorder</span><strong>{suggestedReorder.toLocaleString()} {unitLabel}</strong></div>
              </div>

              <div className="insight-showcase-metrics">
                <div>
                  <span>On hand</span>
                  <strong>{Math.max(0, currentStock)} {unitLabel}</strong>
                </div>
                <div>
                  <span>Reorder point</span>
                  <strong>{reorderLevel} {unitLabel}</strong>
                </div>
                <div><span>Average Monthly Sales</span><strong>{averageMonthlySales === null ? 'Not enough history' : `${averageMonthlySales.toFixed(1)} units`}</strong></div>
                <div><span>Unit Cost</span><strong>{formatCurrency(costValue)}</strong></div>
                <div><span>Suggested Order Value</span><strong>{formatCurrency(suggestedReorder * costValue)}</strong></div>
              </div>
              <div className="insight-showcase-layout"><InsightStockProjection stock={currentStock} demand={forecastDemand} reorder={reorderLevel} days={modalHorizon} />
                <section className="insight-story-panel">
                  <section className="insight-next-step-card"><div className="insight-next-step-heading"><span className="insight-next-step-icon"><AlertTriangle size={19} /></span><div className="insight-modal-section-title">Recommended Next Step</div></div>
                  <div className="insight-modal-recommendation insight-showcase-recommendation">
                    <Lightbulb size={16} />
                    <span>{action.message}</span>
                  </div>
                  <ul className="insight-next-step-details">
                    <li>Review forecast demand of {forecastDemand.toLocaleString()} units over the next {modalHorizon} days against {currentStock.toLocaleString()} units on hand and the reorder point of {reorderLevel.toLocaleString()} units.</li>
                    <li>{action.kind === 'purchase'
                      ? `Review the suggested ${action.quantity.toLocaleString()} units and estimated order value of ${formatCurrency(action.quantity * costValue)}. Confirm the supplier, unit cost and expected delivery date before submitting.`
                      : action.kind === 'adjust'
                        ? 'Count physical stock and compare it with recorded receipts and sales. Record only a verified difference and include the adjustment reason.'
                        : 'Check recent receipts, sales and adjustments in Stock Movement before deciding whether replenishment is needed.'}</li>
                    <li>{action.kind === 'purchase'
                      ? 'Check outstanding purchase orders to avoid duplicate replenishment. You can edit all pre-filled details in the purchase order workflow.'
                      : 'Review the forecast again after new sales or stock changes to keep the next action aligned with current inventory.'}</li>
                  </ul>
                  <button type="button" className="forecast-btn insight-context-action" disabled={!action.productId} onClick={() => runInsightNextStep(navigate, action, catalogSnapshot, selectedInsight)}>{action.label}</button></section>

                  <div className="insight-modal-meta insight-showcase-meta"><h4>Product Information</h4>
                    <div><span>SKU</span><strong>{selectedInsight.sku || 'Not recorded'}</strong></div>
                    <div><span>Category</span><strong>{categoryLabel}</strong></div>
                    <div><span>Current Stock</span><strong>{currentStock} {unitLabel}</strong></div>
                    <div><span>Reorder Point</span><strong>{reorderLevel} {unitLabel}</strong></div>
                    <div><span>Unit Cost</span><strong>{formatCurrency(costValue)}</strong></div>
                    <div><span>Supplier</span><strong>{supplierLabel}</strong></div>
                  </div>
                <InsightSummary bullets={[
                    `Current stock (${currentStock}) is ${currentStock < reorderLevel ? 'below' : currentStock === reorderLevel ? 'at' : 'above'} the reorder point (${reorderLevel}) and ${currentStock < forecastDemand ? 'is insufficient' : 'is sufficient'} to meet forecast demand of ${forecastDemand} units within the next ${modalHorizon} days.`,
                    averageMonthlySales === null ? 'Not enough recorded sales history to estimate average monthly sales.' : `Average monthly sales are ${averageMonthlySales.toFixed(1)} units, based on recorded sales in this report period.`,
                    `Estimated stockout risk is ${riskScore}% over the next ${modalHorizon} days.`,
                    action.kind === 'purchase' ? `Recommended to order ${action.quantity.toLocaleString()} units (${formatCurrency(action.quantity * costValue)})${supplierLabel && supplierLabel !== 'Unknown' ? ` from ${supplierLabel}` : ''} to replenish inventory. Review supplier and pricing before submitting.` : action.message,
                    selectedInsight.volatilityTag === 'seasonal_volatile' ? `${getVolatilityLevel(selectedInsight.volatilityScore)}: demand may fluctuate across the forecast period.` : null
                  ]} /></section>

                <section className="insight-analytics-panel">
                  <div className="insight-analysis-card"><div className="insight-mini-chart-head">
                    <div>
                      <span>Demand Risk Trend</span>
                      <strong>{modalHorizon} days</strong>
                    </div>
                    <span className="insight-mini-chip">{riskScore}% current</span>
                  </div>
                  <div className="insight-chart-card line-chart showcase">
                    <div ref={demandChartRef} className="insight-recharts-shell showcase">
                      {insightChartWidths.demand > 0 && (
                        <RechartsLineChart
                          width={insightChartWidths.demand}
                          height={155}
                          data={demandChartData}
                          margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                        >
                          <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                          <XAxis
                            dataKey="day"
                            axisLine={{ stroke: '#9CA3AF' }}
                            tickLine={{ stroke: '#9CA3AF' }}
                            tick={{ fill: '#8B94A6', fontSize: 12 }}
                          />
                          <YAxis
                            domain={[0, 100]}
                            axisLine={{ stroke: '#9CA3AF' }}
                            tickLine={{ stroke: '#9CA3AF' }}
                            tick={{ fill: '#8B94A6', fontSize: 12 }}
                            tickFormatter={(value) => `${value}%`}
                          />
                          <RechartsTooltip
                            content={<InventoryInsightTooltip valueFormatter={(value) => `Risk : ${value}%`} />}
                            cursor={{ stroke: '#1E3A5F', strokeDasharray: '4 4' }}
                            wrapperStyle={{ outline: 'none' }}
                          />
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke="#1E3A5F"
                            strokeWidth={3}
                            dot={{ r: 4, fill: '#1E3A5F' }}
                            activeDot={{ r: 6, fill: '#F59E0B', stroke: '#1E3A5F', strokeWidth: 2 }}
                          />
                        </RechartsLineChart>
                      )}
                    </div>
                  </div>

                  </div><div className="insight-analysis-card"><div className="insight-mini-chart-head">
                    <div>
                      <span>Recent Sales History</span>
                      <strong>{modalHorizon} days</strong>
                    </div>
                    <span className="insight-mini-chip">{hasRecentSalesData ? 'Live movement data' : 'No movement data'}</span>
                  </div>
                  <div className="insight-chart-card line-chart showcase">
                    <div ref={salesChartRef} className="insight-recharts-shell showcase">
                      {insightChartWidths.sales > 0 && (
                        <BarChart
                          width={insightChartWidths.sales}
                          height={155}
                          data={salesChartData}
                          margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                        >
                          <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                          <XAxis
                            dataKey="day"
                            axisLine={{ stroke: '#9CA3AF' }}
                            tickLine={{ stroke: '#9CA3AF' }}
                            tick={{ fill: '#8B94A6', fontSize: 12 }}
                          />
                          <YAxis
                            domain={[0, maxSales]}
                            allowDecimals={false}
                            axisLine={{ stroke: '#9CA3AF' }}
                            tickLine={{ stroke: '#9CA3AF' }}
                            tick={{ fill: '#8B94A6', fontSize: 12 }}
                          />
                          <RechartsTooltip
                            content={<InventoryInsightTooltip valueFormatter={(value) => `Sales : ${value}`} />}
                            cursor={{ stroke: '#1E3A5F', strokeDasharray: '4 4' }}
                            wrapperStyle={{ outline: 'none' }}
                          />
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


              <section className="insight-recent-movements"><h4>Stock Movement <small>Latest 7 records in the report period</small></h4><div className="reports-table-wrapper"><table><thead><tr>{['Date & Time', 'Type', 'Quantity', 'Previous Stock', 'New Stock', 'Source / Reason', 'Reference', 'Processed By'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{recentMovements.map((movement) => <tr key={movement.id}><td><span>{new Date(movement.date).toLocaleDateString()}</span><small className="insight-movement-time">{new Date(movement.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></td><td>{movement.type}</td><td>{movement.quantity}</td><td>{movement.previousStock ?? 'Not recorded'}</td><td>{movement.resultingStock ?? 'Not recorded'}</td><td>{movement.source || 'Not recorded'}<small className="ir-stock-sku">{movement.reason}</small></td><td><span className="insight-movement-reference" title={movement.reference} aria-label={movement.reference}>{/^[a-f0-9]{24}$/i.test(movement.reference || '') ? `${movement.reference.slice(0, 6)}…${movement.reference.slice(-6)}` : movement.reference}</span></td><td>{movement.performedBy}</td></tr>)}{!recentMovements.length && <TableStateRow colSpan={8} state="empty" title="No product movements in this period" message="Choose another report period to see historical records." />}</tbody></table></div></section>
            </div>
          </div>
        );
      })()}

      {selectedProduct && (
        <div className="insight-modal-overlay" onClick={() => setSelectedProduct(null)}>
          <div className="insight-modal ir-product-modal ir-product-modal-shell" onClick={(event) => event.stopPropagation()}>
            <div className="ir-product-modal-scroll">
            <div className="insight-modal-header">
              <div>
                <h3>{selectedProduct.name}</h3>
                <p>{selectedProduct.sku || selectedProduct.catalogProductId || 'No SKU'} · {selectedProduct.category || 'Uncategorized'}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn5"
                title="Close"
                onClick={() => setSelectedProduct(null)}
              >
                <X size={18} />
              </button>
            </div>
            {(() => {
              const recentMovement = getRecentMovementForProduct(selectedProduct);
              const suggestedReorderQty = getSuggestedReorderQuantity(selectedProduct);
              const pendingPOQty = Math.max(0, Number(selectedProduct.pendingPurchaseOrderQty || 0));
              return (
                <>
                  <div className="ir-product-action-summary">
                    <span className={`ir-attention-badge ${selectedProduct.statusTone || 'low'}`}>{selectedProduct.statusLabel || selectedProduct.status || 'Review'}</span>
                    <p>{getProductActionReason(selectedProduct)}</p>
                  </div>
                  <div className="ir-product-detail-grid">
                    <div><span>Current stock</span><strong>{Number(selectedProduct.currentStock || 0).toLocaleString()}</strong></div>
                    <div><span>Stock status</span><strong>{selectedProduct.statusLabel || selectedProduct.status || 'Review'}</strong></div>
                    <div><span>Reorder level</span><strong>{Number(selectedProduct.minimumLevel || 0).toLocaleString()}</strong></div>
                    <div><span>Suggested reorder</span><strong>{suggestedReorderQty.toLocaleString()}</strong></div>
                    <div><span>Pending PO quantity</span><strong>{pendingPOQty ? `${pendingPOQty.toLocaleString()} unit${pendingPOQty === 1 ? '' : 's'}${selectedProduct.pendingPurchaseOrderCount ? ` across ${selectedProduct.pendingPurchaseOrderCount} PO${selectedProduct.pendingPurchaseOrderCount === 1 ? '' : 's'}` : ''}` : 'None'}</strong></div>
                    {typeof selectedProduct.idleDays === 'number' && <div><span>Days since last movement</span><strong>{selectedProduct.idleDays.toLocaleString()}</strong></div>}
                    {typeof selectedProduct.reportWindow === 'number' && <div><span>Data window</span><strong>Last {selectedProduct.reportWindow} days</strong></div>}
                    <div><span>Recent movement</span><strong>{recentMovement ? `${recentMovement.type} ${recentMovement.quantity} · ${formatMovementDate(recentMovement.date)}` : 'No movement in report period'}</strong></div>
                    <div><span>Unit cost</span><strong>{formatCurrency(selectedProduct.unitCost)}</strong></div>
                    <div><span>Inventory value</span><strong>{formatCurrency(selectedProduct.inventoryValue)}</strong></div>
                    <div><span>Supplier</span><strong>{selectedProduct.supplier || 'Unknown'}</strong></div>
                  </div>
                  <div className="ir-product-next-actions">
                    <button type="button" className="forecast-btn" onClick={() => handleCreatePOForProduct(selectedProduct)}><Truck size={15} />Create Purchase Order</button>
                    <button type="button" className="forecast-btn ghost" onClick={() => handleAdjustStockForProduct(selectedProduct)}><SlidersHorizontal size={15} />Adjust Stock</button>
                  </div>
                </>
              );
            })()}
            </div>
          </div>
        </div>
      )}

      {selectedOrder && <PurchaseOrderReportDialog order={selectedOrder} onClose={() => setSelectedOrder(null)} formatCurrency={formatCurrency} />}

      {selectedMovement && (
        <div className="insight-modal-overlay" onClick={() => setSelectedMovement(null)}>
          <div className="insight-modal ir-product-modal ir-movement-record-modal" role="dialog" aria-modal="true" aria-label="Stock movement details" onKeyDown={(event) => { if (event.key === 'Escape') setSelectedMovement(null); }} onClick={(event) => event.stopPropagation()}>
            <div className="insight-modal-header">
              <div>
                <h3>{selectedMovement.product}</h3>
                <p>{selectedMovement.code || 'No SKU'} · {selectedMovement.type}</p>
              </div>
              <button
                type="button"
                className="modal-close-btn5"
                title="Close"
                onClick={() => setSelectedMovement(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="movement-detail-body">
              <div className="movement-balance-summary">
                {[['Previous stock', selectedMovement.previousStock ?? 'Not recorded'], ['Movement', selectedMovement.quantity], ['Resulting stock', selectedMovement.resultingStock ?? 'Not recorded']].map(([label, value]) => <div key={label}><span>{label}</span><strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong></div>)}
              </div>
              <section className="movement-detail-section">
                <h4>Transaction details</h4>
                <dl className="movement-detail-fields">
                  {[['Date and time', new Date(selectedMovement.date).toLocaleString()], ['Movement type', selectedMovement.type], ['Source', selectedMovement.source], ['Reason', selectedMovement.reason], ['Reference', selectedMovement.referenceLabel], ['Processed by', selectedMovement.performerName], ['Email', selectedMovement.performerEmail || 'Not recorded']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not recorded'}</dd></div>)}
                </dl>
                {selectedMovement.notes && <div className="movement-detail-notes"><span>Notes</span><p>{selectedMovement.notes}</p></div>}
              </section>
              <section className="movement-detail-section">
                <h4>Current inventory</h4><p className="movement-detail-caption">Current product values, separate from the balances recorded above.</p>
                <dl className="movement-detail-fields">
                  {[['Stock on hand', selectedMovement.currentStock.toLocaleString()], ['Stock status', selectedMovement.statusLabel], ['Category', selectedMovement.category || 'Uncategorized'], ['Reorder level', selectedMovement.minimumLevel.toLocaleString()], ['Unit cost', formatCurrency(selectedMovement.unitCost)], ['Inventory value', formatCurrency(selectedMovement.inventoryValue)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </section>
            </div>
            <div className="movement-detail-footer">
              <button type="button" onClick={() => setSelectedMovement(null)}>Close</button>
              {selectedMovement.sourceUrl && <button type="button" className="movement-source-button" onClick={() => navigate(selectedMovement.sourceUrl)}>Open related record</button>}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="report-tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('summary')}
        >
          <Clock size={16} />
          Summary
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'stockStatus' ? 'active' : ''}`}
          onClick={() => setActiveTab('stockStatus')}
        >
          <TrendingDown size={16} />
          Stock Status
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'stockMovement' ? 'active' : ''}`}
          onClick={() => setActiveTab('stockMovement')}
        >
          <TrendingUp size={16} />
          Stock Movement
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'procurement' ? 'active' : ''}`}
          onClick={() => setActiveTab('procurement')}
        >
          <BarChart3 size={16} />
          Procurement
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'inventoryValue' ? 'active' : ''}`}
          onClick={() => setActiveTab('inventoryValue')}
        >
          <FileText size={16} />
          Inventory Value
        </button>
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        {loadError && reportRead.hasData && <SystemState state="error" compact title="Inventory report may be out of date" message={loadError} actionLabel="Retry report" onAction={reportRead.reload} />}
        {isLoading ? (
          <LoadingSkeleton rows={8} label="Loading inventory report" />
        ) : loadError && !reportRead.hasData ? (
          <SystemState state="error" title="Inventory report could not be loaded" message={loadError} actionLabel="Retry report" onAction={() => reportRead.reload()} />
        ) : (
          <>
        {activeTab === 'summary' && renderSummaryTab()}
        {activeTab === 'stockStatus' && renderStockStatusTab()}
        {activeTab === 'stockMovement' && renderStockMovementsTab()}
        {activeTab === 'procurement' && renderProcurementTab()}
        {activeTab === 'inventoryValue' && renderInventoryValueTab()}
          </>
        )}
      </div>
    </div>
  );
};

export default InventoryReports;
