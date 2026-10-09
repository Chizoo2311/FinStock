const { shiftDay } = require('./demandHistory');

// Single source of truth for inventory actions. Gemini may explain a decision
// but never changes the action, priority or any number produced here.
const ACTIONS = {
  ORDER_NOW: { priority: 'Critical', rank: 0 },
  ORDER_SOON: { priority: 'Warning', rank: 1 },
  WAIT_FOR_PO: { priority: 'Warning', rank: 2 },
  REVIEW_DATA: { priority: 'Review', rank: 3 },
  HOLD: { priority: 'Stable', rank: 4 },
  OVERSTOCK: { priority: 'Overstock', rank: 5 }
};
const SOON_MARGIN_DAYS = 7;
const OVERSTOCK_COVER_DAYS = 90;
// Below this weighted daily rate (about one unit per 20 days) stock is slow-moving.
const RECENT_SURGE_RATIO = 2;
const RECENT_SURGE_MIN_GAP = 1; // units/day
const SLOW_MOVING_DAILY_DEMAND = 0.05;

const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

function decideInventoryAction(item, horizon) {
  const summary = item.historySummary || {};
  const supply = item.supply || {};
  const stock = Math.max(0, num(item.currentStock ?? item.currentQty));
  const reorderLevel = Math.max(0, num(item.reorderLevel));
  const due = Math.max(0, num(supply.dueUnits));
  const lead = Number.isFinite(Number(supply.leadTimeDays)) && supply.leadTimeDays !== null && Number(supply.leadTimeDays) > 0
    ? Number(supply.leadTimeDays) : null;
  const usual = summary.eligible ? Math.max(0, num(summary.weightedDailyDemand)) : null;
  const recent = summary.eligible ? Math.max(0, num(summary.last7Units) / 7) : null;
  // A long-run average hides a sudden jump. Timing uses the faster of the two rates;
  // order size uses the usual rate so one bulk day does not inflate purchases.
  // When one day made up at least half of the week, that day is left out of the pace:
  // a single bulk sale should not decide when to order.
  const peak = Math.max(0, num(summary.last7Peak));
  const onePeak = summary.eligible && peak > 0 && peak / Math.max(1, num(summary.last7Units)) >= 0.5;
  const pace = onePeak ? Math.max(0, num(summary.last7Units) - peak) / 6 : recent;
  const surge = usual !== null && pace >= usual * RECENT_SURGE_RATIO && pace - usual >= RECENT_SURGE_MIN_GAP;
  const daily = surge ? pace : usual;
  const reasons = [];
  if (lead === null) reasons.push('LEAD_TIME_UNKNOWN');
  if (num(supply.uncertainUnits) > 0) reasons.push('PO_DATE_UNCERTAIN');
  if (surge) reasons.push('RECENT_SURGE');
  if (summary.spikeDominated) reasons.push('SALES_SPIKE');

  const daysOfCover = daily ? stock / daily : stock <= 0 ? 0 : null;
  const stockoutDate = daily && stock > 0 && item.forecastStartDate ? shiftDay(item.forecastStartDate, Math.floor(daysOfCover)) : null;
  const cover = (units) => (daily ? units / daily : null);

  // Order up to the reorder point (or the sales expected while waiting for delivery, if larger)
  // plus `horizon` days of usual sales, net of due POs. The "Stock up for" days therefore always
  // add to the order instead of disappearing under the reorder point.
  const targetUnits = usual !== null
    ? Math.ceil(Math.max(reorderLevel, usual * (lead || 0)) + usual * horizon)
    : reorderLevel;
  const orderQuantity = Math.max(0, Math.ceil(targetUnits - stock - due));

  let actionCode;
  if (stock <= 0 && (reorderLevel > 0 || daily)) {
    actionCode = lead !== null && daily && due > 0 && cover(due) >= lead ? 'WAIT_FOR_PO' : 'ORDER_NOW';
    reasons.push('ZERO_STOCK');
    if (actionCode === 'WAIT_FOR_PO') reasons.push('PO_DUE_COVERS');
  } else if (daily === null && reorderLevel > 0 && stock <= reorderLevel) {
    // Too little history to estimate sales, but the reorder point alone says stock is low.
    reasons.push('INSUFFICIENT_HISTORY');
    if (due > 0 && stock + due > reorderLevel) { actionCode = 'WAIT_FOR_PO'; reasons.push('PO_DUE_COVERS'); }
    else { actionCode = 'ORDER_SOON'; reasons.push('BELOW_REORDER'); }
  } else if (daily === null) {
    actionCode = 'REVIEW_DATA';
    reasons.push('INSUFFICIENT_HISTORY');
  } else if (stock > reorderLevel && (daily < SLOW_MOVING_DAILY_DEMAND || daysOfCover > OVERSTOCK_COVER_DAYS)) {
    actionCode = 'OVERSTOCK';
    reasons.push(daily < SLOW_MOVING_DAILY_DEMAND ? 'SLOW_MOVING' : 'COVER_OVER_90_DAYS');
  } else if (lead !== null) {
    const withDue = cover(stock + due);
    if (cover(stock) >= lead + SOON_MARGIN_DAYS && stock > reorderLevel) {
      actionCode = 'HOLD';
      reasons.push('COVER_SUFFICIENT');
    } else if (cover(stock) < lead && withDue >= lead) {
      actionCode = 'WAIT_FOR_PO';
      reasons.push('PO_DUE_COVERS');
    } else if (withDue < lead) {
      actionCode = 'ORDER_NOW';
      reasons.push('STOCK_SHORT_OF_LEAD_TIME');
    } else {
      actionCode = 'ORDER_SOON';
      reasons.push(stock <= reorderLevel ? 'BELOW_REORDER' : 'COVER_NEAR_LEAD_TIME');
    }
  } else if (stock <= reorderLevel) {
    // Without a lead time the reorder level is the only trigger available.
    if (due > 0 && stock + due > reorderLevel) { actionCode = 'WAIT_FOR_PO'; reasons.push('PO_DUE_COVERS'); }
    else { actionCode = 'ORDER_SOON'; reasons.push('BELOW_REORDER'); }
  } else if (daysOfCover < SOON_MARGIN_DAYS) {
    actionCode = 'ORDER_SOON';
    reasons.push('COVER_UNDER_7_DAYS');
  } else {
    actionCode = 'HOLD';
    reasons.push('COVER_SUFFICIENT');
  }

  // An order action with nothing to order is not an order: wait for the delivery or hold.
  if (['ORDER_NOW', 'ORDER_SOON'].includes(actionCode) && stock > 0 && orderQuantity === 0) {
    actionCode = due > 0 ? 'WAIT_FOR_PO' : 'HOLD';
    reasons.push('NO_ORDER_NEEDED');
  }
  const holdLike = ['HOLD', 'OVERSTOCK', 'REVIEW_DATA'].includes(actionCode);
  const quantity = holdLike || actionCode === 'WAIT_FOR_PO' && orderQuantity === 0 ? 0 : orderQuantity;
  const unitCost = Math.max(0, num(item.cost));
  return {
    actionCode, priority: ACTIONS[actionCode].priority, priorityRank: ACTIONS[actionCode].rank,
    dailyDemand: usual, recentDailyDemand: recent, paceDemand: daily, recentSurge: surge,
    daysOfCoverUsual: usual ? Math.round(stock / usual * 10) / 10 : null, daysOfCover: daysOfCover === null ? null : Math.round(daysOfCover * 10) / 10, stockoutDate,
    leadTimeDays: lead, leadTimeSource: lead === null ? 'unknown' : supply.leadTimeSource || 'history',
    orderQuantity: quantity, orderValue: quantity * unitCost, reasonCodes: [...new Set(reasons)]
  };
}

// Most urgent first: action rank, then fewest days of cover.
const compareUrgency = (a, b) => (a.priorityRank - b.priorityRank)
  || ((a.daysOfCover ?? Infinity) - (b.daysOfCover ?? Infinity));

function summarizeActionMix(decisions) {
  const mix = {};
  for (const code of Object.keys(ACTIONS)) mix[code] = { count: 0, units: 0, value: 0 };
  for (const d of decisions) {
    mix[d.actionCode].count += 1;
    mix[d.actionCode].units += d.orderQuantity;
    mix[d.actionCode].value += d.orderValue;
  }
  return mix;
}

module.exports = { ACTIONS, decideInventoryAction, compareUrgency, summarizeActionMix };
