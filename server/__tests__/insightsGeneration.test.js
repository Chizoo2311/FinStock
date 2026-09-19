const mockGenerateContent = jest.fn();
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn(() => ({
    getGenerativeModel: () => ({ generateContent: mockGenerateContent })
  })),
  SchemaType: { OBJECT: 'object', ARRAY: 'array', STRING: 'string', INTEGER: 'integer', NUMBER: 'number' }
}));
jest.mock('../models/Product', () => ({}));

const originalEnv = { ...process.env };
const products = Array.from({ length: 120 }, (_, i) => ({
  productId: `product-${i}`, name: `Product ${i}`, currentStock: 10,
  reorderLevel: 5, recentDailySales: [1, 2, 3, 1, 2, 3, 1]
}));

function generate(type = 'inventory', reportData = products) {
  const router = require('../routes/insights');
  const handler = router.stack.find(layer => layer.route?.path === '/generate').route.stack[0].handle;
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  return { res, done: handler({ body: { type, horizon: 7, reportData } }, res) };
}

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  mockGenerateContent.mockReset();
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
  expect(res.json.mock.calls[0][0]).toMatchObject({ source: 'gemini', summary: 'AI summary' });
  expect(res.json.mock.calls[0][0].items).toHaveLength(120);
});

test('Vercel falls back on quota failure without retrying or losing products', async () => {
  mockGenerateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
  const { res, done } = generate();
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(1);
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
    setTimeout(() => resolve({ response: { text: () => '{"items":[]}' } }), 90000);
  }));
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(90000);
  await done;
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('local retryable errors allow two retries after the initial request', async () => {
  delete process.env.VERCEL;
  mockGenerateContent.mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 503 }))
    .mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 503 }))
    .mockResolvedValue({ response: { text: () => '{"items":[]}' } });
  const { res, done } = generate();
  await jest.advanceTimersByTimeAsync(1500);
  await done;
  expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  expect(res.json.mock.calls[0][0].source).toBe('gemini');
});

test('missing key returns a labeled fallback without requesting Gemini', async () => {
  delete process.env.GEMINI_API_KEY;
  const { res, done } = generate('inventory', []);
  await done;
  expect(mockGenerateContent).not.toHaveBeenCalled();
  expect(res.json.mock.calls[0][0]).toMatchObject({ source: 'local-fallback', items: [] });
});
