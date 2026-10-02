jest.mock('../models/PurchaseOrder', () => ({ findOne: jest.fn() }));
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
  test('past day reaches transaction for comparison with PO creation', async () => {
    await run('2026-09-30T23:59:00+08:00'); expect(start).toHaveBeenCalledTimes(1);
  });
});


describe('receiving PO creation boundary inside transaction', () => {
  const PurchaseOrder = require('../models/PurchaseOrder');
  const Receiving = require('../models/Receiving');
  afterEach(() => jest.restoreAllMocks());
  test.each([
    ['2026-09-29T09:59:00Z', 'earlier than purchase order creation'],
    ['2026-09-28T10:00:00Z', 'earlier than purchase order creation'],
    ['2026-09-29T10:00:00Z', 'Receive at least one item'],
    ['2026-09-30T10:00:00Z', 'Receive at least one item'],
  ])('validates %s before any business writes', async (receivedDate, message) => {
    const session = { withTransaction: async callback => callback(), endSession: jest.fn() };
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
    PurchaseOrder.findOne.mockReturnValue({ session: async () => ({ createdAt: new Date('2026-09-29T10:00:00Z'), itemDetails: [], status: 'Pending' }) });
    Receiving.aggregate = jest.fn().mockReturnValue({ session: async () => [] });
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createReceiving({ user: { effectiveUserId: '64a000000000000000000001', fullName: 'Test User' }, body: { poNumber: 'PO-TEST', receivedDate, receivedItems: [] } }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain(message);
    if (message.includes('earlier')) expect(Receiving.aggregate).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalled();
  });
});
