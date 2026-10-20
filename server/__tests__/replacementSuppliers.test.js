jest.mock('../models/Product', () => ({ find: jest.fn() }));
jest.mock('../models/Receiving', () => ({ find: jest.fn() }));
jest.mock('../models/PurchaseOrder', () => ({ find: jest.fn() }));
jest.mock('../models/Sale', () => ({ find: jest.fn() }));
const Product = require('../models/Product');
const Receiving = require('../models/Receiving');
const PurchaseOrder = require('../models/PurchaseOrder');
const { attributeSuppliers } = require('../utils/replacementSuppliers');

const query = (rows) => ({ select: () => ({ lean: async () => rows }) });
const id = (n) => `64a00000000000000000000${n}`;

beforeEach(() => {
  jest.clearAllMocks();
  Product.find.mockReturnValue(query([
    { _id: id(1), sku: 'ONE', supplierName: 'Alpha Trading', suppliers: [{ name: 'Alpha Trading' }] },
    { _id: id(2), sku: 'TWO', supplierName: 'Alpha Trading', suppliers: [{ name: 'Alpha Trading' }, { name: 'Beta Supply' }] },
    { _id: id(3), sku: 'NEW', supplierName: '', suppliers: [{ name: 'Alpha Trading' }, { name: 'Beta Supply' }] }
  ]));
  Receiving.find.mockReturnValue(query([
    { purchaseOrderId: 'po1', supplier: '', receivedDate: '2026-09-01', receivedItems: [{ productId: id(2), sku: 'TWO' }] },
    { purchaseOrderId: 'po2', supplier: 'Beta Supply', receivedDate: '2026-09-20', receivedItems: [{ productId: id(2), sku: 'TWO' }] }
  ]));
  PurchaseOrder.find.mockReturnValue(query([{ _id: 'po1', supplier: 'Alpha Trading' }]));
});

test('one supplier is certain; several suppliers use the latest delivery before the sale; none known stays unknown', async () => {
  const [single, afterBeta, beforeBeta, unknown] = await attributeSuppliers('owner', [
    { productId: id(1), sku: 'ONE', soldAt: '2026-10-01' },
    { productId: id(2), sku: 'TWO', soldAt: '2026-10-01' },
    { productId: id(2), sku: 'TWO', soldAt: '2026-09-10' },
    { productId: id(3), sku: 'NEW', soldAt: '2026-10-01' }
  ]);
  expect(single).toMatchObject({ name: 'Alpha Trading', certainty: 'sure' });
  expect(afterBeta).toMatchObject({ name: 'Beta Supply', certainty: 'likely' });
  // The delivery on Sept 1 has no supplier on the receipt, so the purchase order's supplier is used.
  expect(beforeBeta).toMatchObject({ name: 'Alpha Trading', certainty: 'likely' });
  expect(unknown).toMatchObject({ name: '', certainty: 'unknown', candidates: ['Alpha Trading', 'Beta Supply'] });
});

test('nothing to look up makes no queries', async () => {
  expect(await attributeSuppliers('owner', [])).toEqual([]);
  expect(Product.find).not.toHaveBeenCalled();
});
