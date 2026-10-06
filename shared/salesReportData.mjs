import { summarizePerformance } from '../../client/src/utils/salesPerformance.mjs';
import { selectReplacementSources, replacementCaseType } from '../../client/src/utils/replacementReport.mjs';
import { summarizeReplacementReasons } from '../../client/src/utils/replacementReasons.mjs';
const normalizeLookupValue = value => String(value || '').trim().toLowerCase();
const toDateInputValue = date => date.toISOString().slice(0, 10);
const isReplacementSale = sale => Boolean(sale?.replacementItems?.length || sale?.issuedReplacementItems?.length);
const isCompletedSale = sale => {
  const status = String(sale?.status || '').trim().toLowerCase();
  return ['completed','complete','paid','success','successful','done'].includes(status)
    || (isReplacementSale(sale) && ['approved','returned','partial return','partial-return','pending','rejected','cancelled'].includes(status));
};
const hasSaleCashImpact = sale => String(sale?.status || '').toLowerCase() === 'completed';
export function buildSalesReport({ sales = [], products = [], replacementRequests = [], cashAdjustments = [], cashBalance, cashSummary, start, end, dateFilter, caseType = 'All', caseStatus = 'All' }) {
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

    return {
      rangeLabel: `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      performance, previousPerformance, performanceHasHistory: prevCompleted.length > 0 && dateFilter !== 'All Time',
      performanceTransactions: recentTransactions.filter((transaction) => completed.some((sale) => String(sale._id) === transaction.id)),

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

}
