// How often a product comes back from customers (Item Replacements) or is written off as damaged in the
// store (Stock Out with reason Damage), over the last 90 days. A product is flagged only with enough
// evidence: one return, or a product that sold only a few units, is not a pattern.
const WINDOW_DAYS = 90;
const MIN_CASES = 2;
const MIN_UNITS = 10;
const OFTEN_PERCENT = 5;
const HIGH_PERCENT = 10;

const round1 = (value) => Math.round(value * 10) / 10;
const rank = { none: 0, often: 1, high: 2 };

const flagFor = (cases, units, base) => {
  if (cases < MIN_CASES || base < MIN_UNITS) return cases > 0 ? 'too-few' : 'none';
  const percent = (units / base) * 100;
  return percent >= HIGH_PERCENT ? 'high' : percent >= OFTEN_PERCENT ? 'often' : 'none';
};

// replacements: [{ units, reason }] for this product in the window (pending, approved or completed requests).
// damage: [{ units }] stock-out records with reason Damage in the window.
function productQuality({ unitsSold = 0, replacements = [], damage = [] }) {
  const replacedUnits = replacements.reduce((sum, r) => sum + (Number(r.units) || 0), 0);
  const damagedUnits = damage.reduce((sum, d) => sum + (Number(d.units) || 0), 0);
  const reasons = new Map();
  for (const r of replacements) {
    const reason = String(r.reason || 'Not recorded').trim() || 'Not recorded';
    reasons.set(reason, (reasons.get(reason) || 0) + (Number(r.units) || 0));
  }
  const topReasons = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([reason, units]) => ({ reason, units }));
  // Which supplier the replaced units came from (utils/replacementSuppliers.js); "likely" when not certain.
  const bySupplier = new Map();
  for (const r of replacements) {
    if (!r.supplier?.name) continue;
    const entry = bySupplier.get(r.supplier.name) || { name: r.supplier.name, units: 0, certainty: 'sure' };
    entry.units += Number(r.units) || 0;
    if (r.supplier.certainty !== 'sure') entry.certainty = 'likely';
    bySupplier.set(r.supplier.name, entry);
  }
  const suppliers = [...bySupplier.values()].sort((a, b) => b.units - a.units);
  const unknownSupplierUnits = replacements.filter((r) => !r.supplier?.name).reduce((sum, r) => sum + (Number(r.units) || 0), 0);
  // Replacements are compared with units sold; damage with every unit that went out (sold or damaged).
  const replacementFlag = flagFor(replacements.length, replacedUnits, unitsSold);
  const damageFlag = flagFor(damage.length, damagedUnits, unitsSold + damagedUnits);
  const worst = [replacementFlag, damageFlag].filter((flag) => rank[flag] !== undefined)
    .sort((a, b) => rank[b] - rank[a])[0] || 'none';
  return {
    windowDays: WINDOW_DAYS,
    unitsSold,
    replacementCases: replacements.length,
    replacedUnits,
    replacementRate: unitsSold > 0 ? round1((replacedUnits / unitsSold) * 100) : null,
    topReasons,
    suppliers,
    unknownSupplierUnits,
    replacementFlag,
    damageRecords: damage.length,
    damagedUnits,
    damageRate: unitsSold + damagedUnits > 0 ? round1((damagedUnits / (unitsSold + damagedUnits)) * 100) : null,
    damageFlag,
    flag: rank[worst] > 0 ? worst : 'none'
  };
}

module.exports = { WINDOW_DAYS, MIN_CASES, MIN_UNITS, OFTEN_PERCENT, HIGH_PERCENT, productQuality };
