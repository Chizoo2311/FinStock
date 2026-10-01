jest.mock('../models/User', () => ({ find: jest.fn() }));
jest.mock('../utils/redisClient', () => ({ getRedisClient: () => null }));
jest.mock('../models/Product', () => ({ find: jest.fn() }));
jest.mock('../models/Sale', () => ({ find: jest.fn() }));
jest.mock('../models/Replacement', () => ({ find: jest.fn() }));
jest.mock('../models/StockMovement', () => ({ find: jest.fn() }));
jest.mock('../models/Supplier', () => ({ find: jest.fn() }));
jest.mock('../models/PurchaseOrder', () => ({ find: jest.fn() }));
jest.mock('../models/Receiving', () => ({ find: jest.fn() }));
const { resolveDateRange } = require('../utils/businessTime');
const { getReport } = require('../controllers/inventoryReportController');
const StockMovement = require('../models/StockMovement');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const chain = (rows) => ({ sort() { return this; }, populate() { return this; }, select() { return this; }, lean: async () => rows });

describe('history report defaults', () => {
  beforeEach(() => {
    for (const name of ['Product', 'Sale', 'Replacement', 'StockMovement', 'Supplier', 'PurchaseOrder', 'Receiving', 'User']) {
      require(`../models/${name}`).find.mockImplementation(() => chain([]));
    }
  });
  test('movement report resolves legacy emails to full names within the owner account', async () => {
    require('../models/User').find.mockImplementation(() => chain([{ fullName: 'Maria Santos', ownerEmailAddress: 'maria@example.com' }]));
    StockMovement.find.mockImplementation(() => chain([
      { _id: 'm1', date: new Date(), type: 'Stock In', quantity: 1, performedBy: 'maria@example.com' },
      { _id: 'm2', date: new Date(), type: 'Stock In', quantity: 1, performedBy: 'deleted@example.com' },
      { _id: 'm3', date: new Date(), type: 'Stock In', quantity: 1, performedByName: 'Saved Name', performedBy: 'maria@example.com' }
    ]));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].movementHistory.map((row) => row.performedBy)).toEqual(['Maria Santos', 'Name unavailable', 'Saved Name']);
    expect(require('../models/User').find.mock.calls[0][0].$and[0]).toEqual({ $or: [{ _id: 'owner' }, { ownerId: 'owner' }] });
  });
  test('cash all dates includes historical activity without changing today boundaries', () => {
    const now = new Date('2026-09-29T03:00:00Z');
    const all = resolveDateRange({ preset: 'all', now, timeZone: 'Asia/Manila' });
    const today = resolveDateRange({ preset: 'today', now, timeZone: 'Asia/Manila' });
    expect(all.startKey).toBe('1970-01-01');
    expect(all.end).toEqual(today.end);
    expect(all.start < new Date('2024-01-01')).toBe(true);
    expect(today.startKey).toBe('2026-09-29');
    expect(resolveDateRange({ preset: 'all', startDate: '2025-01-01', endDate: '2025-02-01', now }).preset).toBe('custom');
  });

  test('inventory attention rows include outstanding purchase order quantity after partial receipts', async () => {
    require('../models/Product').find.mockImplementation(() => chain([
      { _id: 'product-a', productId: 'catalog-a', sku: 'A-1', name: 'Tile A', category: 'Tiles', stock: 2, reorderLevel: 5, reorderQuantity: 12, cost: 10, supplierName: 'Supplier A' }
    ]));
    let purchaseOrderCall = 0;
    PurchaseOrder.find.mockImplementation(() => {
      purchaseOrderCall += 1;
      if (purchaseOrderCall === 1) {
        return chain([
          { poNumber: 'PO-1', status: 'Partial', itemDetails: [{ productId: 'product-a', productName: 'Tile A', quantity: 10 }] },
          { poNumber: 'PO-2', status: 'Pending', itemDetails: [{ productId: 'product-a', productName: 'Tile A', quantity: 4 }] }
        ]);
      }
      return chain([]);
    });
    Receiving.find.mockImplementation(() => chain([
      { poNumber: 'PO-1', receivedItems: [{ productId: 'product-a', receivedQty: 3 }] }
    ]));

    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].insightItems[0]).toEqual(expect.objectContaining({
      pendingPurchaseOrderQty: 11,
      pendingPurchaseOrderCount: 2
    }));
  });
  test('replacement counts represent unique current products and match category drill-down flags', async () => {
    require('../models/Product').find.mockImplementation(() => chain([
      { _id: 'a', sku: 'A', name: 'A', category: 'Tiles', stock: 0, reorderLevel: 5 },
      { _id: 'b', sku: 'B', name: 'B', category: 'Tiles', stock: 100, reorderLevel: 5 }
    ]));
    require('../models/Replacement').find.mockImplementation(() => chain([
      { sale: 's1', status: 'Completed', items: [{ product: 'a' }, { product: 'a' }] },
      { sale: 's2', status: 'Pending', items: [{ sku: 'A' }, { product: 'archived-product' }] }
    ]));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const report = res.json.mock.calls[0][0];
    expect(report.insightItems.map((item) => item.hasReplacementActivity)).toEqual([true, false]);
    expect(report.stockStatusByCategory).toEqual([{ category: 'Tiles', products: 2, sufficient: 1, low: 0, out: 1, replaced: 1 }]);
  });

  test('all-time inventory includes old movements and keeps different years separate', async () => {
    const old = new Date('2024-01-02T12:00:00Z');
    StockMovement.find.mockImplementation((filter) => chain(old >= filter.date.$gte ? [{ _id: 'old', date: old, product: { name: 'Old product', sku: 'OLD' }, type: 'Stock In', quantity: 5 }] : []));
    PurchaseOrder.find.mockImplementation(() => chain([
      { createdAt: old, status: 'Pending', supplier: 'Supplier', total: 10 },
      { createdAt: new Date('2025-01-02T12:00:00Z'), status: 'Pending', supplier: 'Supplier', total: 20 }
    ]));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].movementHistory).toHaveLength(1);
    expect(res.json.mock.calls[0][0].procurementData.spendingOverTime).toEqual([{ date: '2024-01-02', spend: 10 }, { date: '2025-01-02', spend: 20 }]);
    expect(StockMovement.find).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner' }));
    res.json.mockClear();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'Last 30 Days' } }, res, next);
    expect(res.json.mock.calls[0][0].movementHistory).toHaveLength(0);
  });
  test('custom movement period includes the full business end date and retains prior last activity', async () => {
    const product = { _id: 'p1', name: 'Tile', sku: 'T1', category: 'Tiles', stock: 12 };
    require('../models/Product').find.mockImplementation(() => chain([product]));
    const records = [
      { _id: 'end', product, date: new Date('2026-09-30T15:59:59.000Z'), type: 'Adjustment', direction: 'increase', quantity: 2, currentStock: 12, reason: 'Count correction' },
      { _id: 'outside', product, date: new Date('2026-09-30T16:00:00.000Z'), type: 'Stock Out', quantity: 1, currentStock: 11 },
      { _id: 'before', product, date: new Date('2026-09-28T12:00:00Z'), type: 'Stock In', quantity: 10, currentStock: 10 }
    ];
    StockMovement.find.mockImplementation((filter) => chain(records.filter((item) => item.date >= filter.date.$gte && item.date <= filter.date.$lte)));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { start: '2026-09-30', end: '2026-09-30' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const report = res.json.mock.calls[0][0];
    expect(report.movementHistory).toHaveLength(1);
    expect(report.movementHistory[0]).toEqual(expect.objectContaining({ quantity: '+2', previousStock: 10, resultingStock: 12, source: 'Stock Adjustment', dateKey: '2026-09-30' }));
    res.json.mockClear();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { start: '2026-09-29', end: '2026-09-29' } }, res, next);
    expect(res.json.mock.calls[0][0].movementHistory).toHaveLength(0);
    expect(res.json.mock.calls[0][0].insightItems[0].daysSinceLastMovement).toBe(1);
  });

  test('decreases have correct balances and ambiguous legacy replacements do not claim zero stock', async () => {
    StockMovement.find.mockImplementation(() => chain([
      { _id: 'a', product: { _id: 'p', name: 'Tile', sku: 'T' }, date: new Date(), type: 'Adjustment', direction: 'decrease', quantity: 3, currentStock: 7 },
      { _id: 'b', product: { _id: 'p', name: 'Tile', sku: 'T' }, date: new Date(), type: 'Stock Out', quantity: 2, currentStock: 0, reason: 'Replacement Out', reference: '012345678901234567890123' }
    ]));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const [adjustment, legacy] = res.json.mock.calls[0][0].movementHistory;
    expect(adjustment).toEqual(expect.objectContaining({ quantity: '-3', previousStock: 10, resultingStock: 7 }));
    expect(legacy).toEqual(expect.objectContaining({ previousStock: null, resultingStock: null, source: 'Item Replacement' }));
    expect(legacy.sourceUrl).toContain('transaction=012345678901234567890123');
  });

  test.each([{ start: '2026-02-30', end: '2026-03-01' }, { start: '2026-10-01', end: '2026-09-01' }])('invalid custom range returns a recoverable validation error: %j', async (query) => {
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    await getReport({ user: { effectiveUserId: 'owner' }, query }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('receiving movements link to the owner-scoped purchase order', async () => {
    StockMovement.find.mockImplementation(() => chain([{ _id: 'm', product: { _id: 'p', name: 'Tile', sku: 'T' }, date: new Date(), type: 'Stock In', quantity: 4, currentStock: 9, reason: 'Purchase Order Receiving', reference: 'PO-123', performedByName: 'Receiver' }]));
    PurchaseOrder.find.mockImplementation((filter) => chain(filter.poNumber ? [{ _id: 'po-id', poNumber: 'PO-123' }] : []));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].movementHistory[0]).toEqual(expect.objectContaining({ previousStock: 5, resultingStock: 9, sourceUrl: '/owner/inventory/supply-procurement?purchaseOrder=po-id', performedBy: 'Receiver' }));
    expect(PurchaseOrder.find).toHaveBeenCalledWith({ userId: 'owner', poNumber: { $in: ['PO-123'] } });
  });

  test('procurement progress, spend and supplier metrics follow the same PO filters', async () => {
    const orders = [
      { _id: 'p1', poNumber: 'PO-A', supplier: 'Alpha', status: 'Partial', paymentStatus: 'Unpaid', total: 100, createdAt: new Date('2026-09-01'), expectedDelivery: new Date('2020-01-01'), itemDetails: [{ productId: 'x', productName: 'Tile', quantity: 10 }] },
      { _id: 'p2', poNumber: 'PO-B', supplier: 'Beta', status: 'Received', paymentStatus: 'Paid', total: 200, createdAt: new Date('2026-09-02'), itemDetails: [{ productId: 'y', productName: 'Grout', quantity: 4 }] },
      { _id: 'p3', poNumber: 'PO-C', supplier: 'Alpha', status: 'Cancelled', paymentStatus: 'Unpaid', total: 500, createdAt: new Date('2026-09-03') }
    ];
    PurchaseOrder.find.mockImplementation((filter) => chain(filter.createdAt ? orders : []));
    Receiving.find.mockImplementation(() => chain([{ poNumber: 'PO-A', receivedItems: [{ productId: 'x', receivedQty: 3 }] }, { poNumber: 'PO-A', receivedItems: [{ productId: 'x', receivedQty: 2 }] }]));
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    const next = jest.fn();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time', poSupplier: 'Alpha', poReceiving: 'Partial', poPayment: 'Unpaid', poSearch: 'tile' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const data = res.json.mock.calls[0][0].procurementData;
    expect(data.orderReports).toHaveLength(1);
    expect(data.orderReports[0]).toEqual(expect.objectContaining({ progress: 50, remainingQty: 5, receivedQty: 5, delayed: true, outstanding: true }));
    expect(data.procurementSpend).toBe(100);
    expect(data.purchaseOrdersCount).toBe(1);
    expect(data.supplierPerformance).toHaveLength(1);
    expect(data.supplierPerformance[0]).toEqual(expect.objectContaining({ supplier: 'Alpha', spend: 100, orders: 1 }));
    res.json.mockClear();
    await getReport({ user: { effectiveUserId: 'owner' }, query: { dateFilter: 'All Time' } }, res, next);
    expect(res.json.mock.calls[0][0].procurementData.procurementSpend).toBe(300);
    expect(res.json.mock.calls[0][0].procurementData.orderReports[2].outstanding).toBe(false);
  });

});
