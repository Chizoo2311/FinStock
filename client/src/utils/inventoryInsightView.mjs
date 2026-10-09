// Display helpers for inventory insights. Every number and action comes from the
// server decision; this file only chooses short wording and groups rows.
export const ACTION_ORDER = ['ORDER_NOW', 'ORDER_SOON', 'WAIT_FOR_PO', 'HOLD', 'OVERSTOCK'];

export const ACTION_META = {
  ORDER_NOW: { label: 'Order now', tone: 'danger' },
  ORDER_SOON: { label: 'Order soon', tone: 'warning' },
  WAIT_FOR_PO: { label: 'Wait for delivery', tone: 'warning' },
  HOLD: { label: 'Enough stock', tone: 'stable' },
  OVERSTOCK: { label: 'Too much stock', tone: 'overstock' },
  REVIEW_DATA: { label: 'Check sales data', tone: 'review' }
};

const count = (value) => Number(value).toLocaleString('en-PH');
const units = (value) => `${count(value)} ${Number(value) === 1 ? 'unit' : 'units'}`;

// Short table wording: "No order needed", "Order 40 units", "Too much stock".
export function shortAction(item) {
  const quantity = Number(item?.orderQuantity) || 0;
  switch (item?.actionCode) {
    case 'ORDER_NOW': return quantity > 0 ? `Order ${units(quantity)} now` : 'Order now';
    case 'ORDER_SOON': return quantity > 0 ? `Order ${units(quantity)}` : 'Order soon';
    case 'WAIT_FOR_PO': return 'Wait for delivery';
    case 'HOLD': return 'No order needed';
    case 'OVERSTOCK': return 'Too much stock';
    case 'REVIEW_DATA': return 'Check sales data';
    default: return 'Not available';
  }
}

// "6 days", "about 4 weeks", "2+ months"; null when no sales rate exists.
export function coverText(days) {
  if (days === null || days === undefined || !Number.isFinite(Number(days))) return 'No sales pace yet';
  const value = Number(days);
  if (value < 1) return 'Less than a day';
  if (value < 14) return `${Math.round(value)} ${Math.round(value) === 1 ? 'day' : 'days'}`;
  if (value < 60) return `about ${Math.round(value / 7)} weeks`;
  return '2+ months';
}

export function dateText(day) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// Rows for the Action Mix: widths are true shares, so an empty action has no bar.
export function actionMixRows(actionMix) {
  const rows = ACTION_ORDER.map((code) => ({ code, ...ACTION_META[code], count: actionMix?.[code]?.count || 0,
    units: actionMix?.[code]?.units || 0, value: actionMix?.[code]?.value || 0 }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return rows.map((row) => ({ ...row, share: total ? (row.count / total) * 100 : 0 }));
}

export function filterByAction(rows, filter) {
  return filter === 'all' ? rows : rows.filter((row) => row.actionCode === filter);
}

// Colour follows the situation, not the screen: green when nothing needs doing.
export function verdictTone(item) {
  return ACTION_META[item?.actionCode]?.tone || 'review';
}
