jest.mock('mongoose', () => ({
  startSession: jest.fn()
}));

jest.mock('../models/StockMovement', () => {
  const StockMovement = jest.fn();
  StockMovement.findOne = jest.fn();
  return StockMovement;
});

jest.mock('../models/Product', () => ({ findOne: jest.fn() }));
jest.mock('../models/User', () => ({ findById: jest.fn(), find: jest.fn() }));
jest.mock('../utils/auditLog', () => ({
  logAudit: jest.fn(),
  safeAuditLog: jest.fn()
}));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
jest.mock('../utils/notifications', () => ({ notifyInventoryStateChange: jest.fn() }));

const mongoose = require('mongoose');
const Product = require('../models/Product');
const stockMovementController = require('../controllers/stockMovementController');

const request = (body) => ({
  body,
  user: {
    effectiveUserId: '507f1f77bcf86cd799439011',
    fullName: 'Test Owner',
    email: 'owner@example.com'
  }
});

const response = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});

describe('stock movement safety boundaries', () => {
  beforeEach(() => jest.clearAllMocks());

  test.each([0, -1, 1.5, 100000])('rejects unsafe quantity %s before reading or writing inventory', async (quantity) => {
    const res = response();
    await stockMovementController.createMovement(request({
      product: '507f191e810c19729de860ea',
      type: 'Stock In',
      quantity
    }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(Product.findOne).not.toHaveBeenCalled();
    expect(mongoose.startSession).not.toHaveBeenCalled();
  });

  test('requires an explicit increase or decrease direction for adjustments', async () => {
    const res = response();
    await stockMovementController.createMovement(request({
      product: '507f191e810c19729de860ea',
      type: 'Adjustment',
      quantity: 2
    }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(mongoose.startSession).not.toHaveBeenCalled();
  });

  test('reports no inventory change when safe database transactions are unavailable', async () => {
    const session = {
      withTransaction: jest.fn().mockRejectedValue(new Error('Transaction numbers are only allowed on a replica set member or mongos')),
      endSession: jest.fn()
    };
    mongoose.startSession.mockResolvedValue(session);
    const res = response();
    const next = jest.fn();

    await stockMovementController.createMovement(request({
      product: '507f191e810c19729de860ea',
      type: 'Stock In',
      quantity: 2
    }), res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/inventory was not changed/i)
    }));
    expect(next).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalled();
  });
});
