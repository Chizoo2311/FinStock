jest.mock('../models/CashOpeningBalance');
jest.mock('../models/CashAdjustment');
jest.mock('../models/ExchangeSettlement');
jest.mock('../models/SupplierPayment');
jest.mock('../models/Sale');

const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashAdjustment = require('../models/CashAdjustment');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const SupplierPayment = require('../models/SupplierPayment');
const Sale = require('../models/Sale');
const { drawerCashToday } = require('../utils/drawerCash');

const rows = (value) => ({ session: () => ({ lean: () => Promise.resolve(value) }) });
const one = (value) => ({ sort: () => rows(value) });

beforeEach(() => {
  jest.clearAllMocks();
  Sale.find.mockReturnValue(rows([{ status: 'Completed', paymentMethod: 'Cash', total: 500 }, { status: 'Completed', paymentMethod: 'GCash', total: 900 }]));
  CashAdjustment.find.mockReturnValue(rows([{ type: 'remove', amount: 100 }, { type: 'add', amount: 50 }]));
  ExchangeSettlement.find.mockReturnValue(rows([{ direction: 'refund', paymentMethod: 'Cash', amount: 30 }]));
  SupplierPayment.find.mockReturnValue(rows([{ _id: 'p1', amount: 200 }]));
});

test('adds cash in and subtracts every cash out from opening cash', async () => {
  CashOpeningBalance.findOne.mockReturnValue(one({ amount: 1000 }));
  const { expectedCash, opening } = await drawerCashToday({ userId: 'owner' });
  expect(opening.amount).toBe(1000);
  // 1000 opening + 500 cash sale + 50 cash in - 100 cash out - 30 refund - 200 supplier payment
  expect(expectedCash).toBe(1220);
});

test('reports no drawer cash when opening cash was not set today', async () => {
  CashOpeningBalance.findOne.mockReturnValue(one(null));
  expect(await drawerCashToday({ userId: 'owner' })).toEqual({ opening: null, expectedCash: 0 });
  expect(Sale.find).not.toHaveBeenCalled();
});
