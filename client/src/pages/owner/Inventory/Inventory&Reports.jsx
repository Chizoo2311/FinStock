// src/pages/owner/Inventory/InventoryReports.jsx
import React, { useEffect, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip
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
  Check,
  Eye,
  X
} from 'lucide-react';
import '../CSS/Inventoryreports.css';
import { inventoryReportAPI, insightsAPI } from '../../../services/api';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';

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

const InventoryReports = ({ setHeaderActions }) => {
  const [activeTab, setActiveTab] = useState('summary');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isMovementTypeMenuOpen, setIsMovementTypeMenuOpen] = useState(false);
  const [lowStockSearchTerm, setLowStockSearchTerm] = useState('');
  const [movementSearchTerm, setMovementSearchTerm] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const dateFilter = 'Last 30 Days';
  const [insightHorizon, setInsightHorizon] = useState('7');
  const [insightRefreshToken] = useState(0);
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [insightChartWidths, setInsightChartWidths] = useState({ demand: 0, sales: 0 });
  const demandChartRef = useRef(null);
  const salesChartRef = useRef(null);
  const [reportData, setReportData] = useState({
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
  });
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const loadReport = async () => {
      try {
        setIsLoading(true);
        setLoadError('');
        const data = await inventoryReportAPI.getReport({
          dateFilter
        });
        setReportData(data);
      } catch (error) {
        console.error('Failed to load inventory report', error);
        setLoadError('Failed to load inventory report.');
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [dateFilter, insightRefreshToken]);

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

  const getTrendBarClass = (value) => {
    if (value >= 80) return 'critical';
    if (value >= 60) return 'elevated';
    return 'stable';
  };

  const getTrendTooltipText = (value, index) => {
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
    const csv = rows.map((row) => row.map((cell) => toCsvSafe(cell)).join(',')).join('\n');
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
    const csv = [headers, ...rows].map((row) => row.map((cell) => toCsvSafe(cell)).join(',')).join('\n');
    const horizon = forecastData?.forecastDays || insightHorizon || '7';
    downloadTextFile(`inventory-insights-${horizon}d.csv`, csv, 'text/csv;charset=utf-8;');
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <div className="sales-header-actions">
        <button className="export-report-btn" type="button" onClick={downloadForecastReport}>
          <Upload size={18} />
          <span>Export</span>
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

  const filteredLowStockItems = reportData.lowStockItems.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (!lowStockSearchTerm) return true;
    const query = normalizeText(lowStockSearchTerm);
    return (
      normalizeText(item.name).includes(query) ||
      normalizeText(item.sku).includes(query) ||
      normalizeText(item.category).includes(query)
    );
  });

  const categoryOptions = Array.from(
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
  const totalUnitsInStock = inventoryItems.reduce((sum, item) => sum + Math.max(0, Number(item.currentQty || 0)), 0);

  const getInventoryStatus = (item) => {
    const stock = Math.max(0, Number(item?.currentQty ?? item?.currentStock ?? 0));
    const reorderLevel = Math.max(0, Number(item?.reorderLevel ?? 0));

    if (stock === 0) {
      return { label: 'Out of Stock', tone: 'out' };
    }

    if (stock <= reorderLevel) {
      return { label: 'Low Stock', tone: 'low' };
    }

    return { label: 'Sufficient', tone: 'good' };
  };

  const stockStatusCounts = inventoryItems.reduce((acc, item) => {
    const tone = getInventoryStatus(item).tone;
    if (tone === 'out') acc.out += 1;
    else if (tone === 'low') acc.low += 1;
    else acc.good += 1;
    return acc;
  }, { good: 0, low: 0, out: 0 });

  const stockHealthData = [
    { status: 'Sufficient', count: stockStatusCounts.good, percentage: inventoryItems.length ? Math.round((stockStatusCounts.good / inventoryItems.length) * 100) : 0, color: '#0ea44b' },
    { status: 'Low Stock', count: stockStatusCounts.low, percentage: inventoryItems.length ? Math.round((stockStatusCounts.low / inventoryItems.length) * 100) : 0, color: '#e8a400' },
    { status: 'Out of Stock', count: stockStatusCounts.out, percentage: inventoryItems.length ? Math.round((stockStatusCounts.out / inventoryItems.length) * 100) : 0, color: '#ef0f16' }
  ].filter((entry) => entry.count > 0);

  const inventoryByCategoryData = Array.from(
    inventoryItems.reduce((map, item) => {
      const category = item.category || 'Uncategorized';
      const currentQty = Math.max(0, Number(item.currentQty || 0));
      map.set(category, (map.get(category) || 0) + currentQty);
      return map;
    }, new Map())
  )
    .map(([category, quantity]) => ({ category, quantity }))
    .sort((a, b) => b.quantity - a.quantity);

  const attentionItems = inventoryItems
    .map((item) => {
      const status = getInventoryStatus(item);
      const currentStock = Math.max(0, Number(item.currentQty || 0));
      const minimumLevel = Math.max(0, Number(item.reorderLevel || 0));
      const unitCost = Number(item.cost || 0);
      return {
        ...item,
        statusLabel: status.label,
        statusTone: status.tone,
        currentStock,
        minimumLevel,
        maximumLevel: Math.max(0, Number(item.maxStock || 0)),
        inventoryValue: currentStock * unitCost,
        unitCost
      };
    })
    .filter((item) => item.statusTone === 'out' || item.statusTone === 'low')
    .sort((a, b) => {
      if (a.statusTone !== b.statusTone) return a.statusTone === 'out' ? -1 : 1;
      if (a.currentStock !== b.currentStock) return a.currentStock - b.currentStock;
      if (a.minimumLevel !== b.minimumLevel) return b.minimumLevel - a.minimumLevel;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

  const handleGenerateForecast = async () => {
    if (!insightHorizon) {
      setForecastError('Select an insights horizon to continue.');
      return;
    }

    setForecastLoading(true);
    setForecastError('');

    try {
      const sourceItems = Array.isArray(reportData?.insightItems) && reportData.insightItems.length
        ? reportData.insightItems
        : reportData.lowStockItems;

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
      setForecastData(processedForecast);
    } catch (error) {
      console.error("AI Insight Error:", error);
      setForecastError('Failed to generate insights. Please check your connection and try again.');
      setForecastData(null);
    } finally {
      setForecastLoading(false);
    }
  };

  const renderSummaryTab = () => {
    const maxCategoryQuantity = Math.max(0, ...inventoryByCategoryData.map((item) => Number(item.quantity || 0)));
    const categoryAxisSteps = [1, 0.75, 0.5, 0.25, 0];
    const visibleAttentionItems = attentionItems.slice(0, 10);
    const totalAttentionValue = attentionItems.reduce((sum, item) => sum + Number(item.inventoryValue || 0), 0);

    return (
      <div className="summary-content inventory-summary-dashboard">
        <div className="summary-kpi-grid">
          <div className="summary-kpi-card">
            <div className="summary-kpi-head">
              <span className="summary-kpi-label">Total Products</span>
              <div className="summary-kpi-icon">
                <Package size={20} />
              </div>
            </div>
            <div className="summary-kpi-value">{Number(reportData.summary.totalSkus || inventoryItems.length).toLocaleString()}</div>
            <div className="summary-kpi-sub">Active SKUs</div>
          </div>
          <div className="summary-kpi-card">
            <div className="summary-kpi-head">
              <span className="summary-kpi-label">Units In Stock</span>
              <div className="summary-kpi-icon">
                <BarChart3 size={20} />
              </div>
            </div>
            <div className="summary-kpi-value">{totalUnitsInStock.toLocaleString()}</div>
            <div className="summary-kpi-sub">All categories</div>
          </div>
          <div className="summary-kpi-card feature">
            <div className="summary-kpi-head">
              <span className="summary-kpi-label">Total Inventory Value</span>
              <div className="summary-kpi-icon">
                <DollarSign size={20} />
              </div>
            </div>
            <div className="summary-kpi-value">{formatCurrency(reportData.summary.totalInventoryValue)}</div>
            <div className="summary-kpi-sub">At cost price</div>
          </div>
          <div className="summary-kpi-card">
            <div className="summary-kpi-head">
              <span className="summary-kpi-label">Low Stock Items</span>
              <div className="summary-kpi-icon">
                <AlertCircle size={20} />
              </div>
            </div>
            <div className="summary-kpi-value warning">{stockStatusCounts.low.toLocaleString()}</div>
            <div className="summary-kpi-sub">Need attention</div>
          </div>
          <div className="summary-kpi-card">
            <div className="summary-kpi-head">
              <span className="summary-kpi-label">Out Of Stock</span>
              <div className="summary-kpi-icon">
                <TrendingDown size={20} />
              </div>
            </div>
            <div className="summary-kpi-value danger">{stockStatusCounts.out.toLocaleString()}</div>
            <div className="summary-kpi-sub">Zero on hand</div>
          </div>
        </div>

        <div className="summary-dashboard-grid">
          <div className="summary-panel summary-panel-wide">
            <div className="summary-panel-header">
              <div>
                <h3>Inventory by Category</h3>
                <p>Stock quantity per category — where inventory is concentrated.</p>
              </div>
            </div>
            <div className="inv-bar-chart">
              <div className="chart-y-axis">
                {categoryAxisSteps.map((ratio, index) => (
                  <span key={index}>{Math.round(maxCategoryQuantity * ratio).toLocaleString()}</span>
                ))}
              </div>
              <div className="inv-bar-chart-area">
                <div className="chart-grid-lines">
                  {categoryAxisSteps.map((_, index) => (
                    <div key={index} className="chart-grid-line" />
                  ))}
                </div>
                <div className="bars-container">
                  {inventoryByCategoryData.map((item) => {
                    const height = maxCategoryQuantity
                      ? Math.max(16, (Number(item.quantity || 0) / maxCategoryQuantity) * 300)
                      : 16;
                    return (
                      <div key={item.category} className="inv-bar-column">
                        <div className="inv-bar-wrapper">
                          <div
                            className={`inv-bar ${Number(item.quantity || 0) > 0 ? '' : 'is-empty'}`}
                            style={{ height: `${height}px` }}
                            title={`${item.category}: ${Number(item.quantity || 0).toLocaleString()}`}
                          >
                            <span className="inv-bar-value">{Number(item.quantity || 0).toLocaleString()}</span>
                          </div>
                        </div>
                        <span className="inv-bar-label">{item.category}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="summary-panel summary-panel-health">
            <div className="summary-panel-header">
              <div>
                <h3>Inventory Health</h3>
                <p>Products by current stock status.</p>
              </div>
            </div>
            <div className="report-donut-section summary-health-section">
              <div className="report-donut-container">
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={stockHealthData}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={84}
                      outerRadius={132}
                      paddingAngle={2}
                      stroke="#ffffff"
                      strokeWidth={4}
                    >
                      {stockHealthData.map((item, index) => (
                        <Cell key={`${item.status}-${index}`} fill={item.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      content={<StockDistributionTooltip />}
                      wrapperStyle={{ outline: 'none' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="report-category-legend summary-health-legend">
                {stockHealthData.map((item) => (
                  <div key={item.status} className="report-legend-indicator">
                    <div className="report-legend-dot" style={{ background: item.color }} />
                    <span className="report-legend-label">{item.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="summary-panel summary-attention-panel">
          <div className="summary-panel-header">
            <div>
              <h3>Products Requiring Attention</h3>
              <p>Out of stock first, then products at or below minimum level.</p>
            </div>
          </div>
          <div className="reports-table-wrapper attention-table-wrapper">
            <table className="reports-table attention-table">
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
                      <td>
                        <span className={`attention-status-badge ${item.statusTone}`}>
                          {item.statusLabel}
                        </span>
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          className="attention-view-btn"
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
                  <tr>
                    <td colSpan="6" className="empty-state">No products require attention.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="attention-footer">
            Showing {visibleAttentionItems.length} of {attentionItems.length} product{attentionItems.length === 1 ? '' : 's'} · total inventory value {formatCurrency(totalAttentionValue)}
          </div>
        </div>
      </div>
    );
  };

  const renderLowStockTab = () => (
    <div className="low-stock-content">
      <div className="table-controls low-stock-controls">
        <div className="reports-filter-group low-stock-filter-group">
          <div className="search-box low-stock-search-box">
            <Search size={18} color="#94a3b8" />
            <input
              type="text"
              placeholder="Search by product name, SKU, or category..."
              value={lowStockSearchTerm}
              onChange={(e) => setLowStockSearchTerm(sanitizeSearchInput(e.target.value))}
              maxLength={SEARCH_MAX_LENGTH}
            />
            {lowStockSearchTerm && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setLowStockSearchTerm('')}
                aria-label="Clear low stock search"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className={`reports-filter-dropdown low-stock-filter-dropdown ${isCategoryMenuOpen ? 'open' : ''}`}>
            <button
              className="reports-filter-btn"
              type="button"
              onClick={() => {
                setIsCategoryMenuOpen((prev) => !prev);
              }}
            >
              <span>{selectedCategory === 'all' ? 'All Categories' : selectedCategory}</span>
              <ChevronDown size={16} />
            </button>
            {isCategoryMenuOpen && (
              <div className="reports-filter-menu">
                <button
                  type="button"
                  className={`reports-filter-item ${selectedCategory === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedCategory('all');
                    setIsCategoryMenuOpen(false);
                  }}
                >
                  All Categories
                </button>
                {categoryOptions.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className={`reports-filter-item ${selectedCategory === category ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory(category);
                      setIsCategoryMenuOpen(false);
                    }}
                  >
                    {category}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="filter-results-pill">
          {filteredLowStockItems.length} item{filteredLowStockItems.length === 1 ? '' : 's'}
        </div>
      </div>

      <div className="reports-table-wrapper movements-table-wrapper">
        <table className="reports-table movements-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Category</th>
              <th className="text-center">Current Qty</th>
              <th className="text-center">Reorder Level</th>
              <th className="text-center">Shortage</th>
            </tr>
          </thead>
          <tbody>
            {filteredLowStockItems.length ? (
              filteredLowStockItems.map((item, index) => (
                <tr key={index}>
                  <td>
                    <div className="product-cell">
                      <span className="product-name">{item.name}</span>
                    </div>
                  </td>
                  <td><span className="sku-text">{item.sku}</span></td>
                  <td>{item.category}</td>
                  <td className="text-center">
                    <span className={`qty-badge ${item.currentQty === 0 ? 'qty-zero' : 'qty-low'}`}>
                      {item.currentQty}
                    </span>
                  </td>
                  <td className="text-center">{item.reorderLevel}</td>
                  <td className="text-center">
                    <span className="shortage-badge">{item.shortage}</span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="reports-empty-cell">
                  No low stock items match the current search and category filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderStockMovementsTab = () => (
    <div className="movements-content">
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
              <span>
                {movementTypeOptions.find((option) => option.value === movementTypeFilter)?.label || 'All Types'}
              </span>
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

      <div className="reports-table-wrapper">
        <table className="reports-table stock-movements-report-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Product</th>
              <th>Type</th>
              <th>Quantity</th>
              <th>Reference</th>
              <th>Performed By</th>
            </tr>
          </thead>
          <tbody>
            {filteredMovementHistory.length ? (
              filteredMovementHistory.map((movement, index) => (
                <tr key={index}>
                  <td>{formatMovementDate(movement.date)}</td>
                  <td>
                    <div className="product-cell">
                      <span className="product-name">{movement.product}</span>
                      <span className="sku-text">{movement.code || 'N/A'}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`type-badge ${movement.type === 'Stock In' ? 'type-in' : 'type-out'}`}>
                      {movement.type}
                    </span>
                  </td>
                  <td>
                    <span className={`quantity-text ${String(movement.quantity).startsWith('+') ? 'qty-positive' : 'qty-negative'}`}>
                      {movement.quantity}
                    </span>
                  </td>
                  <td><span className="reference-text">{movement.reference}</span></td>
                  <td className="performed-by-cell">{movement.performedBy}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="reports-empty-cell">
                  No stock movements match the current search and type filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderByCategoryTab = () => (
    <div className="category-content">
      <div className="category-chart-card">
        <h3>Inventory Value</h3>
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

  const renderBySupplierTab = () => (
    <div className="supplier-content">
      <div className="summary-panel-header">
        <div>
          <h3>Procurement</h3>
          <p>Supplier coverage and category support across your inventory network.</p>
        </div>
      </div>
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
      <div className="smart-insights-section">
        <div className="insights-header">
          <div>
            <div className="insights-title-row">
              <div className="insights-title">
                <Lightbulb size={20} />
                Inventory Insights
              </div>
            </div>
            <p className="insights-subtitle">
              Inventory analysis and recommendations for the selected horizon.
            </p>
          </div>
          <div className="insights-toolbar">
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
              disabled={!hasSelectedForecast || forecastLoading}
              onClick={handleGenerateForecast}
            >
              {forecastLoading ? 'Generating...' : 'Generate Insights'}
            </button>
          </div>
        </div>

        {forecastError && <div className="insights-error">{forecastError}</div>}

        {forecastLoading ? (
          <div className="insights-loading">
            <div className="insights-loading-icon">
              <Lightbulb size={26} />
            </div>
            <div className="insights-loading-text">
              Preparing inventory insights...
            </div>
          </div>
        ) : forecastData?.items?.length ? (
          <div className="forecast-results">
            {[
              {
                key: 'highDemandStockoutRisk',
                title: 'High Demand / Stockout Risk',
                dotClass: 'high',
                items: forecastData?.groups?.highDemandStockoutRisk || []
              },
              {
                key: 'mediumDemandMonitor',
                title: 'Medium Demand / Monitor',
                dotClass: 'medium',
                items: forecastData?.groups?.mediumDemandMonitor || []
              },
              {
                key: 'lowDemandStable',
                title: 'Low Demand / Stable',
                dotClass: 'low',
                items: forecastData?.groups?.lowDemandStable || []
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
                      const trendSeries = getTrendSeries(item);
                      const horizon = Number(forecastData?.forecastDays || insightHorizon || trendSeries.length || 7);
                      return (
                        <div key={item.productId || item.sku || item.productName} className={`forecast-card ${item.demandLevel.toLowerCase()}`}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div className="forecast-badge">
                              {item.demandLevel} Demand
                            </div>
                            {item.volatilityTag === 'seasonal_volatile' && (
                              <div className="forecast-volatility-badge">
                                {getVolatilityLevel(item.volatilityScore)}
                              </div>
                            )}
                          </div>
                          <div className="forecast-title">{item.productName}</div>
                          <div className="forecast-subtitle">
                            {item.subtitle || 'Stock approaching reorder level — monitor closely'}
                          </div>
                          <p className="forecast-description">{item.narrative}</p>
                          <div className="forecast-trend-label">{horizon}-Day Demand Trend</div>
                          <div
                            className="forecast-trend-strip"
                            style={{ gridTemplateColumns: `repeat(${Math.max(horizon, 1)}, minmax(0, 1fr))` }}
                          >
                            {trendSeries.slice(0, horizon).map((point, idx) => (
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
                              Lower risk
                            </span>
                            <span className="forecast-trend-legend-item">
                              <span className="forecast-trend-legend-dot elevated"></span>
                              Elevated risk
                            </span>
                            <span className="forecast-trend-legend-item">
                              <span className="forecast-trend-legend-dot critical"></span>
                              Critical risk
                            </span>
                          </div>
                          <div className={`forecast-reco ${item.demandLevel.toLowerCase()}`}>
                            <Lightbulb size={14} />
                            <span>
                              <strong>Recommendation:</strong> {getInsightRecommendation(item)}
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
                              onClick={() => downloadInsightReport(item)}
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
          </div>
        ) : (
          <div className="insights-empty">
            <div className="insights-empty-icon">
              <Lightbulb size={32} />
            </div>
            <p>
              Select a forecast horizon and click <strong>Generate Insights</strong> to see
              inventory insights for your store.
            </p>
            <div className="insights-empty-card">
              <div className="insights-empty-card-title">
                <Package size={18} />
                All Products
              </div>
              <div className="insights-empty-card-text">
                No insights have been generated yet. Select a horizon above and click Generate Insights.
              </div>
            </div>
          </div>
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

        return (
          <div className="insight-modal-overlay" onClick={() => setSelectedInsight(null)}>
            <div className="insight-modal" onClick={(event) => event.stopPropagation()}>
              <div className="insight-modal-header">
                <div>
                  <h3>{selectedInsight.productName}</h3>
                  <p> {modalHorizon}-day forecast analysis</p>
                </div>
                <button
                  type="button"
                  className="modal-close-btn5"
                  title="Close"
                  onClick={() => setSelectedInsight(null)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="insight-modal-risk-row">
                <div className="insight-modal-risk">
                  <span>Stockout Risk</span>
                  <strong>{Math.round(Number(selectedInsight.probability || 0))}%</strong>
                </div>
                <div className="insight-modal-stock">
                  Current stock: {Math.max(0, currentStock)} {unitLabel}
                </div>
              </div>
              {selectedInsight.volatilityTag === 'seasonal_volatile' && (
                <div className="insight-modal-volatility">
                  {getVolatilityLevel(selectedInsight.volatilityScore)} (Score: {Math.round(Number(selectedInsight.volatilityScore || 0))})
                </div>
              )}

              <div className="insight-modal-section-title">Analysis</div>
              <p className="insight-modal-text">
                {selectedInsight.narrative || 'No analysis available for this item.'}
              </p>

              <div className="insight-modal-section-title">
                Demand Evolution ({modalHorizon} days)
              </div>
              <div className="insight-chart-card line-chart">
                <div ref={demandChartRef} className="insight-recharts-shell">
                  {insightChartWidths.demand > 0 && (
                    <RechartsLineChart
                      width={insightChartWidths.demand}
                      height={280}
                      data={demandChartData}
                      margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                      <XAxis
                        dataKey="day"
                        axisLine={{ stroke: '#9CA3AF' }}
                        tickLine={{ stroke: '#9CA3AF' }}
                        tick={{ fill: '#8B94A6', fontSize: 13 }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        axisLine={{ stroke: '#9CA3AF' }}
                        tickLine={{ stroke: '#9CA3AF' }}
                        tick={{ fill: '#8B94A6', fontSize: 13 }}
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

              <div className="insight-modal-section-title">Recent Sales History ({modalHorizon} days)</div>
              <div className="insight-chart-card line-chart">
                <div ref={salesChartRef} className="insight-recharts-shell">
                  {insightChartWidths.sales > 0 && (
                    <RechartsLineChart
                      width={insightChartWidths.sales}
                      height={280}
                      data={salesChartData}
                      margin={{ top: 12, right: 8, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid stroke="#D1D5DB" strokeDasharray="4 4" vertical={false} />
                      <XAxis
                        dataKey="day"
                        axisLine={{ stroke: '#9CA3AF' }}
                        tickLine={{ stroke: '#9CA3AF' }}
                        tick={{ fill: '#8B94A6', fontSize: 13 }}
                      />
                      <YAxis
                        domain={[0, maxSales]}
                        allowDecimals={false}
                        axisLine={{ stroke: '#9CA3AF' }}
                        tickLine={{ stroke: '#9CA3AF' }}
                        tick={{ fill: '#8B94A6', fontSize: 13 }}
                      />
                      <RechartsTooltip
                        content={<InventoryInsightTooltip valueFormatter={(value) => `Sales : ${value}`} />}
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
                {!hasRecentSalesData && (
                  <div className="insight-chart-empty">No recent sales data</div>
                )}
              </div>

              <div className="insight-modal-section-title">Recommendation</div>
              <div className="insight-modal-recommendation">
                <Lightbulb size={14} />
                <span>{getInsightRecommendation(selectedInsight)}</span>
              </div>

              <div className="insight-modal-meta">
                <div><span>SKU:</span> <strong>{selectedInsight.sku || 'N/A'}</strong></div>
                <div><span>Category:</span> <strong>{categoryLabel}</strong></div>
                <div><span>Reorder Level:</span> <strong>{reorderLevel} {unitLabel}</strong></div>
                <div><span>Reorder Qty:</span> <strong>{reorderQty} {unitLabel}</strong></div>
                <div><span>Supplier:</span> <strong>{supplierLabel}</strong></div>
                <div><span>Cost:</span> <strong>{formatCurrency(costValue)}</strong></div>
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
          <div className="insight-modal product-detail-modal" onClick={(event) => event.stopPropagation()}>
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

            <div className="product-detail-grid">
              <div className="product-detail-row">
                <span>Current stock</span>
                <strong>{selectedProduct.currentStock.toLocaleString()}</strong>
              </div>
              <div className="product-detail-row">
                <span>Minimum level</span>
                <strong>{selectedProduct.minimumLevel.toLocaleString()}</strong>
              </div>
              <div className="product-detail-row">
                <span>Maximum level</span>
                <strong>{selectedProduct.maximumLevel.toLocaleString()}</strong>
              </div>
              <div className="product-detail-row">
                <span>Unit cost</span>
                <strong>{formatCurrency(selectedProduct.unitCost)}</strong>
              </div>
              <div className="product-detail-row">
                <span>Inventory value</span>
                <strong>{formatCurrency(selectedProduct.inventoryValue)}</strong>
              </div>
              <div className="product-detail-row">
                <span>Supplier</span>
                <strong>{selectedProduct.supplier || 'Unknown'}</strong>
              </div>
              <div className="product-detail-row">
                <span>Status</span>
                <strong>{selectedProduct.statusLabel}</strong>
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
        {isLoading && (
          <div style={{ padding: '12px 0', color: '#6b7280' }}>
            Loading report...
          </div>
        )}
        {loadError && (
          <div style={{ padding: '12px 0', color: '#ef4444' }}>
            {loadError}
          </div>
        )}
        {activeTab === 'summary' && renderSummaryTab()}
        {activeTab === 'stockStatus' && renderLowStockTab()}
        {activeTab === 'stockMovement' && renderStockMovementsTab()}
        {activeTab === 'procurement' && renderBySupplierTab()}
        {activeTab === 'inventoryValue' && renderByCategoryTab()}
      </div>
    </div>
  );
};

export default InventoryReports;
