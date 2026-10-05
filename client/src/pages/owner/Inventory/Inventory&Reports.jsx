import ReportPeriodSelect from '../../../components/ReportPeriodSelect';
import InventorySummary from './InventorySummary';
import ViewIcon from '../../../components/ViewIcon';
import PurchaseOrderReportDialog from '../../../components/PurchaseOrderReportDialog';
import useInsightScrollLock from '../../../hooks/useInsightScrollLock';
import InsightSummary from '../../../components/InsightSummary';
import InsightStockProjection from '../../../components/InsightStockProjection';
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

const InventoryReports = ({ setHeaderActions }) => {
  const navigate = useNavigate();
  const [dateFilter, setDateFilter] = useState('All Time');
  const [customDates, setCustomDates] = useState({ start: '', end: '' });
  const [appliedDates, setAppliedDates] = useState({});
  const reportPeriodLabel = dateFilter === 'Custom'
    ? (appliedDates.start ? `${appliedDates.start} to ${appliedDates.end}` : 'Last 30 Days (custom dates not applied)')
    : dateFilter;
  const [insightHorizon, setInsightHorizon] = useState('7');
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const { processing: forecastLoading, cooldown: insightCooldown, run: runForecast } = useInsightAction();
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  useInsightScrollLock(Boolean(selectedInsight));
  const [insightVisibleCount, setInsightVisibleCount] = useState(10);
  const [insightPriorityFilter, setInsightPriorityFilterValue] = useState('all');
  const setInsightPriorityFilter = (value) => { setInsightPriorityFilterValue(value); setInsightVisibleCount(10); };
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [insightChartWidths, setInsightChartWidths] = useState({ demand: 0, sales: 0 });
  const demandChartRef = useRef(null);
  const salesChartRef = useRef(null);
  const reportRead = useCachedQuery('inventory-report', { dateFilter, ...appliedDates }, () => inventoryReportAPI.getReport({ dateFilter, ...appliedDates }), { fallback: {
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



  const formatCurrency = (value) => `\u20B1${Number(value || 0).toLocaleString()}`;

  const formatMovementDate = (value) => {
    if (!value) return 'N/A';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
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


  useEffect(() => {
    setHeaderActions?.(null);
    return () => setHeaderActions?.(null);
  }, [setHeaderActions]);

  const periodControls = <>
    <div className="inventory-report-period">
      <ReportPeriodSelect label="Inventory summary period" value={dateFilter}
        options={['All Time', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days', 'This Year', 'Custom']}
        onChange={(value) => { setDateFilter(value); setAppliedDates({}); }} />
    </div>
    {dateFilter === 'Custom' && <div className="inventory-report-period">
      <label>From <input type="date" value={customDates.start} onChange={(event) => setCustomDates((dates) => ({ ...dates, start: event.target.value }))} /></label>
      <label>To <input type="date" value={customDates.end} onChange={(event) => setCustomDates((dates) => ({ ...dates, end: event.target.value }))} /></label>
      <button type="button" disabled={!customDates.start || !customDates.end || customDates.start > customDates.end} onClick={() => setAppliedDates({ ...customDates })}>Apply dates</button>
      <span>{appliedDates.start ? reportPeriodLabel : 'Choose dates and apply. Showing last 30 days until applied.'}</span>
    </div>}
  </>;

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

  const filteredMovementHistory = Array.isArray(reportData.movementHistory) ? reportData.movementHistory : [];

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

  const attentionItems = inventoryItems
    .map((item) => {
      const currentStock = Math.max(0, Number(item.currentQty ?? item.currentStock ?? 0));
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
                <p>{selectedProduct.sku || selectedProduct.catalogProductId || 'No SKU'} Â· {selectedProduct.category || 'Uncategorized'}</p>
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
                    <div><span>Recent movement</span><strong>{recentMovement ? `${recentMovement.type} ${recentMovement.quantity} Â· ${formatMovementDate(recentMovement.date)}` : 'No movement in report period'}</strong></div>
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

      {/* Inventory summary */}
      <div className="tab-content">
        {(isLoading || (loadError && !reportRead.hasData)) && <div className="inventory-summary-actions">{periodControls}</div>}
        {loadError && reportRead.hasData && <SystemState state="error" compact title="Inventory report may be out of date" message={loadError} actionLabel="Retry report" onAction={reportRead.reload} />}
        {isLoading ? (
          <LoadingSkeleton rows={8} label="Loading inventory report" />
        ) : loadError && !reportRead.hasData ? (
          <SystemState state="error" title="Inventory report could not be loaded" message={loadError} actionLabel="Retry report" onAction={() => reportRead.reload()} />
        ) : (
          <>
        <InventorySummary
          items={inventoryItems} value={totalInventoryValue} health={stockStatusCounts}
          categories={inventoryValueByCategory} attention={attentionItems}
          movement={movementSummary} trend={movementTrendData} fastest={rankedMovementProducts}
          valueProducts={inventoryValueProducts} procurement={reportData.procurementData}
          period={reportPeriodLabel} periodControls={periodControls}
          onProduct={setSelectedProduct} onOrder={setSelectedOrder}
          onExport={() => downloadTextFile('inventory-summary.csv', csvRows([
            ['Inventory Summary', 'Value', 'Scope'],
            ['Inventory value at cost', totalInventoryValue, 'Current snapshot'],
            ['Active products', inventoryItems.length, 'Current snapshot'],
            ['Low stock', stockStatusCounts.low, 'Current snapshot'],
            ['Out of stock', stockStatusCounts.out, 'Current snapshot'],
            ['Report period', reportPeriodLabel, 'Activity'],
            ['Stock in', movementSummary.stockInUnits, 'Selected period'],
            ['Stock out', movementSummary.stockOutUnits, 'Selected period'],
            ['Adjustment records', movementSummary.adjustmentCount, 'Selected period'],
            ['Committed procurement spend', reportData.procurementData?.procurementSpend ?? 'Unavailable', 'Orders created in selected period'],
            ['Outstanding orders', reportData.procurementData?.orderReports?.filter((po) => po.outstanding).length ?? 'Unavailable', 'Orders created in selected period; current status'],
            ['Delayed orders', reportData.procurementData?.orderReports?.filter((po) => po.outstanding && po.delayed).length ?? 'Unavailable', 'Orders created in selected period; current status'],
          ]), 'text/csv;charset=utf-8;')}
        />
          </>
        )}
      </div>
    </div>
  );
};

export default InventoryReports;
