// Read existing cases directly; embedded legacy sales are only a fallback.
export function selectReplacementSources(cases, legacySales, start, end) {
  const modernSales = new Set(cases.map(record => String(record.originalSale?._id || record.sale || '')));
  const inPeriod = value => { const date = new Date(value); return date >= start && date <= end; };
  return [
    ...cases.filter(record => inPeriod(record.createdAt)).map(record => ({ ...record, reportModern: true })),
    ...legacySales.filter(record => !modernSales.has(String(record._id || '')) && inPeriod(record.replacementStartDate || record.returnedAt || record.createdAt))
  ];
}
export function replacementCaseType(record) {
  if (record.reportModern) return (record.items || []).some(item => item.resolution === 'exchange') ? 'Exchange' : 'Replacement';
  const identity = item => String(item.product?._id || item.product || item.sku || item.name || '');
  return (record.issuedReplacementItems || []).some(item => !(record.replacementItems || []).some(original => identity(original) === identity(item) && Number(original.price) === Number(item.price))) ? 'Exchange' : 'Replacement';
}
