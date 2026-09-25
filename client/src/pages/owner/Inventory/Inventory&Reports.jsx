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
  Eye,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  RefreshCw,
  Wallet,
  ClipboardList,
  Truck
} from 'lucide-react';
import '../CSS/Inventoryreports.css';
import '../CSS/CompactReports.css';
import { inventoryReportAPI, insightsAPI } from '../../../services/api';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { InlineEmptyState, LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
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
  const [activeTab, setActiveTab] = useState('summary');
  const [selectedCategory, _setSelectedCategory] = useState('all');
  const [_isCategoryMenuOpen, _setIsCategoryMenuOpen] = useState(false);
  const [isMovementTypeMenuOpen, setIsMovementTypeMenuOpen] = useState(false);
  const [lowStockSearchTerm, _setLowStockSearchTerm] = useState('');
  const [movementSearchTerm, setMovementSearchTerm] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const dateFilter = 'Last 30 Days';
  const [insightHorizon, setInsightHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const { processing: forecastLoading, cooldown: insightCooldown, run: runForecast } = useInsightAction();
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  const [insightPriorityFilter, setInsightPriorityFilter] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [attentionVisibleCount, setAttentionVisibleCount] = useState(10);
  const [categoryVisibleCount, setCategoryVisibleCount] = useState(10);
  const [valueCategoryVisibleCount, setValueCategoryVisibleCount] = useState(5);
  const [valueProductVisibleCount, setValueProductVisibleCount] = useState(10);
  const [fastestVisibleCount, setFastestVisibleCount] = useState(5);
  const [noMovementVisibleCount, setNoMovementVisibleCount] = useState(5);
  const [lowMovementVisibleCount, setLowMovementVisibleCount] = useState(5);
  const [logVisibleCount, setLogVisibleCount] = useState(5);
  const [selectedMovement, setSelectedMovement] = useState(null);
  const [insightChartWidths, setInsightChartWidths] = useState({ demand: 0, sales: 0 });
  const demandChartRef = useRef(null);
  const salesChartRef = useRef(null);
  const reportRead = useCachedQuery('inventory-report', { dateFilter }, () => inventoryReportAPI.getReport({ dateFilter }), { fallback: {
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

  const downloadInsightReport = (item) => {
    const rows = [
      ['Product', item.productName],
      ['SKU', item.sku || 'N/A'],
      ['Unit', item.unit || 'unit'],
      ['Current Stock', item.currentStock],
      ['Reorder Level', item.reorderLevel],
      ['Suggested Reorder Qty', item.suggestedReorderQty],
      ['Urgency', item.urgencyLabel || 'Monitor'],
      ['Probability', `${item.probability}%`],
      ['Forecast Demand', item.forecastDemand],
      ['Narrative', item.narrative],
      ['Recommendation', item.recommendation]
    ];
    const csv = csvRows(rows);
    downloadTextFile(
      `inventory-insight-${item.sku || item.productId || 'report'}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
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
      <div className="sales-header-actions">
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
  }, [setHeaderActions, forecastData, insightHorizon]);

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
      normalizeText(movement.performedBy).includes(query)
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

      return {
        ...item,
        currentStock,
        minimumLevel,
        maximumLevel,
        unitCost,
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
  const replacementRecords = Array.isArray(reportData?.replacementHistory)
    ? reportData.replacementHistory
    : Array.isArray(reportData?.itemReplacements)
      ? reportData.itemReplacements
      : [];
  const itemReplacedCount = Math.max(0, Number(
    reportData?.itemReplacedCount
    ?? reportData?.summary?.itemReplaced
    ?? reportData?.summary?.itemReplacements
    ?? reportData?.summary?.replacementItems
    ?? replacementRecords.length
    ?? 0
  ) || 0);
  const replacementCountsByCategory = replacementRecords.reduce((counts, item) => {
    const category = item?.category || item?.productCategory || 'Uncategorized';
    counts.set(category, (counts.get(category) || 0) + 1);
    return counts;
  }, new Map());
  const fallbackStockStatusByCategory = Array.from(
    inventoryItems.reduce((groups, item) => {
      const category = item.category || 'Uncategorized';
      const current = groups.get(category) || {
        category,
        products: 0,
        sufficient: 0,
        low: 0,
        out: 0,
        replaced: replacementCountsByCategory.get(category) || 0
      };
      const status = getInventoryStatus(item);

      current.products += 1;
      if (status.tone === 'good') current.sufficient += 1;
      if (status.tone === 'low') current.low += 1;
      if (status.tone === 'out') current.out += 1;
      groups.set(category, current);
      return groups;
    }, new Map()).values()
  );
  const stockStatusByCategory = (
    Array.isArray(reportData?.stockStatusByCategory) && reportData.stockStatusByCategory.length
      ? reportData.stockStatusByCategory
      : fallbackStockStatusByCategory
  ).sort((a, b) => String(a?.category || '').localeCompare(String(b?.category || '')));
  const movementRecords = Array.isArray(reportData?.movementHistory) ? reportData.movementHistory : [];
  const movementTypeLabel = movementTypeOptions.find((option) => option.value === movementTypeFilter)?.label || 'All Types';
  const movementDateWindow = Math.max(
    30,
    ...movementRecords.map((movement) => {
      const parsed = movement?.date ? new Date(movement.date) : null;
      if (!parsed || Number.isNaN(parsed.getTime())) return 0;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      parsed.setHours(0, 0, 0, 0);
      const diffDays = Math.round((today.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24));
      return diffDays + 1;
    })
  );

  const normalizedMovementRecords = movementRecords.map((movement, index) => {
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
      dateKey: validDate ? validDate.toISOString().slice(0, 10) : '',
      productName,
      sku,
      movementType
    };
  });

  const filteredNormalizedMovementRecords = normalizedMovementRecords.filter((movement) => {
    if (movementTypeFilter === 'all') return true;
    const normalizedType = normalizeText(movement.movementType);
    if (movementTypeFilter === 'stock-in') return normalizedType === 'stock in';
    if (movementTypeFilter === 'stock-out') return normalizedType === 'stock out';
    if (movementTypeFilter === 'adjustment') return normalizedType === 'adjustment';
    return true;
  });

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

    summary.activeProductKeys.add(`${normalizeText(movement.productName)}|${normalizeText(movement.sku)}`);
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
  const movementToday = new Date();
  movementToday.setHours(0, 0, 0, 0);
  for (let i = movementDateWindow - 1; i >= 0; i -= 1) {
    const date = new Date(movementToday);
    date.setDate(movementToday.getDate() - i);
    const key = date.toISOString().slice(0, 10);
    movementDateBuckets.set(key, {
      key,
      label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      stockIn: 0,
      stockOut: 0,
      adjustment: 0
    });
  }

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
    1,
    ...movementTrendData.flatMap((entry) => [entry.stockIn, entry.stockOut, entry.adjustment]).map((value) => Number(value) || 0)
  );

  const productMovementMap = filteredNormalizedMovementRecords.reduce((groups, movement) => {
    const groupKey = `${normalizeText(movement.productName)}|${normalizeText(movement.sku)}`;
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
    current.total += movement.quantityValue;

    if (!current.lastMovementDate || (movement.dateObject && movement.dateObject > current.lastMovementDate)) {
      current.lastMovementDate = movement.dateObject;
    }

    groups.set(groupKey, current);
    return groups;
  }, new Map());

  const rankedMovementProducts = Array.from(productMovementMap.values())
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.product.localeCompare(b.product);
    });

  const allInventoryMovementRows = inventoryItems.map((item) => {
    const lookupKey = `${normalizeText(item?.name)}|${normalizeText(item?.sku)}`;
    const movementRow = productMovementMap.get(lookupKey);
    const currentStock = Math.max(0, Number(item?.currentQty ?? item?.currentStock ?? 0));
    const lastMovementDate = movementRow?.lastMovementDate || null;
    const idleDays = lastMovementDate
      ? Math.max(0, Math.round((movementToday.getTime() - new Date(lastMovementDate).setHours(0, 0, 0, 0)) / (1000 * 60 * 60 * 24)))
      : movementDateWindow;

    return {
      key: lookupKey,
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
    .filter((item) => item.total === 0)
    .sort((a, b) => {
      if (b.idleDays !== a.idleDays) return b.idleDays - a.idleDays;
      if (b.onHand !== a.onHand) return b.onHand - a.onHand;
      return a.product.localeCompare(b.product);
    });
  const lowMovementProducts = allInventoryMovementRows
    .filter((item) => item.total > 0 && item.total <= 5)
    .sort((a, b) => {
      if (a.total !== b.total) return a.total - b.total;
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
          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Total Products</span>
              <div className="ir-kpi-icon"><Package size={20} /></div>
            </div>
            <strong>{Number(reportData.summary.totalSkus || inventoryItems.length).toLocaleString()}</strong>
            <p>Active SKUs</p>
          </div>
          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Units In Stock</span>
              <div className="ir-kpi-icon"><BarChart3 size={20} /></div>
            </div>
            <strong>{totalUnitsInStock.toLocaleString()}</strong>
            <p>All categories</p>
          </div>
          <div className="ir-kpi-card ir-kpi-feature">
            <div className="ir-kpi-head">
              <span>Total Inventory Value</span>
              <div className="ir-kpi-icon"><DollarSign size={20} /></div>
            </div>
            <strong>{formatCurrency(reportData.summary.totalInventoryValue)}</strong>
            <p>At cost price</p>
          </div>
          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Low Stock Items</span>
              <div className="ir-kpi-icon"><AlertCircle size={20} /></div>
            </div>
            <strong className="warning">{stockStatusCounts.low.toLocaleString()}</strong>
            <p>Need attention</p>
          </div>
          <div className="ir-kpi-card">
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
                <Pie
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
                <RechartsTooltip content={<StockDistributionTooltip />} wrapperStyle={{ outline: 'none' }} />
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
                  <th>Product</th>
                  <th>Category</th>
                  <th className="text-center">Current Stock</th>
                  <th className="text-center">Minimum Level</th>
                  <th>Status</th>
                  <th className="text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleAttentionItems.length ? (
                  visibleAttentionItems.map((item) => (
                    <tr key={item.productId || item.sku || item.name}>
                      <td><span className="product-name">{item.name}</span></td>
                      <td>{item.category || 'Uncategorized'}</td>
                      <td className="text-center">{item.currentStock.toLocaleString()}</td>
                      <td className="text-center">{item.minimumLevel.toLocaleString()}</td>
                      <td><span className={`ir-attention-badge ${item.statusTone}`}>{item.statusLabel}</span></td>
                      <td className="text-center">
                        <button
                          type="button"
                          className="action-icon-btn view-btn"
                          onClick={() => setSelectedProduct(item)}
                          aria-label={`View ${item.name}`}
                          title={`View ${item.name}`}
                        >
                          <Eye size={16} />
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
    const categories = stockStatusByCategory;
    const visibleCategories = categories.slice(0, categoryVisibleCount);

    return (
      <div className="summary-content inventory-summary-dashboard">
        {/* KPI Grid */}
        <div className="ir-status-kpi-grid">
          <div className="ir-status-kpi-card sufficient">
            <div className="ir-status-kpi-head">
              <span>Sufficient</span>
              <div className="ir-status-kpi-icon"><CheckCircle2 size={24} /></div>
            </div>
            <strong>{stockStatusCounts.good.toLocaleString()}</strong>
            <p>Within min–max range</p>
          </div>
          
          <div className="ir-status-kpi-card low">
            <div className="ir-status-kpi-head">
              <span>Low Stock</span>
              <div className="ir-status-kpi-icon"><AlertTriangle size={24} /></div>
            </div>
            <strong>{stockStatusCounts.low.toLocaleString()}</strong>
            <p>At or below minimum</p>
          </div>

          <div className="ir-status-kpi-card out">
            <div className="ir-status-kpi-head">
              <span>Out Of Stock</span>
              <div className="ir-status-kpi-icon"><XCircle size={24} /></div>
            </div>
            <strong>{stockStatusCounts.out.toLocaleString()}</strong>
            <p>Zero on hand</p>
          </div>

          <div className="ir-status-kpi-card replaced">
            <div className="ir-status-kpi-head">
              <span>Item Replaced</span>
              <div className="ir-status-kpi-icon"><RefreshCw size={24} /></div>
            </div>
            <strong>{itemReplacedCount.toLocaleString()}</strong>
            <p>Replaced items</p>
          </div>
        </div>

        {/* Category Panel */}
        <section className="ir-status-category-panel">
          <h3>Stock Status by Category</h3>
          <p>How each category's products are distributed across stock states.</p>
          
          <div className="reports-table-wrapper" style={{ border: 'none' }}>
            <table className="ir-status-category-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Products</th>
                  <th>Sufficient</th>
                  <th>Low</th>
                  <th>Out</th>
                  <th>Replaced</th>
                </tr>
              </thead>
              <tbody>
                {visibleCategories.length > 0 ? (
                  visibleCategories.map((cat) => (
                    <tr key={cat.category}>
                      <td>{cat.category}</td>
                      <td>{cat.products}</td>
                      <td>
                        <span className={`ir-cat-count ${cat.sufficient > 0 ? 'sufficient' : 'zero'}`}>
                          {cat.sufficient}
                        </span>
                      </td>
                      <td>
                        <span className={`ir-cat-count ${cat.low > 0 ? 'low' : 'zero'}`}>
                          {cat.low}
                        </span>
                      </td>
                      <td>
                        <span className={`ir-cat-count ${cat.out > 0 ? 'out' : 'zero'}`}>
                          {cat.out}
                        </span>
                      </td>
                      <td>
                        <span className={`ir-cat-count ${cat.replaced > 0 ? 'replaced' : 'zero'}`}>
                          {cat.replaced}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={6} state="empty" icon={Package} title="No category stock data yet" message="Add categorized products to build this stock-status breakdown." />
                )}
              </tbody>
            </table>
          </div>
          <div className="ir-attention-footer">
            <span>
              Showing {visibleCategories.length} of {categories.length} categories
            </span>
            {visibleCategories.length < categories.length && (
              <button type="button" onClick={() => setCategoryVisibleCount((count) => count + 10)}>
                See More
              </button>
            )}
          </div>
        </section>
      </div>
    );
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

    return (
      <div className="summary-content inventory-summary-dashboard">
        <div className="table-controls movements-controls">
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
            <div className={`reports-filter-dropdown ${isMovementTypeMenuOpen ? 'open' : ''}`}>
              <button
                className="reports-filter-btn"
                type="button"
                onClick={() => {
                  setIsMovementTypeMenuOpen((prev) => !prev);
                }}
              >
                <span>{movementTypeLabel}</span>
                <ChevronDown size={16} />
              </button>
              {isMovementTypeMenuOpen && (
                <div className="reports-filter-menu reports-filter-menu-right">
                  {movementTypeOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`reports-filter-item ${movementTypeFilter === option.value ? 'active' : ''}`}
                      onClick={() => {
                        setMovementTypeFilter(option.value);
                        setIsMovementTypeMenuOpen(false);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="filter-results-pill">
            {filteredMovementHistory.length} movement{filteredMovementHistory.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="ir-movement-kpi-grid">
          <div className="ir-movement-kpi-card stock-in">
            <div className="ir-movement-kpi-head">
              <span>Stock In</span>
              <div className="ir-movement-kpi-icon"><TrendingUp size={22} /></div>
            </div>
            <strong>{movementSummary.stockInUnits.toLocaleString()}</strong>
            <p>{movementSummary.stockInCount.toLocaleString()} movement{movementSummary.stockInCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="ir-movement-kpi-card stock-out">
            <div className="ir-movement-kpi-head">
              <span>Stock Out</span>
              <div className="ir-movement-kpi-icon"><TrendingDown size={22} /></div>
            </div>
            <strong>{movementSummary.stockOutUnits.toLocaleString()}</strong>
            <p>{movementSummary.stockOutCount.toLocaleString()} movement{movementSummary.stockOutCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="ir-movement-kpi-card adjustment">
            <div className="ir-movement-kpi-head">
              <span>Adjustment</span>
              <div className="ir-movement-kpi-icon"><RefreshCw size={22} /></div>
            </div>
            <strong>{movementSummary.adjustmentUnits.toLocaleString()}</strong>
            <p>{movementSummary.adjustmentCount.toLocaleString()} correction{movementSummary.adjustmentCount === 1 ? '' : 's'} in {dateFilter.toLowerCase()}</p>
          </div>

          <div className="ir-movement-kpi-card active">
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
              <p>Daily totals for Stock In, Stock Out, and Adjustment over the selected report window.</p>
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
            <p>Products with the highest combined stock movement in {dateFilter.toLowerCase()}.</p>
            <div className="reports-table-wrapper" style={{ border: 'none' }}>
              <table className="ir-movement-summary-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Stock In</th>
                    <th>Stock Out</th>
                    <th>Adjustment</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleFastestProducts.length ? (
                    visibleFastestProducts.map((item) => (
                      <tr key={item.key}>
                        <td>
                          <div className="product-cell">
                            <span className="product-name">{item.product}</span>
                            <span className="sku-text">{item.sku}</span>
                          </div>
                        </td>
                        <td>{item.stockIn.toLocaleString()}</td>
                        <td>{item.stockOut.toLocaleString()}</td>
                        <td>{item.adjustment.toLocaleString()}</td>
                        <td><strong>{item.total.toLocaleString()}</strong></td>
                      </tr>
                    ))
                  ) : (
                    <TableStateRow colSpan={5} state="empty" icon={Activity} title="No movement data in this report window" message="Choose another period or record stock activity to build this ranking." />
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
            <p>No recorded stock movement in {dateFilter.toLowerCase()} based on the same inventory catalog.</p>
            <div className="reports-table-wrapper" style={{ border: 'none' }}>
              <table className="ir-movement-summary-table slow-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>On Hand</th>
                    <th>Days Idle</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleNoMovementProducts.length ? (
                    visibleNoMovementProducts.map((item) => (
                      <tr key={item.key}>
                        <td>
                          <div className="product-cell">
                            <span className="product-name">{item.product}</span>
                            <span className="sku-text">{item.sku}</span>
                          </div>
                        </td>
                        <td>{item.onHand.toLocaleString()}</td>
                        <td>
                          <span className="ir-idle-pill">{item.idleDays}d</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="action-icon-btn view-btn"
                            onClick={() => setSelectedProduct({
                              name: item.product,
                              sku: item.sku,
                              category: item.category,
                              currentStock: item.onHand,
                              minimumLevel: 0,
                              maximumLevel: 0,
                              unitCost: 0,
                              inventoryValue: 0,
                              supplier: 'Unknown',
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
                            <Eye size={16} />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <TableStateRow colSpan={4} state="empty" icon={CheckCircle2} title="Every tracked product has movement" message="There are no inactive products in the current report window." />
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
          <p>Products with very light activity in {dateFilter.toLowerCase()} so they can be reviewed before they become stagnant.</p>
          <div className="reports-table-wrapper" style={{ border: 'none' }}>
            <table className="ir-movement-summary-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Stock In</th>
                  <th>Stock Out</th>
                  <th>Adjustment</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {visibleLowMovementProducts.length ? (
                  visibleLowMovementProducts.map((item) => (
                    <tr key={item.key}>
                      <td>
                        <div className="product-cell">
                          <span className="product-name">{item.product}</span>
                          <span className="sku-text">{item.sku}</span>
                        </div>
                      </td>
                      <td>{item.stockIn.toLocaleString()}</td>
                      <td>{item.stockOut.toLocaleString()}</td>
                      <td>{item.adjustment.toLocaleString()}</td>
                      <td><strong>{item.total.toLocaleString()}</strong></td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={5} state="empty" icon={CheckCircle2} title="No low-movement products" message="No products fall into the low-activity threshold for this report window." />
                )}
              </tbody>
            </table>
          </div>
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
          <h3>Recent Movement Log</h3>
          <p>Detailed movement entries filtered by search and movement type.</p>
          <div className="reports-table-wrapper">
            <table className="reports-table stock-movements-report-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleMovementRows.length ? (
                  visibleMovementRows.map((movement, index) => (
                    <tr key={`${movement.id || movement.code || movement.product}-${index}`}>
                      <td>{formatMovementDate(movement.date)}</td>
                      <td>
                        <div className="product-cell">
                          <span className="product-name">{movement.product}</span>
                          <span className="sku-text">{movement.code || 'N/A'}</span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`type-badge ${
                            movement.type === 'Stock In'
                              ? 'type-in'
                              : movement.type === 'Adjustment'
                                ? 'type-adjustment'
                                : 'type-out'
                          }`}
                        >
                          {movement.type}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`quantity-text ${
                            movement.type === 'Stock In'
                              ? 'qty-positive'
                              : movement.type === 'Adjustment'
                                ? 'qty-neutral'
                                : 'qty-negative'
                          }`}
                        >
                          {movement.quantity}
                        </span>
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          className="action-icon-btn view-btn"
                          onClick={() => setSelectedMovement(movement)}
                          aria-label={`View movement for ${movement.product}`}
                          title={`View movement for ${movement.product}`}
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={5} state="empty" icon={Activity} title="No stock movements match these filters" message="Clear the search and movement type to see the full log." actionLabel="Clear filters" onAction={() => { setMovementSearchTerm(''); setMovementTypeFilter('all'); }} actionIcon={X} />
                )}
              </tbody>
            </table>
          </div>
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

    return (
      <div className="procurement-content inventory-summary-dashboard">
        {/* KPI Grid */}
        <div className="ir-status-kpi-grid">
          <div className="ir-kpi-card ir-kpi-feature">
            <div className="ir-kpi-head">
              <span>Procurement Spend</span>
              <div className="ir-kpi-icon"><Wallet size={20} /></div>
            </div>
            <strong>{formatCurrency(procurementData.procurementSpend)}</strong>
            <p>Last 30 days</p>
          </div>
          
          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Purchase Orders</span>
              <div className="ir-kpi-icon"><ClipboardList size={20} /></div>
            </div>
            <strong>{procurementData.purchaseOrdersCount.toLocaleString()}</strong>
            <p>In selected period</p>
          </div>

          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Delayed Orders</span>
              <div className="ir-kpi-icon"><Truck size={20} /></div>
            </div>
            <strong className="danger">{procurementData.delayedOrdersCount.toLocaleString()}</strong>
            <p>Past expected date</p>
          </div>

          <div className="ir-kpi-card">
            <div className="ir-kpi-head">
              <span>Avg Lead Time</span>
              <div className="ir-kpi-icon"><Clock size={20} /></div>
            </div>
            <strong>{procurementData.avgLeadTime} days</strong>
            <p>Across {procurementData.receivedLeadTimeCount} received orders</p>
          </div>
        </div>

        {/* Spending Over Time Chart */}
        <section className="ir-summary-panel ir-procurement-chart-panel" style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
            <div>
              <h3>Spending Over Time</h3>
              <p>Committed procurement spend per period (cancelled orders excluded).</p>
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <div className="reports-filter-dropdown">
                <button className="reports-filter-btn" type="button">
                  <span>All suppliers</span>
                  <ChevronDown size={16} />
                </button>
              </div>
              <div className="reports-filter-dropdown">
                <button className="reports-filter-btn" type="button">
                  <span>All statuses</span>
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          </div>
          <div style={{ height: '300px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={procurementData.spendingOverTime} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(val) => `₱${val / 1000}K`} width={50} />
                <RechartsTooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="spend" fill="#00A859" radius={[4, 4, 0, 0]} maxBarSize={100} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Supplier Performance */}
        <section className="ir-summary-panel ir-procurement-supplier-panel">
          <h3>Supplier Performance</h3>
          <p>Ranked by spend over the last 30 days. Performance reflects delayed-order rate.</p>
          
          <div className="reports-table-wrapper" style={{ border: 'none', marginTop: '20px' }}>
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th className="text-center">Orders</th>
                  <th>Spend</th>
                  <th className="text-center">Received</th>
                  <th className="text-center">Delayed</th>
                  <th className="text-center">Avg Lead</th>
                  <th className="text-right">Performance</th>
                </tr>
              </thead>
              <tbody>
                {procurementData.supplierPerformance.length > 0 ? (
                  procurementData.supplierPerformance.map((sup) => (
                    <tr key={sup.supplier}>
                      <td style={{ fontWeight: 600 }}>{sup.supplier}</td>
                      <td className="text-center">{sup.orders}</td>
                      <td>{formatCurrency(sup.spend)}</td>
                      <td className="text-center">{sup.received}</td>
                      <td className="text-center">{sup.delayed > 0 ? <span style={{ color: '#E50012' }}>{sup.delayed}</span> : sup.delayed}</td>
                      <td className="text-center">{sup.avgLeadTime ? `${sup.avgLeadTime}d` : '—'}</td>
                      <td className="text-right">
                        <span className={`ir-perf-badge ${sup.performance.replace(' ', '-').toLowerCase()}`}>
                          {sup.performance}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <TableStateRow colSpan={7} state="empty" icon={Truck} title="No supplier performance data yet" message="Purchase orders and receiving records will build this supplier report." />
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
        <div className="ir-movement-kpi-card active">
          <div className="ir-movement-kpi-head">
            <span>Total Inventory Value</span>
            <div className="ir-movement-kpi-icon"><Wallet size={20} /></div>
          </div>
          <strong>{formatCurrency(totalInventoryValue)}</strong>
          <p>At cost price</p>
        </div>
        <div className="ir-movement-kpi-card">
          <div className="ir-movement-kpi-head">
            <span>Avg Value Per Product</span>
            <div className="ir-movement-kpi-icon"><Package size={20} /></div>
          </div>
          <strong>{formatCurrency(Math.round(averageValuePerProduct))}</strong>
          <p>Across {totalValuedSkus.toLocaleString()} SKUs</p>
        </div>
        <div className="ir-movement-kpi-card">
          <div className="ir-movement-kpi-head">
            <span>Top Category Share</span>
            <div className="ir-movement-kpi-icon"><Activity size={20} /></div>
          </div>
          <strong>{Math.round(Number(topValueCategory?.share || 0))}%</strong>
          <p>{topValueCategory?.category || 'No category data'}</p>
        </div>
        <div className="ir-movement-kpi-card">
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
                <Pie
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
                <RechartsTooltip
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
                  <th>Category</th>
                  <th className="text-center">Units</th>
                  <th>Value</th>
                  <th className="text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {visibleValueCategories.length ? (
                  visibleValueCategories.map((item) => (
                    <tr key={item.category}>
                      <td><span className="product-name">{item.category}</span></td>
                      <td className="text-center">{item.units.toLocaleString()}</td>
                      <td>{formatCurrency(item.value)}</td>
                      <td className="text-right">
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
                <th className="text-center">#</th>
                <th>Product</th>
                <th>Category</th>
                <th className="text-center">Stock</th>
                <th>Unit Cost</th>
                <th>Inventory Value</th>
                <th className="text-center">% of Total</th>
                <th>Status</th>
                <th className="text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleValueProducts.length ? (
                visibleValueProducts.map((item, index) => (
                  <tr key={item.productId || item.sku || item.name}>
                    <td className="text-center">{index + 1}</td>
                    <td><span className="product-name">{item.name}</span></td>
                    <td>{item.category}</td>
                    <td className="text-center">{item.currentStock.toLocaleString()}</td>
                    <td>{formatCurrency(item.unitCost)}</td>
                    <td><strong>{formatCurrency(item.inventoryValue)}</strong></td>
                    <td className="text-center">{totalInventoryValue ? `${((item.inventoryValue / totalInventoryValue) * 100).toFixed(1)}%` : '0.0%'}</td>
                    <td><span className={`ir-attention-badge ${item.statusTone}`}>{item.statusLabel}</span></td>
                    <td className="text-center">
                      <button
                        type="button"
                        className="action-icon-btn view-btn"
                        onClick={() => setSelectedProduct(item)}
                        aria-label={`View ${item.name}`}
                      >
                        <Eye size={16} />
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
          <div className="insights-loading">
            <div className="insights-loading-icon">
              <Lightbulb size={26} />
            </div>
            <div className="insights-loading-text">
              Preparing inventory insights...
            </div>
          </div>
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
                  <p>{filteredInsightRows.length} of {insightCounts.all} products shown</p>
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
                      <th>Product</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Key Metric</th>
                      <th>Recommended Action</th>
                      <th className="text-center">Priority</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInsightRows.length ? (
                      filteredInsightRows.map((item) => (
                        <tr key={item.productId || item.sku || item.productName}>
                          <td>
                            <div className="product-cell">
                              <span className="product-name">{item.productName}</span>
                              <span className="sku-text">{item.sku || 'N/A'}</span>
                            </div>
                          </td>
                          <td>{item.category || 'Uncategorized'}</td>
                          <td>
                            <span className={`insight-demand-pill ${String(item.demandLevel || 'moderate').toLowerCase()}`}>
                              {item.demandLevel || 'Moderate'} Demand
                            </span>
                          </td>
                          <td>
                            <div className="insight-key-metric sales-insight-confidence">
                              <strong>{item.probability}% risk</strong>
                              <span>{item.currentStock} on hand / reorder {item.reorderLevel}</span>
                            </div>
                          </td>
                          <td>
                            <span className="insight-row-action sales-insight-row-action">{item.recommendation}</span>
                          </td>
                          <td className="text-center">
                            <span className={`insight-priority-badge ${item.priority.tone}`}>
                              {item.priority.label}
                            </span>
                          </td>
                          <td className="text-center">
                            <div className="sales-insight-row-actions">
                              <button
                                type="button"
                                className="action-icon-btn view-btn"
                                onClick={() => setSelectedInsight(item)}
                                aria-label={`View ${item.productName}`}
                                title={`View ${item.productName}`}
                              >
                                <Eye size={16} />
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

        return (
          <div className="insight-modal-overlay" onClick={() => setSelectedInsight(null)}>
            <div className="insight-modal insight-modal-showcase" onClick={(event) => event.stopPropagation()}>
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
                <div>
                  <span>Forecast demand</span>
                  <strong>{forecastDemand.toLocaleString()} {unitLabel}</strong>
                </div>
                <div>
                  <span>Suggested reorder</span>
                  <strong>{suggestedReorder.toLocaleString()} {unitLabel}</strong>
                </div>
              </div>

              <div className="insight-showcase-layout">
                <section className="insight-story-panel">
                  <div className="insight-modal-section-title">Client Summary</div>
                  <p className="insight-modal-text">
                    {selectedInsight.narrative || 'No analysis available for this item.'}
                  </p>

                  {selectedInsight.volatilityTag === 'seasonal_volatile' && (
                    <div className="insight-modal-volatility">
                      {getVolatilityLevel(selectedInsight.volatilityScore)} (Score: {Math.round(Number(selectedInsight.volatilityScore || 0))})
                    </div>
                  )}

                  <div className="insight-modal-section-title">Recommended Next Step</div>
                  <div className="insight-modal-recommendation insight-showcase-recommendation">
                    <Lightbulb size={16} />
                    <span>{getInsightRecommendation(selectedInsight)}</span>
                  </div>

                  <div className="insight-modal-meta insight-showcase-meta">
                    <div><span>Supplier</span> <strong>{supplierLabel}</strong></div>
                    <div><span>Cost</span> <strong>{formatCurrency(costValue)}</strong></div>
                    <div><span>SKU</span> <strong>{selectedInsight.sku || 'N/A'}</strong></div>
                    <div><span>Category</span> <strong>{categoryLabel}</strong></div>
                  </div>
                </section>

                <section className="insight-analytics-panel">
                  <div className="insight-mini-chart-head">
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
                          height={220}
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

                  <div className="insight-mini-chart-head">
                    <div>
                      <span>Recent Sales History</span>
                      <strong>{modalHorizon} days</strong>
                    </div>
                    <span className="insight-mini-chip">{hasRecentSalesData ? 'Live movement data' : 'No movement data'}</span>
                  </div>
                  <div className="insight-chart-card line-chart showcase">
                    <div ref={salesChartRef} className="insight-recharts-shell showcase">
                      {insightChartWidths.sales > 0 && (
                        <RechartsLineChart
                          width={insightChartWidths.sales}
                          height={220}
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
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke="#0EA5E9"
                            strokeWidth={3}
                            dot={{ r: 4, fill: '#0EA5E9' }}
                            activeDot={{ r: 6, fill: '#F59E0B', stroke: '#0EA5E9', strokeWidth: 2 }}
                          />
                        </RechartsLineChart>
                      )}
                    </div>
                    {!hasRecentSalesData && (
                      <InlineEmptyState className="insight-chart-empty" icon={Activity} title="No recent sales data" />
                    )}
                  </div>
                </section>
              </div>

              <div className="insight-modal-actions">
                <button type="button" className="forecast-btn ghost" onClick={() => setSelectedInsight(null)}>
                  Close
                </button>
                <button type="button" className="forecast-btn" onClick={() => downloadInsightReport(selectedInsight)}>
                  <Download size={15} />
                  Generate Report
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {selectedProduct && (
        <div className="insight-modal-overlay" onClick={() => setSelectedProduct(null)}>
          <div className="insight-modal ir-product-modal" onClick={(event) => event.stopPropagation()}>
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
            <div className="ir-product-detail-grid">
              <div><span>Current stock</span><strong>{selectedProduct.currentStock.toLocaleString()}</strong></div>
              {typeof selectedProduct.idleDays === 'number' ? (
                <div><span>Days since last movement</span><strong>{selectedProduct.idleDays.toLocaleString()}</strong></div>
              ) : (
                <div><span>Minimum level</span><strong>{selectedProduct.minimumLevel.toLocaleString()}</strong></div>
              )}
              {typeof selectedProduct.reportWindow === 'number' ? (
                <div><span>Data window</span><strong>Last {selectedProduct.reportWindow} days</strong></div>
              ) : (
                <div><span>Maximum level</span><strong>{selectedProduct.maximumLevel.toLocaleString()}</strong></div>
              )}
              {typeof selectedProduct.idleDays === 'number' ? (
                <div><span>Last movement</span><strong>{selectedProduct.lastMovementDateLabel}</strong></div>
              ) : (
                <div><span>Unit cost</span><strong>{formatCurrency(selectedProduct.unitCost)}</strong></div>
              )}
              <div><span>Inventory value</span><strong>{formatCurrency(selectedProduct.inventoryValue)}</strong></div>
              <div><span>Supplier</span><strong>{selectedProduct.supplier || 'Unknown'}</strong></div>
              <div><span>Status</span><strong>{selectedProduct.statusLabel}</strong></div>
            </div>
          </div>
        </div>
      )}

      {selectedMovement && (
        <div className="insight-modal-overlay" onClick={() => setSelectedMovement(null)}>
          <div className="insight-modal ir-product-modal ir-movement-record-modal" onClick={(event) => event.stopPropagation()}>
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
            <div className="ir-movement-record-badges">
              <span className={`type-badge ${
                selectedMovement.type === 'Stock In'
                  ? 'type-in'
                  : selectedMovement.type === 'Adjustment'
                    ? 'type-adjustment'
                    : 'type-out'
              }`}>
                {selectedMovement.type}
              </span>
              <span className="ir-idle-pill">{selectedMovement.statusLabel}</span>
            </div>
            <div className="ir-movement-record-columns">
              <div className="ir-movement-record-panel">
                <h4>Movement Details</h4>
                <div className="ir-product-detail-grid ir-movement-record-grid">
                  <div><span>Date</span><strong>{formatMovementDate(selectedMovement.date)}</strong></div>
                  <div>
                    <span>Quantity</span>
                    <strong className={
                      selectedMovement.type === 'Stock In'
                        ? 'qty-positive'
                        : selectedMovement.type === 'Adjustment'
                          ? 'qty-neutral'
                          : 'qty-negative'
                    }>
                      {selectedMovement.quantity}
                    </strong>
                  </div>
                  <div><span>Reference</span><strong>{selectedMovement.referenceLabel}</strong></div>
                  <div><span>Performed By</span><strong>{selectedMovement.performerName}</strong></div>
                  <div><span>Email</span><strong>{selectedMovement.performerEmail}</strong></div>
                  <div><span>Status</span><strong>{selectedMovement.statusLabel}</strong></div>
                </div>
              </div>
              <div className="ir-movement-record-panel">
                <h4>Stock Snapshot</h4>
                <div className="ir-product-detail-grid ir-movement-record-grid">
                  <div><span>Current Stock</span><strong>{selectedMovement.currentStock.toLocaleString()}</strong></div>
                  <div><span>Category</span><strong>{selectedMovement.category || 'Uncategorized'}</strong></div>
                  <div><span>Minimum Level</span><strong>{selectedMovement.minimumLevel.toLocaleString()}</strong></div>
                  <div><span>Maximum Level</span><strong>{selectedMovement.maximumLevel.toLocaleString()}</strong></div>
                  <div><span>Unit Cost</span><strong>{formatCurrency(selectedMovement.unitCost)}</strong></div>
                  <div><span>Inventory Value</span><strong>{formatCurrency(selectedMovement.inventoryValue)}</strong></div>
                </div>
              </div>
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
