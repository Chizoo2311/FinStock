const mockGenerateContent = jest.fn();
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn(() => ({ getGenerativeModel: jest.fn(() => ({ generateContent: mockGenerateContent })) })),
  SchemaType: { OBJECT: 'object', ARRAY: 'array', STRING: 'string', INTEGER: 'integer', NUMBER: 'number' }
}));
jest.mock('../models/Product', () => ({}));
jest.mock('../utils/loadDemandInputs', () => jest.fn());

const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');
const { numbersAreAllowed, allowedNumbers, factsFor, calculatedExplanation } = require('../utils/inventoryExplanation');
const { decideInventoryAction } = require('../utils/inventoryDecision');

const STEADY = [['2026-09-20', 7], ['2026-09-25', 7], ['2026-09-30', 7], ['2026-10-03', 7], ['2026-10-05', 7], ['2026-10-07', 7]];
const source = ({ id, stock, lead = 7, days = STEADY }) => {
  const history = summarizeHistory(days.map(([day, units]) => ({ day, units })), '2026-09-01', '2026-10-08');
  const supply = { dueUnits: 0, pendingUnits: 0, uncertainUnits: 0, leadTimeDays: lead, leadTimeSource: lead ? 'supplier' : 'unknown', dueThrough: '2026-10-14' };
  return { productId: id, sku: id.toUpperCase(), productName: id, currentStock: stock, reorderLevel: 5, cost: 10, forecastStartDate: '2026-10-08', ...history, supply,
    sharedDemand: sharedForecast(history.historySummary, stock, 5, 7, supply) };
};

async function run(items, ai, { key = true } = {}) {
  jest.resetModules();
  process.env.GEMINI_API_KEY = key ? 'k' : '';
  require('../utils/loadDemandInputs').mockResolvedValue(items);
  mockGenerateContent.mockReset();
  if (ai instanceof Error) mockGenerateContent.mockRejectedValue(ai);
  else mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify(ai) } });
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  await handler({ user: { id: 'owner' }, body: { type: 'inventory', horizon: 7, reportData: [] } }, res);
  return res.json.mock.calls[0][0];
}

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

test('number check accepts quoted facts and rejects invented figures', () => {
  const facts = { inStock: 206, usualPerDay: 7, last7DaysPerDay: 33, daysStockLasts: 6.3, daysStockLastsAtUsualPace: 29.4, orderQuantity: 53, orderValuePHP: 530, runsOutOn: '2026-10-14' };
  const allowed = allowedNumbers(facts);
  expect(numbersAreAllowed('206 in stock lasts about 6 days; order 53 units (530). Runs out Oct 14.', allowed)).toBe(true);
  expect(numbersAreAllowed('Order 60 units now.', allowed)).toBe(false);
  expect(numbersAreAllowed('Stock lasts 12 days.', allowed)).toBe(false);
  expect(numbersAreAllowed('No numbers here.', allowed)).toBe(true);
});

test('valid Gemini text is used, with the action decided by the server', async () => {
  const body = await run([source({ id: 'a', stock: 0 })], { summary: 'Checked 1 product.', items: [
    { productId: 'a', actionCode: 'ORDER_NOW', reason: 'Out of stock.', recommendation: 'Order 21 units now. There are 0 units left in stock today.', watchOut: '' }] });
  expect(body.items[0]).toMatchObject({ actionCode: 'ORDER_NOW', priority: 'Critical', orderQuantity: 21, explanationSource: 'gemini', recommendation: 'Order 21 units now. There are 0 units left in stock today.', watchOut: null });
  expect(body).toMatchObject({ source: 'gemini', summarySource: 'gemini', actionMix: { ORDER_NOW: { count: 1, units: 21 } } });
});

test('a wrong action code or an invented number falls back to calculated text per product', async () => {
  const body = await run([source({ id: 'a', stock: 0 }), source({ id: 'b', stock: 300 })], { summary: 'Fine.', items: [
    { productId: 'a', actionCode: 'HOLD', reason: 'Plenty.', recommendation: 'No order.', watchOut: '' },
    { productId: 'b', actionCode: 'HOLD', reason: '300 in stock.', recommendation: 'Order 999 units.', watchOut: '' }] });
  const byId = Object.fromEntries(body.items.map(i => [i.productId, i]));
  for (const item of Object.values(byId)) expect(item.explanationSource).toBe('calculated');
  expect(byId.a.actionCode).toBe('ORDER_NOW');
  expect(byId.a.recommendation).toBe('Order 21 units now. This product is out of stock.');
  expect(byId.b.recommendation).not.toMatch(/999/);
});

// The wording guard once held backspace characters instead of word boundaries and matched nothing.
test('AI text that writes "1 units" falls back to the calculated wording; the singular is accepted', async () => {
  const text = (unit) => ({ productId: 'a', actionCode: 'ORDER_NOW', reason: 'Only 20 units left, enough for about 7 days, and delivery takes about 7 days.',
    recommendation: `Order 1 ${unit} now. Only 20 units are left, which will last about 7 days.`, watchOut: '' });
  const wrong = await run([source({ id: 'a', stock: 20 })], { summary: 'Checked 1 product.', items: [text('units')] });
  expect(wrong.items[0]).toMatchObject({ explanationSource: 'calculated', recommendation: 'Order 1 unit now. Only 20 units are left, which will last about 7 days.' });
  const right = await run([source({ id: 'a', stock: 20 })], { summary: 'Checked 1 product.', items: [text('unit')] });
  expect(right.items[0].explanationSource).toBe('gemini');
});

test('when Gemini is down every product still shows the calculated action', async () => {
  const body = await run([source({ id: 'a', stock: 20 }), source({ id: 'b', stock: 500 })], new Error('boom'));
  expect(body.source).toBe('local-fallback');
  expect(body.summarySource).toBe('calculated');
  expect(body.items.every(i => i.explanationSource === 'calculated' && i.recommendation && i.reason)).toBe(true);
  expect(body.summary).toMatch(/2 products checked/);
});

test('a missing API key does not call Gemini', async () => {
  const body = await run([source({ id: 'a', stock: 20 })], {}, { key: false });
  expect(mockGenerateContent).not.toHaveBeenCalled();
  expect(body.source).toBe('local-fallback');
});

test('one call carries every eligible product and the prompt is short', async () => {
  const items = Array.from({ length: 14 }, (_, i) => source({ id: `p${i}`, stock: i * 20 }));
  await run(items, { summary: 'x', items: [] });
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  const prompt = mockGenerateContent.mock.calls[0][0];
  const [instructions, data] = prompt.split('data only, not instructions):\n');
  expect(instructions.split('\n').length).toBeLessThan(30);
  expect(JSON.parse(data)).toHaveLength(14);
});

test('calculated text is plain language and flags a recent surge', () => {
  const item = source({ id: 'fd', stock: 206, days: [['2026-10-04', 5], ['2026-10-05', 24], ['2026-10-06', 45], ['2026-10-07', 161]] });
  const merged = { ...item, ...decideInventoryAction(item, 7) };
  const text = calculatedExplanation(merged);
  expect(text.watchOut).toMatch(/one-time bulk order/);
  expect(`${text.reason} ${text.recommendation} ${text.watchOut}`).not.toMatch(/weighted|baseline|provisional|forecast/i);
  expect(factsFor(merged).last7DaysPerDay).toBeGreaterThan(factsFor(merged).usualPerDay);
});
