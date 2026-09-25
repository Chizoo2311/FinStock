jest.mock('../models/PurchaseOrder', () => ({ distinct: jest.fn() }));
jest.mock('crypto', () => ({ randomInt: jest.fn(() => 0) }));
const PurchaseOrder = require('../models/PurchaseOrder');
const { randomInt } = require('crypto');
const { generatePoNumber } = require('../utils/purchaseOrderNumber');

describe('short purchase order numbers', () => {
  const prefix = `PO-${new Date().getFullYear()}-`;
  beforeEach(() => {
    jest.clearAllMocks();
    randomInt.mockReturnValue(0);
    PurchaseOrder.distinct.mockResolvedValue([]);
  });

  test('uses the current year and four digits', async () => {
    randomInt.mockReturnValue(8367);
    expect(await generatePoNumber()).toBe(`${prefix}9367`);
  });

  test('skips occupied numbers including archived and other-owner orders', async () => {
    PurchaseOrder.distinct.mockResolvedValue([`${prefix}1000`, `${prefix}1001`]);
    expect(await generatePoNumber()).toBe(`${prefix}1002`);
    expect(PurchaseOrder.distinct).toHaveBeenCalledWith('poNumber', {
      poNumber: { $regex: `^${prefix}[0-9]{4}$` }
    });
  });

  test('wraps at 9999 without increasing the number length', async () => {
    randomInt.mockReturnValue(8999);
    PurchaseOrder.distinct.mockResolvedValue([`${prefix}9999`]);
    expect(await generatePoNumber()).toBe(`${prefix}1000`);
  });

  test('reports exhaustion without returning a duplicate', async () => {
    PurchaseOrder.distinct.mockResolvedValue(Array.from({ length: 9000 }, (_, i) => `${prefix}${1000 + i}`));
    await expect(generatePoNumber()).rejects.toMatchObject({ statusCode: 409 });
  });
});
