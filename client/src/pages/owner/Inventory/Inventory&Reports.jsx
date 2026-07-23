// src/pages/owner/Inventory/InventoryReports.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Calendar,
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

const InventoryReports = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('summary');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isMovementTypeMenuOpen, setIsMovementTypeMenuOpen] = useState(false);
  const [lowStockSearchTerm, setLowStockSearchTerm] = useState('');
  const [movementSearchTerm, setMovementSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [lowStockPage, setLowStockPage] = useState(1);
  const [movementPage, setMovementPage] = useState(1);
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const lowStockPerPage = 10;
  const [dateFilter, setDateFilter] = useState('Last 30 Days');
  const [insightHorizon, setInsightHorizon] = useState('7');
  const [insightRefreshToken, setInsightRefreshToken] = useState(0);
  const [isForecastMenuOpen, setIsForecastMenuOpen] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState('');
  const [selectedInsight, setSelectedInsight] = useState(null);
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

  const buildLinePath = (values, maxValue = 100) => {
    if (!Array.isArray(values) || values.length === 0) return '';
    const safeMax = Math.max(1, Number(maxValue) || 1);
    return values
      .map((value, index) => {
        const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 100;
        const y = 100 - (Math.max(0, Number(value) || 0) / safeMax) * 100;
        return `${x},${Math.max(0, Math.min(100, y))}`;
      })
      .join(' ');
  };

  const buildAreaPath = (linePath) => {
    if (!linePath) return '';
    const points = linePath.split(' ');
    const first = points[0];
    const last = points[points.length - 1];
    const [firstX] = first.split(',');
    const [lastX] = last.split(',');
    return `M ${first} L ${points.slice(1).join(' L ')} L ${lastX},100 L ${firstX},100 Z`;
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

  useEffect(() => {
    setLowStockPage(1);
  }, [selectedCategory, lowStockSearchTerm]);

  useEffect(() => {
    setMovementPage(1);
  }, [movementTypeFilter, movementSearchTerm, entriesPerPage]);

  const lowStockTotalPages = Math.max(1, Math.ceil(filteredLowStockItems.length / lowStockPerPage));
  const safeLowStockPage = Math.min(lowStockPage, lowStockTotalPages);
  const lowStockStart = (safeLowStockPage - 1) * lowStockPerPage;
  const paginatedLowStockItems = filteredLowStockItems.slice(lowStockStart, lowStockStart + lowStockPerPage);

  const movementTotalPages = Math.max(1, Math.ceil(filteredMovementHistory.length / entriesPerPage));
  const safeMovementPage = Math.min(movementPage, movementTotalPages);
  const movementStart = (safeMovementPage - 1) * entriesPerPage;
  const paginatedMovementHistory = filteredMovementHistory.slice(movementStart, movementStart + entriesPerPage);

  const forecastOptions = [
    { value: '7', label: '7 Day Horizon' },
    { value: '14', label: '14 Day Horizon' },
    { value: '30', label: '30 Day Horizon' }
  ];
  const selectedForecastLabel =
    forecastOptions.find((option) => option.value === insightHorizon)?.label || '7-day horizon';
  const hasSelectedForecast = Boolean(insightHorizon);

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

  const handleInsightAction = (action, insight) => {
    const label = String(action?.label || '').toLowerCase();
    if (!label) return;

    if (label.includes('view product')) {
      navigate('/owner/inventory/product-catalog');
      return;
    }

    if (label.includes('view products')) {
      navigate('/owner/inventory/product-catalog');
      return;
    }

    if (label.includes('create po')) {
      navigate('/owner/inventory/supply-procurement');
      return;
    }

    if (label.includes('view history')) {
      navigate('/owner/inventory/stock-management');
      return;
    }

    if (label.includes('view trend') || label.includes('adjust level')) {
      navigate('/owner/inventory/inventory-reports');
      return;
    }

    if (label.includes('create promotion')) {
      navigate('/owner/inventory/product-catalog');
      return;
    }

    if (label.includes('schedule audit')) {
      navigate('/owner/inventory/inventory-status');
    }
  };

  const renderSummaryTab = () => (
    <div className="summary-content">
      <div className="summary-charts">
        {/* Stock Distribution Donut Chart */}
        <div className="chart-card">
          <h3>Stock Distribution</h3>
          <div className="report-donut-section">
            <div className="report-donut-container">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={reportData.stockDistribution}
                    dataKey="percentage"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={100}
                    paddingAngle={1}
                    stroke="none"
                  >
                    {(reportData.stockDistribution || []).map((item, index) => (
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
            <div className="report-category-legend">
              {reportData.stockDistribution.map((item, index) => (
                <div key={index} className="report-legend-indicator">
                  <div className="report-legend-dot" style={{ background: item.color }} />
                  <span className="report-legend-label">{item.status} ({item.percentage}%)</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Inventory by Category Bar Chart */}
        <div className="chart-card">
          <h3>Inventory by Category</h3>
          {(() => {
            const maxCategoryValue = Math.max(
              0,
              ...reportData.categoryValueData.map((c) => Number(c.value) || 0)
            );
            const axisSteps = [1, 0.75, 0.5, 0.25, 0];
            return (
              <div className="inv-bar-chart">
                <div className="chart-y-axis">
                  {axisSteps.map((ratio, index) => {
                    const value = maxCategoryValue * ratio;
                    return (
                      <span key={index}>
                        {formatCurrency(value)}
                      </span>
                    );
                  })}
                </div>
            <div className="inv-bar-chart-area">
              {reportData.categoryValueData.slice(0, 5).map((cat, idx) => {
                const maxValue = Math.max(
                  1,
                  ...reportData.categoryValueData.map((c) => Number(c.value) || 0)
                );
                const safeValue = Number(cat.value) || 0;
                const heightPercentage = (safeValue / maxValue) * 100;
                const barHeight = safeValue > 0 ? `max(24px, ${heightPercentage}%)` : '8px';
                return (
                  <div key={idx} className="inv-bar-column">
                    <div className="inv-bar-wrapper">
                      <div
                        className={`inv-bar ${safeValue > 0 ? '' : 'is-empty'}`}
                        style={{ height: barHeight }}
                      >
                        <span className="inv-bar-value">{formatCurrency(safeValue / 1000)}K</span>
                      </div>
                    </div>
                    <span className="inv-bar-label">{cat.category}</span>
                  </div>
                );
              })}
            </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );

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

      <div className="reports-table-wrapper">
        <table className="reports-table">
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
            {paginatedLowStockItems.length ? (
              paginatedLowStockItems.map((item, index) => (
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
      {filteredLowStockItems.length > 0 && (
        <div className="st-pagination">
          <span className="st-pagination-info">
            Showing <strong>{lowStockStart + 1}-{Math.min(lowStockStart + lowStockPerPage, filteredLowStockItems.length)}</strong> of <strong>{filteredLowStockItems.length}</strong>
          </span>
          <div className="st-pagination-controls">
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setLowStockPage((p) => Math.max(1, p - 1))}
              disabled={safeLowStockPage === 1}
            >
              <ChevronDown size={16} className="st-chevron-left" />
              Prev
            </button>
            {Array.from({ length: lowStockTotalPages }, (_, i) => i + 1)
              .slice(
                Math.max(0, safeLowStockPage - 3),
                Math.min(lowStockTotalPages, safeLowStockPage + 2)
              )
              .map((page) => (
                <button
                  key={page}
                  type="button"
                  className={`st-page-num ${page === safeLowStockPage ? 'active' : ''}`}
                  onClick={() => setLowStockPage(page)}
                >
                  {page}
                </button>
              ))}
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setLowStockPage((p) => Math.min(lowStockTotalPages, p + 1))}
              disabled={safeLowStockPage === lowStockTotalPages}
            >
              Next
              <ChevronDown size={16} className="st-chevron-right" />
            </button>
          </div>
        </div>
      )}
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
        <table className="reports-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Product</th>
              <th>SKU</th>
              <th>Type</th>
              <th>Quantity</th>
              <th>Reference</th>
              <th>Performed By</th>
            </tr>
          </thead>
          <tbody>
            {paginatedMovementHistory.length ? (
              paginatedMovementHistory.map((movement, index) => (
                <tr key={index}>
                  <td>{formatMovementDate(movement.date)}</td>
                  <td>
                    <div className="product-cell">
                      <span className="product-name">{movement.product}</span>
                    </div>
                  </td>
                  <td><span className="sku-text">{movement.code}</span></td>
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
                  <td>{movement.performedBy}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" className="reports-empty-cell">
                  No stock movements match the current search and type filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filteredMovementHistory.length > 0 && (
        <div className="st-pagination">
          <span className="st-pagination-info">
            Showing <strong>{movementStart + 1}-{Math.min(movementStart + entriesPerPage, filteredMovementHistory.length)}</strong> of <strong>{filteredMovementHistory.length}</strong>
          </span>
          <div className="st-pagination-controls">
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setMovementPage((p) => Math.max(1, p - 1))}
              disabled={safeMovementPage === 1}
            >
              <ChevronDown size={16} className="st-chevron-left" />
              Prev
            </button>
            {Array.from({ length: movementTotalPages }, (_, i) => i + 1)
              .slice(
                Math.max(0, safeMovementPage - 3),
                Math.min(movementTotalPages, safeMovementPage + 2)
              )
              .map((page) => (
                <button
                  key={page}
                  type="button"
                  className={`st-page-num ${page === safeMovementPage ? 'active' : ''}`}
                  onClick={() => setMovementPage(page)}
                >
                  {page}
                </button>
              ))}
            <button
              type="button"
              className="st-page-btn"
              onClick={() => setMovementPage((p) => Math.min(movementTotalPages, p + 1))}
              disabled={safeMovementPage === movementTotalPages}
            >
              Next
              <ChevronDown size={16} className="st-chevron-right" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderByCategoryTab = () => (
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

  const renderBySupplierTab = () => (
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
      {/* Header */}
      <div className="reports-header">
        <div className="header-title-section">
          <h1>Inventory Reports</h1>
          <p>Analytics, insights, and performance metrics</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div className="date-filter-dropdown">
            <Calendar size={18} />
            <select className="date-select" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
              <option>Last 90 Days</option>
              <option>This Year</option>
            </select>
          </div>
          <button className="export-report-btn" type="button" onClick={downloadForecastReport}>
            <Upload size={18} />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Summary Stats Cards */}
      <div className="summary-stats-grid">
        <div className="stat-card primary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Total Inventory Value</div>
              <div className="stat-value">{formatCurrency(reportData.summary.totalInventoryValue)}</div>
              <div className="stat-description">At cost price</div>
            </div>
            <div className="stat-icon icon-primary">
              <DollarSign size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card secondary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Total SKUs</div>
              <div className="stat-value">{reportData.summary.totalSkus}</div>
              <div className="stat-description">Active products</div>
            </div>
            <div className="stat-icon icon-secondary">
              <Package size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card tertiary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Low Stock Items</div>
              <div className="stat-value">{reportData.summary.lowStockItems}</div>
              <div className="stat-description">Need attention</div>
            </div>
            <div className="stat-icon icon-tertiary">
              <TrendingDown size={24} />
            </div>
          </div>
        </div>

        <div className="stat-card quaternary">
          <div className="stat-content-wrapper">
            <div className="stat-content">
              <div className="stat-label">Categories</div>
              <div className="stat-value">{reportData.summary.categories}</div>
              <div className="stat-description">Product types</div>
            </div>
            <div className="stat-icon icon-quaternary">
              <BarChart3 size={24} />
            </div>
          </div>
        </div>
      </div>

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
          className={`tab-btn ${activeTab === 'lowStock' ? 'active' : ''}`}
          onClick={() => setActiveTab('lowStock')}
        >
          <TrendingDown size={16} />
          Low Stock
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'movements' ? 'active' : ''}`}
          onClick={() => setActiveTab('movements')}
        >
          <TrendingUp size={16} />
          Stock Movements
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'category' ? 'active' : ''}`}
          onClick={() => setActiveTab('category')}
        >
          <BarChart3 size={16} />
          By Category
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'supplier' ? 'active' : ''}`}
          onClick={() => setActiveTab('supplier')}
        >
          <FileText size={16} />
          By Supplier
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
        {activeTab === 'lowStock' && renderLowStockTab()}
        {activeTab === 'movements' && renderStockMovementsTab()}
        {activeTab === 'category' && renderByCategoryTab()}
        {activeTab === 'supplier' && renderBySupplierTab()}
      </div>
    </div>
  );
};

export default InventoryReports;
