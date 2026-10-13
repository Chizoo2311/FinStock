const mockGenerateContent = jest.fn();
const mockGetModel = jest.fn(() => ({ generateContent: mockGenerateContent }));
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn(() => ({
    getGenerativeModel: mockGetModel
  })),
  SchemaType: { OBJECT: 'object', ARRAY: 'array', STRING: 'string', INTEGER: 'integer', NUMBER: 'number' }
}));
jest.mock('../models/Product', () => ({}));
jest.mock('../utils/loadDemandInputs', () => jest.fn());

const originalEnv = { ...process.env };
const products = Array.from({ length: 120 }, (_, i) => ({
  productId: `product-${i}`, name: `Product ${i}`, currentStock: 10,
  reorderLevel: 5, recentDailySales: [1, 2, 3, 1, 2, 3, 1]
}));

function generate(type = 'inventory', reportData = products) {
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  return { res, done: handler({ body: { type, horizon: 7, reportData } }, res) };
}

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  mockGenerateContent.mockReset();
  mockGetModel.mockClear();
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_FALLBACK_MODEL;
  process.env.VERCEL = '1';
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_REQUEST_TIMEOUT_MS;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  process.env = { ...originalEnv };
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test.each(['inventory', 'sales'])('Vercel makes an initial %s request and preserves all 120 products', async type => {
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ summary: 'AI summary', items: [] }) } });
  const { res, done } = generate(type);
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  expect(res.json.mock.calls[0][0]).toMatchObject({ source: 'gemini', summary: expect.stringContaining('AI summary') });
  expect(res.json.mock.calls[0][0].items).toHaveLength(120);
});

test('Vercel falls back on exhausted quota retries without losing products', async () => {
  mockGenerateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(1500);
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  expect(res.json.mock.calls[0][0].source).toBe('local-fallback');
  expect(res.json.mock.calls[0][0].items).toHaveLength(120);
});

test.each([undefined, '180000', '-1', 'Infinity'])('Vercel timeout is bounded with setting %s', async setting => {
  if (setting !== undefined) process.env.GEMINI_REQUEST_TIMEOUT_MS = setting;
  mockGenerateContent.mockImplementation(() => new Promise(() => {}));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(119999);
  expect(res.json).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await done;
  expect(res.json.mock.calls[0][0].source).toBe('local-fallback');
});

test('Vercel accepts a Gemini response after the previous 20-second cutoff', async () => {
  mockGenerateContent.mockImplementation(() => new Promise(resolve => {
    setTimeout(() => resolve({ response: { text: () => '{"items":[]}' } }), 30000);
  }));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(30000);
  await done;
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('Vercel recovers using the fallback model after the primary model is unavailable', async () => {
  mockGenerateContent.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 503 }))
    .mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 503 }))
    .mockResolvedValue({ response: { text: () => '{"items":[]}' } });
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(1500);
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  expect(mockGetModel.mock.calls.map(([config]) => config.model)).toEqual([
    // Each 503 moves on to the next model in the list instead of asking a busy model again.
    'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'
  ]);
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('retries share a single two-minute deadline', async () => {
  mockGenerateContent.mockImplementation(() => new Promise(() => {}));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(120000);
  await done;
  // A model that never answers gets a share of the two minutes, so the models after it still get a turn.
  expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  expect(mockGenerateContent.mock.calls[1][1].timeout).toBe(30000);
  expect(mockGenerateContent.mock.calls[2][1].timeout).toBe(28500);
  expect(res.json.mock.calls[0][0].source).toBe('local-fallback');
});

test('invalid credentials fail immediately without retrying', async () => {
  mockGenerateContent.mockRejectedValue(Object.assign(new Error('denied'), { status: 403 }));
  const { res, done } = generate();
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  expect(res.json.mock.calls[0][0].source).toBe('local-fallback');
});

test('an unavailable configured model switches to the configured fallback', async () => {
  process.env.GEMINI_MODEL = 'primary-model';
  process.env.GEMINI_FALLBACK_MODEL = 'backup-model';
  mockGenerateContent.mockRejectedValueOnce(Object.assign(new Error('missing'), { status: 404 }))
    .mockResolvedValue({ response: { text: () => '{"items":[]}' } });
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(500);
  await done;
  expect(mockGetModel.mock.calls.map(([config]) => config.model)).toEqual(['primary-model', 'backup-model']);
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('missing key returns a labeled fallback without requesting Gemini', async () => {
  delete process.env.GEMINI_API_KEY;
  const { res, done } = generate('inventory', []);
  await done;
  expect(mockGenerateContent).not.toHaveBeenCalled();
  expect(res.json.mock.calls[0][0]).toMatchObject({ source: 'local-fallback', items: [] });
});

test('large catalogs send only 12 priority products and keep 120 report rows', async () => {
  mockGenerateContent.mockImplementation(async prompt => {
    const additional = JSON.parse(prompt.split('Additional eligible products for actionRecommendations:')[1].split('Raw inventory data (with pre-calculated statistics):')[0].trim().split('\n')[0]);
    return { response: { text: () => JSON.stringify({ items: [], actionRecommendations: additional.map(item => ({
      productId: item.productId, recommendation: `Review stock for ${item.sku || item.productId}.`
    })) }) } };
  });
  const { res, done } = generate();
  await done;
  const prompt = mockGenerateContent.mock.calls[0][0];
  const payload = JSON.parse(prompt.split('Raw inventory data (with pre-calculated statistics):')[1]);
  expect(payload).toHaveLength(12);
  expect(payload.every(item => Number.isFinite(item.recommendedUnits))).toBe(true);
  expect(res.json.mock.calls[0][0].items).toHaveLength(120);
  expect(res.json.mock.calls[0][0].summary).toContain('12 priority products');
  const additionalAction = res.json.mock.calls[0][0].items.find(item => item.recommendationSource === 'gemini');
  expect(additionalAction?.recommendation).toMatch(/Review stock for/);
});

test('SDK request abort switches to fallback before the total budget expires', async () => {
  mockGenerateContent.mockRejectedValueOnce(new Error('Request aborted when fetching'))
    .mockResolvedValue({ response: { text: () => '{"items":[]}' } });
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(500);
  await done;
  expect(mockGetModel.mock.calls[1][0].model).toBe('gemini-3.5-flash-lite');
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('slow primary response succeeds beyond the old 40-second cutoff', async () => {
  mockGenerateContent.mockImplementation(() => new Promise(resolve => {
    setTimeout(() => resolve({ response: { text: () => '{"items":[]}' } }), 50000);
  }));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(50000);
  await done;
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  expect(mockGetModel.mock.calls[0][0].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
});

test('abort diagnostics identify timeout without an HTTP status', async () => {
  mockGenerateContent.mockRejectedValue(new Error('This operation was aborted'));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(2500);
  await done;
  expect(res.json.mock.calls[0][0].source).toBe('local-fallback');
  expect(console.warn).toHaveBeenCalledWith('Gemini insight attempt failed', expect.objectContaining({
    reason: 'timeout', status: null, timeoutMs: expect.any(Number)
  }));
});

test('custom models do not receive model-specific thinking settings', async () => {
  process.env.GEMINI_MODEL = 'custom-model';
  mockGenerateContent.mockResolvedValue({ response: { text: () => '{"items":[]}' } });
  await generate().done;
  expect(mockGetModel.mock.calls[0][0].generationConfig.thinkingConfig).toBeUndefined();
});


test.each(['sales', 'inventory'])('%s preserves generated sections and labels missing product analysis', async type => {
  const analysisSummary = ['Demand', 'Stock', 'Decision'].map(title => ({ title, text: 'Evidence-specific interpretation.' }));
  const nextSteps = ['Check recorded sales.', 'Verify pending receipts.', 'Review quantities before ordering.'];
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [
    { productId: 'product-0', analysisSummary, nextSteps, demandAnalysis: 'Recent demand varies across days.', stockoutAnalysis: 'Verify stock coverage before ordering.', recommendedUnits: 999999 }
  ] }) } });
  const { res, done } = generate(type);
  await done;
  const items = res.json.mock.calls[0][0].items;
  expect(items[0]).toMatchObject({ analysisSource: 'gemini', analysisSummary, nextSteps });
  expect(items[0].recommendedUnits).not.toBe(999999);
  expect(items[0].demandAnalysis).toBe('Recent demand varies across days.');
  expect(items[0].stockoutAnalysis).toBe('Verify stock coverage before ordering.');
  expect(items[1]).toMatchObject({ analysisSource: 'local-fallback', analysisSummary: [], nextSteps: [] });
});

test('incomplete Gemini sections use explicitly labelled calculated guidance', async () => {
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [
    { productId: 'product-0', analysisSummary: [{ title: 'Incomplete', text: 'Missing cards' }], nextSteps: ['Only one'] }
  ] }) } });
  const { res, done } = generate();
  await done;
  expect(res.json.mock.calls[0][0].items[0]).toMatchObject({ analysisSource: 'local-fallback', analysisSummary: [], nextSteps: [] });
});


test.each(['sales', 'inventory'])('%s excludes unsupported products from Gemini input', async type => {
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [] }) } });
  const { done } = generate(type, [
    { productId: 'unsupported-spike', currentStock: 10, recentDailySales: [0, 0, 0, 0, 0, 0, 400] },
    { productId: 'eligible-product', currentStock: 10, recentDailySales: [2, 3, 2, 3, 2, 3, 2] }
  ]);
  await done;
  const prompt = mockGenerateContent.mock.calls[0][0];
  expect(prompt).toContain('eligible-product');
  expect(prompt).not.toContain('unsupported-spike');
});

test.each(['sales', 'inventory'])('%s skips Gemini when all products are excluded', async type => {
  const { res, done } = generate(type, [{ productId: 'no-sales', recentDailySales: Array(14).fill(0) }]);
  await done;
  expect(mockGenerateContent).not.toHaveBeenCalled();
  expect(res.json.mock.calls[0][0].items[0].requiresVerification).toBe(true);
});

test.each(['sales', 'inventory'])('%s withholds spike forecast and suggested purchase quantities', async type => {
 mockGenerateContent.mockResolvedValue({response:{text:()=>JSON.stringify({items:[]})}});
 const {res,done}=generate(type,[{productId:'spike',currentStock:294,recentDailySales:[0,0,0,0,0,0,400]}]);
 await done;
 const item=res.json.mock.calls[0][0].items[0];
 expect(item).toMatchObject({spikeDominated:true,forecastEvidence:'needs-review',expectedTotal:null,forecastDemand:null,rangeLow:null,rangeHigh:null,recommendedUnits:null,suggestedReorderQty:null,expectedRevenue:null,trend:[]});
 expect(item.recentDailySales.at(-1)).toBe(400);
 expect(item.recommendation).not.toMatch(/1672|1,672|1512|1,512/);
});


test('authenticated sales and inventory use identical authoritative demand and ignore client records', async () => {
  const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');
  const history = summarizeHistory(['2026-10-01', '2026-10-03', '2026-10-07'].map(day => ({ day, units: 10 })), '2026-09-01', '2026-10-08');
  const supply = { dueUnits: 5, pendingUnits: 5, leadTimeDays: null, dueThrough: '2026-10-14' };
  const input = { productId: 'real', sku: 'REAL', productName: 'Real', currentStock: 2, reorderLevel: 25, ...history, supply,
    sharedDemand: sharedForecast(history.historySummary, 2, 25, 7, supply) };
  const load = require('../utils/loadDemandInputs');
  load.mockResolvedValue([input]);
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [] }) } });
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const results = [];
  for (const type of ['sales', 'inventory']) {
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    await handler({ user: { id: 'owner' }, body: { type, horizon: 7, reportData: [{ sku: 'FAKE', recentDailySales: [999] }] } }, res);
    results.push(res.json.mock.calls[0][0].items[0]);
  }
  expect(load).toHaveBeenCalledWith('owner', 7);
  expect(results[0].sku).toBe('REAL');
  expect(results[0].expectedTotal).toBe(results[1].forecastDemand);
  expect(results[0].trend).toEqual(results[1].trend);
  expect(results[0].stockoutProbability).toBe(results[1].probability);
  // Neither is left empty or presented as AI advice: both fall back to words worked out from the figures.
  expect(results[0].recommendationSource).toBe('calculated');
  expect(results[0].recommendation).not.toMatch(/unavailable/i);
  expect(results[1]).toMatchObject({ recommendationSource: 'calculated', explanationSource: 'calculated', actionCode: expect.any(String) });
  expect(results[1].recommendation).not.toMatch(/unavailable/i);
});


test('sales range reflects historical variation despite a flat daily forecast', async () => {
  const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');
  const history = summarizeHistory(['2026-10-01', '2026-10-03', '2026-10-07'].map((day, index) => ({ day, units: [2, 5, 9][index] })), '2026-09-01', '2026-10-08');
  const source = { productId: 'varying', sku: 'VARY', productName: 'Varying', currentStock: 20, reorderLevel: 5, supply: { dueUnits: 0, dueThrough: '2026-10-14', leadTimeDays: null }, ...history,
    sharedDemand: sharedForecast(history.historySummary, 20, 5, 7) };
  require('../utils/loadDemandInputs').mockResolvedValue([source]);
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [] }) } });
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  await handler({ user: { id: 'owner' }, body: { type: 'sales', horizon: 7, reportData: [] } }, res);
  const item = res.json.mock.calls[0][0].items[0];
  expect(new Set(item.trend).size).toBe(1);
  expect(item.rangeHigh).toBeGreaterThan(item.rangeLow);
});

test('authenticated sales returns the SKU-shaped daily line without changing its forecast total', async () => {
  const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');
  const rows = [2, 2, 3, 3, 4, 4, 5].map((units, index) => ({ day: `2026-10-0${index + 1}`, units }));
  const history = summarizeHistory(rows, '2026-09-01', '2026-10-08');
  const source = { productId: 'rising', sku: 'RISING', productName: 'Rising', currentStock: 20, reorderLevel: 5,
    ...history, sharedDemand: sharedForecast(history.historySummary, 20, 5, 7) };
  require('../utils/loadDemandInputs').mockResolvedValue([source]);
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [] }) } });
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  await handler({ user: { id: 'owner' }, body: { type: 'sales', horizon: 7, reportData: [] } }, res);
  const item = res.json.mock.calls[0][0].items[0];
  expect(item.trend[0]).toBeLessThan(item.trend.at(-1));
  expect(item.trend.reduce((sum, units) => sum + units, 0)).toBeCloseTo(item.expectedTotal, 6);
  expect(item.trajectory).toBe('upward');
});


test.each([
  ['sales', 'Review the unusual sales peak and confirm repeat demand before using this estimate as a sales target.']
])('%s uses a valid Gemini spike recommendation', async (type, recommendation) => {
  const { summarizeHistory, sharedForecast } = require('../utils/demandHistory');
  const history = summarizeHistory(['2026-10-01', '2026-10-03', '2026-10-07'].map((day, index) => ({ day, units: index ? 10 : 160 })), '2026-09-01', '2026-10-08');
  const supply = { dueUnits: 0, dueThrough: '2026-10-14', leadTimeDays: null };
  const source = { productId: 'spiky', sku: 'SPIKE', productName: 'Spiky', currentStock: 20, reorderLevel: 10,
    supply, ...history, sharedDemand: sharedForecast(history.historySummary, 20, 10, 7, supply) };
  require('../utils/loadDemandInputs').mockResolvedValue([source]);
  const analysisSummary = ['Demand', 'Stock', 'Action'].map(title => ({ title, text: 'Evidence-specific interpretation.' }));
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ items: [{ productId: 'spiky',
    analysisSummary, nextSteps: ['Review sales.', 'Check stock.', 'Confirm action.'], recommendation }] }) } });
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack.at(-1).handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  await handler({ user: { id: 'owner' }, body: { type, horizon: 7, reportData: [] } }, res);
  expect(res.json.mock.calls[0][0].items[0]).toMatchObject({ recommendation, recommendationSource: 'gemini' });
});
