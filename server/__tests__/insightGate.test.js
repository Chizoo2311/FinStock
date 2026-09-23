jest.mock('../models/InsightGate', () => ({ findOneAndUpdate: jest.fn(), updateOne: jest.fn() }));
const Gate = require('../models/InsightGate');
const middleware = require('../middleware/insightGate');
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn(), set: jest.fn() });
beforeEach(() => jest.resetAllMocks());

test('anonymous requests cannot generate', async () => {
  const res = response();
  await middleware({}, res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(401);
  expect(Gate.findOneAndUpdate).not.toHaveBeenCalled();
});
test('acquires an atomic per-user lease and releases to 30-second cooldown', async () => {
  Gate.findOneAndUpdate.mockResolvedValue({});
  const req = { user: { id: 'user-a' } };
  const next = jest.fn();
  await middleware(req, response(), next);
  expect(next).toHaveBeenCalledTimes(1);
  const [filter, update, options] = Gate.findOneAndUpdate.mock.calls[0];
  expect(filter._id).toBe('user-a');
  expect(update.$set.expiresAt - filter.expiresAt.$lte).toBe(180000);
  expect(options.upsert).toBe(true);
  const before = Date.now();
  await req.releaseInsightGate();
  expect(Gate.updateOne.mock.calls[0][0]).toEqual({ _id: 'user-a', token: update.$set.token });
  expect(Gate.updateOne.mock.calls[0][1].$set.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30000);
});
test('duplicate lease rejects overlapping or cooldown requests with Retry-After', async () => {
  Gate.findOneAndUpdate.mockRejectedValue({ code: 11000 });
  const res = response();
  const next = jest.fn();
  await middleware({ user: { id: 'user-a' } }, res, next);
  expect(res.status).toHaveBeenCalledWith(429);
  expect(res.set).toHaveBeenCalledWith('Retry-After', '30');
  expect(next).not.toHaveBeenCalled();
});
test('storage failure fails closed instead of sending an unprotected AI request', async () => {
  Gate.findOneAndUpdate.mockRejectedValue(new Error('offline'));
  const res = response();
  const next = jest.fn();
  await middleware({ user: { id: 'user-a' } }, res, next);
  expect(res.status).toHaveBeenCalledWith(503);
  expect(next).not.toHaveBeenCalled();
});
