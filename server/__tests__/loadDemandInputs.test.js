jest.mock('../models/Product', () => ({ find: jest.fn() }));
jest.mock('../models/Sale', () => ({ aggregate: jest.fn() }));
jest.mock('../models/PurchaseOrder', () => ({ find: jest.fn() }));
jest.mock('../models/Receiving', () => ({ find: jest.fn() }));
jest.mock('../models/Supplier', () => ({ find: jest.fn() }));
jest.mock('../models/Replacement', () => ({ aggregate: jest.fn() }));
jest.mock('../models/StockMovement', () => ({ find: jest.fn() }));
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Sale = require('../models/Sale');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const Replacement = require('../models/Replacement');
const StockMovement = require('../models/StockMovement');
const loadDemandInputs = require('../utils/loadDemandInputs');
const owner = '507f1f77bcf86cd799439011';
const query = rows => ({ select: () => ({ lean: async () => rows }), lean: async () => rows });

beforeEach(() => {
  Supplier.find.mockReturnValue(query([]));
  Replacement.aggregate.mockResolvedValue([]);
  StockMovement.find.mockReturnValue(query([]));
});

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

test('supplier lead time beats receiving history, which beats unknown', async () => {
  const supplierId = '507f1f77bcf86cd799439022';
  Product.find.mockReturnValue(query([
    { _id: 'p1', sku: 'A', name: 'A', stock: 5, suppliers: [{ supplierId, name: 'Acme' }], supplierName: 'Acme' },
    { _id: 'p2', sku: 'B', name: 'B', stock: 5, supplierName: 'Hist Co' },
    { _id: 'p3', sku: 'C', name: 'C', stock: 5, supplierName: 'Nobody' }
  ]));
  Sale.aggregate.mockReturnValue({ allowDiskUse: async () => [] });
  const received = day => ({ _id: day, status: 'Received', supplier: 'Hist Co', itemDetails: [{ sku: 'B' }], createdAt: '2026-09-01', actualReceivedDate: `2026-09-0${day}` });
  PurchaseOrder.find.mockReturnValue(query(['3', '5', '7'].map(received)));
  Receiving.find.mockReturnValue(query([]));
  Supplier.find.mockReturnValue(query([{ _id: supplierId, company: 'Acme', leadTimeDays: 9 }]));
  const rows = await loadDemandInputs(owner, 7, new Date('2026-10-08T04:00:00Z'));
  expect(rows.map(r => [r.supply.leadTimeDays, r.supply.leadTimeSource])).toEqual([[9, 'supplier'], [4, 'history'], [null, 'unknown']]);
});

test('replacements and damaged stock over the last 90 days are counted per product', async () => {
  Product.find.mockReturnValue(query([{ _id: 'pA', sku: 'A', name: 'Tiles', createdAt: '2026-06-01', stock: 50, reorderLevel: 5 }, { _id: 'pB', sku: 'B', name: 'Door', createdAt: '2026-06-01', stock: 5, reorderLevel: 1 }]));
  Sale.aggregate.mockReturnValue({ allowDiskUse: async () => [
    ...Array.from({ length: 20 }, (_, i) => ({ _id: { sku: 'A', day: `2026-09-${String(i + 1).padStart(2, '0')}` }, units: 2 })),
    { _id: { sku: 'A', day: '2026-05-01' }, units: 500 }
  ] });
  PurchaseOrder.find.mockReturnValue(query([]));
  Receiving.find.mockReturnValue(query([]));
  Replacement.aggregate.mockResolvedValue([
    { product: 'pA', sku: 'A', units: 2, reason: 'Damaged' }, { product: 'pA', sku: 'A', units: 1, reason: 'Damaged' }, { product: 'pA', sku: 'A', units: 1, reason: 'Wrong size' },
    { product: 'pB', sku: 'B', units: 1, reason: 'Defective' }
  ]);
  StockMovement.find.mockReturnValue(query([{ product: 'pA', quantity: 3 }]));
  const [tiles, door] = await loadDemandInputs(owner, 7, new Date('2026-10-08T04:00:00Z'));
  // 40 units sold in the window (the old 500-unit day is outside it); 4 replaced = 10%.
  expect(tiles.quality).toMatchObject({ unitsSold: 40, replacementCases: 3, replacedUnits: 4, replacementRate: 10, replacementFlag: 'high',
    topReasons: [{ reason: 'Damaged', units: 3 }, { reason: 'Wrong size', units: 1 }], damageRecords: 1, damagedUnits: 3, damageFlag: 'too-few', flag: 'high' });
  expect(door.quality).toMatchObject({ replacementCases: 1, replacementFlag: 'too-few', flag: 'none' });
  // Only requests that were not rejected or cancelled, and only damage write-offs, for this owner.
  const match = Replacement.aggregate.mock.calls[0][0][0].$match;
  expect(String(match.userId)).toBe(owner);
  expect(match.status.$in).toEqual(['Pending', 'Approved', 'Completed']);
  expect(StockMovement.find.mock.calls[0][0]).toMatchObject({ type: 'Stock Out' });
  expect(StockMovement.find.mock.calls[0][0].reason.test('Damage - dropped')).toBe(true);
});
