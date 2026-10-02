export function summarizePerformance(sales) {
  const totals = sales.reduce((sum, sale) => {
    const gross = Number(sale.subtotal ?? sale.total ?? 0);
    const discounts = Number(sale.discountAmount || 0);
    sum.gross += gross;
    sum.discounts += discounts;
    sum.net += Number(sale.taxableAmount ?? Math.max(0, gross - discounts));
    sum.vat += Number(sale.taxAmount || 0);
    sum.final += Number(sale.total || 0);
    sum.items += (sale.items || []).reduce((count, item) => count + Number(item.quantity || 0), 0);
    return sum;
  }, { gross:0, discounts:0, net:0, vat:0, final:0, items:0 });
  return { ...totals, transactions:sales.length, average:sales.length ? totals.net / sales.length : 0 };
}
export function performanceComparison(current, previous, hasHistory) {
  if (!hasHistory) return 'No previous-period data';
  if (previous === 0) return current === 0 ? 'No change vs previous period' : 'No nonzero previous baseline';
  const change = (current - previous) / previous * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(1)}% vs previous period`;
}

// Keep the complete selected range readable without dropping days or sales.
export function defaultPerformanceInterval(calendarDays) {
  if (calendarDays <= 14) return 'day';
  if (calendarDays <= 70) return 'week';
  return 'month';
}
