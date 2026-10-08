jest.mock('../models/Product', () => ({ find: jest.fn() }));
jest.mock('../models/Sale', () => ({ aggregate: jest.fn() }));
jest.mock('../models/PurchaseOrder', () => ({ find: jest.fn() }));
jest.mock('../models/Receiving', () => ({ find: jest.fn() }));
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const loadDemandInputs = require('../utils/loadDemandInputs');
const owner = '507f1f77bcf86cd799439011';
const query = rows => ({ select: () => ({ lean: async () => rows }), lean: async () => rows });

test('server loads all products, isolates same-name SKUs and deducts only outstanding due receipts', async () => {
  Product.find.mockReturnValue(query(['A', 'B', 'C'].map(sku => ({ _id: sku, sku, name: 'Same tiles', createdAt: '2026-09-01', stock: 0, reorderLevel: 25 }))));
  Sale.aggregate.mockReturnValue({ allowDiskUse: async () => [
    ...['2026-10-01', '2026-10-03', '2026-10-07'].map(day => ({ _id: { sku: 'A', day }, units: 5 })),
    { _id: { sku: 'B', day: '2026-10-07' }, units: 400 }
  ] });
  PurchaseOrder.find.mockReturnValue(query([
    { _id: 'po', status: 'Partial', itemDetails: [{ sku: 'A', quantity: 20 }], expectedDelivery: '2026-10-10' },
    { _id: 'late', status: 'Pending', itemDetails: [{ sku: 'A', quantity: 9 }], expectedDelivery: '2026-10-01' }
  ]));
  Receiving.find.mockReturnValue(query([{ purchaseOrderId: 'po', receivedItems: [{ sku: 'A', receivedQty: 8 }] }]));
  const rows = await loadDemandInputs(owner, 7, new Date('2026-10-08T04:00:00Z'));
  expect(rows).toHaveLength(3);
  expect(rows[0].historySummary.totalUnits).toBe(15);
  expect(rows[1].historySummary.totalUnits).toBe(400);
  expect(rows[2].historySummary.eligible).toBe(false);
  expect(rows[0].supply).toMatchObject({ pendingUnits: 21, dueUnits: 12, uncertainUnits: 9, leadTimeDays: null });
  expect(rows[0].sharedDemand.recommendedUnits).toBe(13);
  expect(String(Product.find.mock.calls[0][0].userId)).toBe(owner);
  expect(String(Sale.aggregate.mock.calls[0][0][0].$match.userId)).toBe(owner);
  expect(String(PurchaseOrder.find.mock.calls[0][0].userId)).toBe(owner);
  expect(String(Receiving.find.mock.calls[0][0].userId)).toBe(owner);
  expect(Sale.aggregate.mock.calls[0][0][0].$match.status).toBe('Completed');
});

test('failed source read rejects instead of silently using client history or zero receipts', async () => {
  Product.find.mockImplementation(() => { throw new Error('database offline'); });
  await expect(loadDemandInputs(owner, 7)).rejects.toThrow('database offline');
});
