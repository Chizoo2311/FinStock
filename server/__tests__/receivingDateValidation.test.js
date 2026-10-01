jest.mock('../models/Receiving', () => ({ findOne: jest.fn() }));
const mongoose = require('mongoose');
const { createReceiving } = require('../controllers/procurementController');
describe('receiving date guard before inventory or cash writes', () => {
  let start;
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-01T04:00:00Z'));
    start = jest.spyOn(mongoose, 'startSession').mockRejectedValue(new Error('Reached transaction boundary'));
  });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  const run = async receivedDate => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() }, next = jest.fn();
    await createReceiving({ user: { effectiveUserId: '64a000000000000000000001', fullName: 'Test User' }, body: { poNumber: 'PO-TEST', receivedDate, receivedBy: 'Test User', receivedItems: [] } }, res, next);
    return { res, next };
  };
  test.each(['2026-10-08T04:00:00Z', '2026-10-01T04:01:00Z'])('rejects future receipt %s with no transaction', async value => {
    const { res } = await run(value); expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('future'); expect(start).not.toHaveBeenCalled();
  });
  test('valid current-day timestamp reaches existing transaction workflow', async () => {
    await run('2026-10-01T11:59:00+08:00'); expect(start).toHaveBeenCalledTimes(1);
  });
  test('same Philippine day spanning previous UTC date is accepted', async () => {
    await run('2026-10-01T00:05:00+08:00'); expect(start).toHaveBeenCalledTimes(1);
  });
  test('past day remains disallowed', async () => {
    const { res } = await run('2026-09-30T23:59:00+08:00'); expect(res.status).toHaveBeenCalledWith(400); expect(start).not.toHaveBeenCalled();
  });
});
