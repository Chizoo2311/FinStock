// Plain-language lines for replacements and damaged stock (server/utils/productQuality.js), and the
// "Most Replaced Products" list for the Sales Summary. Every figure is counted from records; nothing is estimated.

const units = (n) => `${Number(n).toLocaleString('en-US')} ${Number(n) === 1 ? 'unit' : 'units'}`;
const reasonText = (reasons) => (reasons?.length ? `, mostly for "${reasons[0].reason}"` : '');

// Short label for the insight tables, or null when nothing needs attention.
export const qualityBadge = (quality) => {
  if (!quality || !['often', 'high'].includes(quality.flag)) return null;
  const replaced = ['often', 'high'].includes(quality.replacementFlag);
  const damaged = ['often', 'high'].includes(quality.damageFlag);
  const what = replaced && damaged ? 'Often replaced and damaged' : replaced ? 'Often replaced' : 'Often damaged';
  return { label: what, tone: quality.flag };
};

// Lines for the product window. Returns null when the server sent nothing.
export const qualityLines = (quality) => {
  if (!quality) return null;
  const days = quality.windowDays || 90;
  const lines = [];
  if (quality.replacementCases > 0) {
    const rate = quality.replacementRate === null ? '' : ` (${quality.replacementRate}%)`;
    lines.push(quality.unitsSold > 0
      ? `${units(quality.replacedUnits)} of ${units(quality.unitsSold)} sold in the last ${days} days ${quality.replacedUnits === 1 ? 'was' : 'were'} replaced${rate}${reasonText(quality.topReasons)}.`
      : `${units(quality.replacedUnits)} replaced in the last ${days} days${reasonText(quality.topReasons)}, with no sales recorded in that time.`);
  }
  if (quality.suppliers?.length) {
    const named = quality.suppliers.map((s) => `${s.name} (${units(s.units)}${s.certainty === 'likely' ? ', likely' : ''})`).join(', ');
    lines.push(`Replaced units came from: ${named}.`);
  }
  if (quality.damageRecords > 0) {
    const rate = quality.damageRate === null ? '' : ` (${quality.damageRate}% of units that went out)`;
    lines.push(`${units(quality.damagedUnits)} written off as damaged in the store in the last ${days} days${rate}.`);
  }
  if (!lines.length) lines.push(`No replacements or damaged stock in the last ${days} days.`);
  const flagged = ['often', 'high'].includes(quality.flag);
  if (flagged) {
    lines.push(quality.damageFlag === 'often' || quality.damageFlag === 'high'
      ? 'Check how it is stored and handled, and raise it with the supplier if it arrives damaged, before ordering more.'
      : 'Check how it is packed and handed over, and raise it with the supplier, before ordering more.');
  } else if (quality.replacementFlag === 'too-few' || quality.damageFlag === 'too-few') {
    lines.push('Too few cases yet to call it a pattern.');
  }
  return { lines, flag: flagged ? quality.flag : 'none' };
};

// Products replaced most in the chosen period, with the share of the units sold in that period.
// Rejected and cancelled requests are not counted. Key matches the sales ranking (SKU, or name without one).
export const mostReplacedProducts = (records, productRanking, limit = 5) => {
  const sold = new Map((productRanking || []).map((row) => [String(row.sku && row.sku !== '-' ? row.sku : row.product), row.unitsSold]));
  const byProduct = new Map();
  for (const record of records || []) {
    if (['Rejected', 'Cancelled'].includes(record.status)) continue;
    const seen = new Set();
    for (const item of record.requestedItems || []) {
      const key = String(item.sku || item.name || 'Unnamed');
      const entry = byProduct.get(key) || { key, name: item.name || 'Unnamed', sku: item.sku || '', units: 0, cases: 0, reasons: new Map(), suppliers: new Map() };
      entry.units += Number(item.quantity) || 0;
      if (!seen.has(key)) { entry.cases += 1; seen.add(key); }
      const reason = String(item.reason || 'Not recorded');
      entry.reasons.set(reason, (entry.reasons.get(reason) || 0) + (Number(item.quantity) || 0));
      if (item.supplier?.name) {
        const current = entry.suppliers.get(item.supplier.name) || { units: 0, likely: false };
        current.units += Number(item.quantity) || 0;
        current.likely = current.likely || item.supplier.certainty !== 'sure';
        entry.suppliers.set(item.supplier.name, current);
      }
      byProduct.set(key, entry);
    }
  }
  return [...byProduct.values()]
    .map((entry) => {
      const unitsSold = sold.get(entry.key) || 0;
      const topReason = [...entry.reasons].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      const [supplierName, supplierInfo] = [...entry.suppliers].sort((a, b) => b[1].units - a[1].units)[0] || [];
      return { name: entry.name, sku: entry.sku, units: entry.units, cases: entry.cases, unitsSold, topReason,
        supplier: supplierName ? { name: supplierName, likely: supplierInfo.likely, others: entry.suppliers.size - 1 } : null,
        rate: unitsSold > 0 ? Math.round((entry.units / unitsSold) * 1000) / 10 : null };
    })
    .sort((a, b) => b.units - a.units || b.cases - a.cases || a.name.localeCompare(b.name))
    .slice(0, limit);
};
