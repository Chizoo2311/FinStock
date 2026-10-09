const { decideInventoryAction, compareUrgency, summarizeActionMix } = require('../utils/inventoryDecision');

const item = ({ stock = 50, reorder = 10, daily = 5, lead = 7, due = 0, eligible = true, spike = false, last7 = null, cost = 10, uncertain = 0 } = {}) => ({
  currentStock: stock, reorderLevel: reorder, cost, forecastStartDate: '2026-10-08',
  historySummary: { eligible, weightedDailyDemand: daily, spikeDominated: spike, last7Units: last7 ?? daily * 7 },
  supply: { leadTimeDays: lead, leadTimeSource: lead === null ? 'unknown' : 'supplier', dueUnits: due, uncertainUnits: uncertain }
});
const decide = (overrides, horizon = 30) => decideInventoryAction(item(overrides), horizon);

test('zero stock with demand is Critical ORDER_NOW and nets nothing off', () => {
  const d = decide({ stock: 0 });
  expect(d).toMatchObject({ actionCode: 'ORDER_NOW', priority: 'Critical', daysOfCover: 0, stockoutDate: null });
  expect(d.orderQuantity).toBe(185); // 5/day * (7 + 30)
  expect(d.orderValue).toBe(1850);
});

test('stock plus due PO short of lead time is ORDER_NOW; stock outlasting lead time is not', () => {
  expect(decide({ stock: 20, due: 5 })).toMatchObject({ actionCode: 'ORDER_NOW', reasonCodes: expect.arrayContaining(['STOCK_SHORT_OF_LEAD_TIME']) });
  expect(decide({ stock: 40, due: 0 }).actionCode).toBe('ORDER_SOON'); // 8 days cover: reaches 7-day lead, short of 14
});

test('on-hand short but PO covers lead time is WAIT_FOR_PO and only orders the shortfall', () => {
  const d = decide({ stock: 20, due: 30 });
  expect(d).toMatchObject({ actionCode: 'WAIT_FOR_PO', priority: 'Warning' });
  expect(d.reasonCodes).toContain('PO_DUE_COVERS');
  expect(d.orderQuantity).toBe(135); // 185 target - 20 stock - 30 due
});

test('ample cover is HOLD with no order; more than 90 days or near-zero sales is OVERSTOCK', () => {
  expect(decide({ stock: 200 })).toMatchObject({ actionCode: 'HOLD', orderQuantity: 0, priority: 'Stable' });
  expect(decide({ stock: 500 }).actionCode).toBe('OVERSTOCK');
  expect(decide({ stock: 30, daily: 0.01 })).toMatchObject({ actionCode: 'OVERSTOCK', reasonCodes: expect.arrayContaining(['SLOW_MOVING']) });
});

test('unknown lead time falls back to the reorder level and says so', () => {
  const below = decide({ lead: null, stock: 8, reorder: 10 });
  expect(below).toMatchObject({ actionCode: 'ORDER_SOON', leadTimeDays: null, leadTimeSource: 'unknown' });
  expect(below.reasonCodes).toEqual(expect.arrayContaining(['LEAD_TIME_UNKNOWN', 'BELOW_REORDER']));
  expect(decide({ lead: null, stock: 100 }).actionCode).toBe('HOLD');
});

test('insufficient history or a spike needs review and never orders', () => {
  expect(decide({ eligible: false })).toMatchObject({ actionCode: 'REVIEW_DATA', priority: 'Review', orderQuantity: 0, dailyDemand: null });
});

test('stockout date follows days of cover and a 30-day horizon no longer forces Critical', () => {
  const d = decide({ stock: 100, daily: 5, lead: 7 });
  expect(d.daysOfCover).toBe(20);
  expect(d.stockoutDate).toBe('2026-10-28');
  expect(d.priority).not.toBe('Critical'); // stock 100 < 150 horizon demand used to be High risk
});

test('urgency sorts by action rank then days of cover, and the mix totals units and value', () => {
  const rows = [decide({ stock: 200 }), decide({ stock: 0 }), decide({ stock: 20, due: 30 })];
  expect(rows.sort(compareUrgency).map(r => r.actionCode)).toEqual(['ORDER_NOW', 'WAIT_FOR_PO', 'HOLD']);
  const mix = summarizeActionMix(rows);
  expect(mix.ORDER_NOW).toEqual({ count: 1, units: 185, value: 1850 });
  expect(mix.HOLD.count).toBe(1);
});

test('FLOOR DRAIN: a recent surge is not hidden by the long-run average', () => {
  // usual 7/day over 206 units looks like 29 days; last 7 days sold 230 units (~33/day)
  const d = decide({ stock: 206, daily: 7, lead: 7, last7: 230, spike: true });
  expect(d.daysOfCoverUsual).toBeCloseTo(29.4, 1);
  expect(d.daysOfCover).toBeCloseTo(6.3, 1);
  expect(d).toMatchObject({ recentSurge: true, actionCode: 'ORDER_NOW', priority: 'Critical' }); // 6.3 days of cover < 7-day lead time
  expect(d.reasonCodes).toEqual(expect.arrayContaining(['RECENT_SURGE', 'SALES_SPIKE']));
  expect(d.orderQuantity).toBe(53); // sized on the usual 7/day, not on the spike: 7 * (7 + 30) - 206
});

test('a small rise is not a surge', () => {
  expect(decide({ stock: 200, daily: 5, last7: 49 }).recentSurge).toBe(false);
});

test('one dominant sales day is left out of the pace used for timing', () => {
  const base = item({ stock: 206, reorder: 25, daily: 7, lead: null, last7: 262, spike: true });
  // 161 of 262 units came from one day; the other six days averaged 16.8 a day.
  base.historySummary.last7Peak = 161;
  const d = decideInventoryAction(base, 7);
  expect(d.paceDemand).toBeCloseTo(16.8, 1);
  expect(d.daysOfCover).toBeCloseTo(12.2, 1);
  expect(d).toMatchObject({ recentSurge: true, actionCode: 'HOLD', orderQuantity: 0 });
  const single = item({ stock: 510, reorder: 30, daily: 3.3, lead: null, last7: 130, spike: true });
  single.historySummary.last7Peak = 130;
  expect(decideInventoryAction(single, 7)).toMatchObject({ recentSurge: false, actionCode: 'OVERSTOCK' });
});

test('an order action never comes with nothing to order', () => {
  // Surge timing says order, but the usual-pace target is already covered by stock.
  const d = decide({ stock: 206, reorder: 25, daily: 7, lead: null, last7: 262 }, 7);
  expect(d.recentSurge).toBe(true);
  expect(d).toMatchObject({ actionCode: 'HOLD', priority: 'Stable', orderQuantity: 0 });
  expect(d.reasonCodes).toContain('NO_ORDER_NEEDED');
});

test('thin history still orders when stock is at the reorder point or gone', () => {
  expect(decide({ eligible: false, stock: 5, reorder: 20, lead: null })).toMatchObject({ actionCode: 'ORDER_SOON', priority: 'Warning', orderQuantity: 15, dailyDemand: null });
  expect(decide({ eligible: false, stock: 0, reorder: 20, lead: null })).toMatchObject({ actionCode: 'ORDER_NOW', orderQuantity: 20 });
  expect(decide({ eligible: false, stock: 5, reorder: 20, due: 30 }).actionCode).toBe('WAIT_FOR_PO');
  expect(decide({ eligible: false, stock: 50, reorder: 20 }).actionCode).toBe('REVIEW_DATA');
});

test('stock-up days add to the order on top of the reorder point', () => {
  // Mariwasa: 1 in stock, reorder point 29, sells 0.8 a day, no delivery time.
  const order = horizon => decide({ stock: 1, reorder: 29, daily: 0.8, lead: null }, horizon).orderQuantity;
  expect(order(7)).toBe(34);   // 29 + 0.8 x 7 = 34.6 -> 35, minus 1 in stock
  expect(order(14)).toBe(40);  // 29 + 11.2 = 40.2 -> 41, minus 1
  expect(order(30)).toBe(52);  // 29 + 24 = 53, minus 1
  expect(order(30)).toBeGreaterThan(order(14));
  // Without a reorder point the delivery time plays that role.
  expect(decide({ stock: 0, reorder: 0, daily: 5, lead: 3 }, 7).orderQuantity).toBe(50);
});
