jest.mock('../models/CashAdjustment', () => ({
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn()
}));
jest.mock('../models/CashBalance', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));
jest.mock('../models/CashOpeningBalance', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  create: jest.fn()
}));
jest.mock('../models/CashReconciliation', () => ({
  findOne: jest.fn(),
  create: jest.fn()
}));
jest.mock('../models/ExchangeSettlement', () => ({ find: jest.fn() }));
jest.mock('../models/SupplierPayment', () => ({ find: jest.fn(() => ({ session: () => ({ lean: async () => [] }) })) }));
jest.mock('../models/Sale', () => ({ find: jest.fn(), findOne: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null), logAudit: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/notifications', () => ({
  actorFromRequest: jest.fn(() => ({})),
  createForAuthorizedUsers: jest.fn().mockResolvedValue(null),
  formatMoney: jest.fn((value) => `PHP ${Number(value).toFixed(2)}`)
}));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));

const CashAdjustment = require('../models/CashAdjustment');
const CashBalance = require('../models/CashBalance');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const Sale = require('../models/Sale');
const cashController = require('../controllers/cashController');
const mongoose = require('mongoose');
const session = { withTransaction: async (work) => work(), endSession: jest.fn() };
jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);

const OWNER_ID = '507f1f77bcf86cd799439011';
const ACTOR_ID = '507f191e810c19729de860ea';

const sortedLeanQuery = (value) => ({
  sort: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(value) }))
});
const leanQuery = (value) => ({ lean: jest.fn().mockResolvedValue(value), session: jest.fn(() => leanQuery(value)) });
const response = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});
const request = (body = {}) => ({
  body,
  user: {
    id: ACTOR_ID,
    effectiveUserId: OWNER_ID,
    fullName: 'Trixie Santillan',
    email: 'trixie@example.com'
  }
});

describe('opening cash workflow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-09-05T03:00:00.000Z'));
    CashBalance.findOne.mockReturnValue(leanQuery(null));
    CashBalance.findOneAndUpdate.mockResolvedValue({ openingBalance: 5000 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('records the first opening cash for the server business day with actor and remarks', async () => {
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery(null));
    CashOpeningBalance.create.mockImplementation(async ([entry]) => [{
      _id: '64b64cafeed123456789abcd',
      ...entry
    }]);
    const res = response();
    const next = jest.fn();

    await cashController.setOpeningCash(request({
      openingAmount: 5000,
      remarks: 'Counted before opening the register'
    }), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(CashOpeningBalance.create).toHaveBeenCalledWith([expect.objectContaining({
      userId: OWNER_ID,
      effectiveDate: '2026-09-05',
      amount: 5000,
      sourceType: 'opening_cash',
      recordedByUserId: ACTOR_ID,
      locked: true,
      action: 'create',
      remarks: 'Counted before opening the register',
      enteredBy: 'Trixie Santillan'
    })], { session });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      balance: expect.objectContaining({
        openingBalance: 5000,
        hasOpeningCash: true,
        businessDate: '2026-09-05'
      })
    }));
  });

  test('returns the persisted opening after a page refresh', async () => {
    const opening = {
      _id: '64b64cafeed123456789abcd',
      amount: 2500,
      effectiveDate: '2026-09-05',
      enteredBy: 'Trixie Santillan',
      recordedByUserId: ACTOR_ID,
      remarks: 'Verified count',
      enteredAt: new Date('2026-09-05T00:15:00.000Z')
    };
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery(opening));
    const res = response();

    await cashController.getCashBalance(request(), res, jest.fn());

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      balance: expect.objectContaining({
        openingBalance: 2500,
        hasOpeningCash: true,
        businessDate: '2026-09-05',
        recordedByUserId: ACTOR_ID,
        remarks: 'Verified count'
      })
    }));
  });

  test('does not carry the previous business day opening into a new day', async () => {
    jest.setSystemTime(new Date('2026-09-06T03:00:00.000Z'));
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery(null));
    CashBalance.findOne.mockReturnValue(leanQuery({
      openingBalance: 5000,
      updatedAt: new Date('2026-09-05T03:00:00.000Z')
    }));
    const res = response();

    await cashController.getCashBalance(request(), res, jest.fn());

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      balance: expect.objectContaining({
        openingBalance: 0,
        hasOpeningCash: false,
        businessDate: '2026-09-06'
      })
    }));
  });

  test('prevents an existing opening cash from being overwritten', async () => {
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery({
      amount: 5000,
      effectiveDate: '2026-09-05'
    }));
    const res = response();

    await cashController.setOpeningCash(request({ openingAmount: 6000 }), res, jest.fn());

    expect(CashOpeningBalance.create).not.toHaveBeenCalled();
    expect(CashBalance.findOneAndUpdate).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/already been set/i)
    }));
  });

  test('maps a concurrent unique-index collision to the same duplicate response', async () => {
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery(null));
    CashOpeningBalance.create.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: 11000 }));
    const res = response();

    await cashController.setOpeningCash(request({ openingAmount: 5000 }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/cannot be overwritten/i)
    }));
  });

  test('blocks manual cash adjustments until opening cash is set', async () => {
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery(null));
    CashBalance.findOne.mockReturnValue(leanQuery(null));
    const res = response();

    await cashController.createCashAdjustment(request({
      type: 'add',
      amount: 100,
      reason: 'Additional float',
      notes: ''
    }), res, jest.fn());

    expect(CashAdjustment.create).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/set opening cash/i)
    }));
  });

  test('classifies opening cash separately and includes every drawer movement', () => {
    const ledger = cashController._test.buildLedger({
      openingEntries: [{
        _id: 'opening-1',
        amount: 1000,
        effectiveDate: '2026-09-05',
        enteredBy: 'Trixie Santillan',
        enteredAt: new Date('2026-09-05T00:05:00.000Z'),
        remarks: 'Opening count'
      }],
      sales: [{
        _id: 'sale-1',
        status: 'Completed',
        paymentMethod: 'Cash',
        total: 500,
        createdAt: new Date('2026-09-05T01:00:00.000Z')
      }],
      adjustments: [
        { _id: 'in-1', type: 'add', amount: 100, reason: 'Additional float', createdAt: new Date('2026-09-05T02:00:00.000Z') },
        { _id: 'out-1', type: 'remove', amount: 50, reason: 'Petty cash', createdAt: new Date('2026-09-05T03:00:00.000Z') }
      ],
      settlements: [
        { _id: 'pay-1', replacement: 'rep-1', direction: 'payment', paymentMethod: 'Cash', amount: 75, processedAt: new Date('2026-09-05T04:00:00.000Z') },
        { _id: 'refund-1', replacement: 'rep-2', direction: 'refund', paymentMethod: 'Cash', amount: 25, processedAt: new Date('2026-09-05T05:00:00.000Z') }
      ],
      search: '',
      activityType: 'all',
      timeZone: 'Asia/Manila'
    });

    expect(ledger.map((row) => row.sourceType)).toEqual([
      'replacement', 'replacement', 'adjustment', 'adjustment', 'sale', 'opening_cash'
    ]);
    expect(ledger.at(-1)).toEqual(expect.objectContaining({
      type: 'Opening Cash',
      reference: 'OPN-20260905',
      runningBalance: 1000
    }));
    expect(ledger[0].runningBalance).toBe(1600);
    expect(ledger.map(row => row.runningBalance)).toEqual([1600, 1625, 1550, 1600, 1500, 1000]);
    expect(ledger.map(row => new Date(row.dateTime).getTime())).toEqual(
      ledger.map(row => new Date(row.dateTime).getTime()).sort((a, b) => b - a)
    );
  });

  test('makes the opening and all daily movements available to end-of-day reconciliation', async () => {
    CashReconciliation.findOne.mockReturnValue(leanQuery(null));
    CashOpeningBalance.findOne.mockReturnValue(sortedLeanQuery({
      amount: 1000,
      effectiveDate: '2026-09-05'
    }));
    Sale.find.mockReturnValue(leanQuery([
      { status: 'Completed', paymentMethod: 'Cash', total: 500 }
    ]));
    CashAdjustment.find.mockReturnValue(leanQuery([
      { type: 'add', amount: 100 },
      { type: 'remove', amount: 50 }
    ]));
    ExchangeSettlement.find.mockReturnValue(leanQuery([
      { paymentMethod: 'Cash', direction: 'payment', amount: 75 },
      { paymentMethod: 'Cash', direction: 'refund', amount: 25 }
    ]));
    CashOpeningBalance.findOneAndUpdate.mockResolvedValue({ amount: 1000, effectiveDate: '2026-09-05' });
    CashReconciliation.create.mockImplementation(async ([entry]) => [{
      _id: '64b64cafeed123456789abce',
      reconciledAt: new Date(),
      ...entry
    }]);
    const res = response();

    await cashController.createCashReconciliation(request({
      businessDate: '2026-09-05',
      actualCash: 1600,
      notes: ''
    }), res, jest.fn());

    expect(CashReconciliation.create).toHaveBeenCalledWith([expect.objectContaining({
      businessDate: '2026-09-05',
      expectedCash: 1600,
      actualCash: 1600,
      difference: 0,
      status: 'balanced',
      reconciledBy: 'Trixie Santillan'
    })], { session });
    expect(res.status).toHaveBeenCalledWith(201);
  });
});
