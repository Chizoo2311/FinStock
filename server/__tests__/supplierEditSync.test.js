jest.mock('../models/Supplier');
jest.mock('../models/Product');
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null), logAudit: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));

const mongoose = require('mongoose');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const { updateSupplier } = require('../controllers/supplierController');
const routes = require('../routes/suppliers');

const ownerId = '507f1f77bcf86cd799439011';
const supplierId = '507f1f77bcf86cd799439031';
const session = { withTransaction: jest.fn(async (work) => work()), endSession: jest.fn() };
const response = () => {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  return res;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  Supplier.findOne.mockReturnValue({ lean: () => Promise.resolve(null) });
  Product.updateMany.mockResolvedValue({ modifiedCount: 1 });
});

test('renaming a supplier updates the copies kept on products in the same transaction', async () => {
  const supplier = { _id: supplierId, company: 'Old Trading', contactPerson: 'Ana Cruz', phone: '+639171234567', email: 'old@example.com' };
  supplier.save = jest.fn().mockResolvedValue(supplier);
  Supplier.findOne.mockResolvedValueOnce(supplier);
  const res = response();
  await updateSupplier({ params: { id: supplierId }, body: { company: 'New Trading' }, user: { effectiveUserId: ownerId } }, res, jest.fn());

  expect(res.json.mock.calls[0][0].supplier.company).toBe('New Trading');
  expect(session.withTransaction).toHaveBeenCalledTimes(1);
  expect(supplier.save).toHaveBeenCalledWith({ session });
  const [linked, legacyLink, legacyName] = Product.updateMany.mock.calls;
  expect(linked[0]).toEqual({ userId: ownerId, 'suppliers.supplierId': supplierId });
  expect(linked[1].$set).toEqual({ 'suppliers.$[link].name': 'New Trading', 'suppliers.$[link].contact': 'Ana Cruz', 'suppliers.$[link].phone': '+639171234567' });
  expect(linked[2]).toEqual({ session, arrayFilters: [{ 'link.supplierId': supplierId }] });
  expect(legacyLink[2].arrayFilters).toEqual([{ 'link.supplierId': null, 'link.name': 'Old Trading' }]);
  expect(legacyName[0]).toEqual({ userId: ownerId, supplierName: 'Old Trading' });
  expect(legacyName[1]).toEqual({ $set: { supplierName: 'New Trading' } });
  expect(session.endSession).toHaveBeenCalled();
});

test('an edit that keeps the name touches only products linked by supplier id', async () => {
  const supplier = { _id: supplierId, company: 'Old Trading', contactPerson: 'Ana Cruz', phone: '+639171234567', email: 'old@example.com' };
  supplier.save = jest.fn().mockResolvedValue(supplier);
  Supplier.findOne.mockResolvedValueOnce(supplier);
  await updateSupplier({ params: { id: supplierId }, body: { notes: 'Delivers on Mondays' }, user: { effectiveUserId: ownerId } }, response(), jest.fn());
  expect(Product.updateMany).toHaveBeenCalledTimes(1);
});

test('reports that nothing changed when transactions are unavailable', async () => {
  const supplier = { _id: supplierId, company: 'Old Trading', phone: '+639171234567', email: 'old@example.com' };
  supplier.save = jest.fn();
  Supplier.findOne.mockResolvedValueOnce(supplier);
  session.withTransaction.mockRejectedValueOnce(new Error('Transaction numbers are only allowed on a replica set member or mongos'));
  const res = response();
  await updateSupplier({ params: { id: supplierId }, body: { notes: 'x' }, user: { effectiveUserId: ownerId } }, res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(503);
  expect(res.json.mock.calls[0][0].message).toMatch(/The supplier was not changed/);
});

test('suppliers can no longer be hard deleted through the API', () => {
  const deletes = routes.stack.filter((layer) => layer.route?.methods?.delete);
  expect(deletes).toHaveLength(0);
});
