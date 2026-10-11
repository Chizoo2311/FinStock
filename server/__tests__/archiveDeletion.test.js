jest.mock('../models/Product', () => ({ findOne: jest.fn(), updateOne: jest.fn() }));
jest.mock('../models/User', () => ({ find: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ logAudit: jest.fn() }));
const mongoose = require('mongoose');
const Product = require('../models/Product');
const User = require('../models/User');
const { logAudit } = require('../utils/auditLog');
const { deleteArchivedRecord } = require('../controllers/archiveController');
const { resolveArchiveNames } = require('../utils/archiveNames');
const id = '64a000000000000000000001';

describe('archive deletion integrity', () => {
  let session, record, req, res;
  beforeEach(() => {
    jest.clearAllMocks();
    session = { withTransaction: jest.fn(fn => fn()), endSession: jest.fn() };
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
    record = { _id: id, name: 'Archived product', save: jest.fn() };
    Product.findOne.mockReturnValue({ session: jest.fn().mockResolvedValue(record) });
    req = { params: { type: 'product', id }, user: { role: 'admin', id, effectiveUserId: id } };
    res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    logAudit.mockResolvedValue({});
  });
  afterEach(() => jest.restoreAllMocks());
  test('scopes archived record to business and commits deletion with audit in one transaction', async () => {
    await deleteArchivedRecord(req, res);
    expect(Product.findOne).toHaveBeenCalledWith({ _id: id, userId: id, archived: true });
    expect(Product.updateOne).toHaveBeenCalledWith({ _id: id, userId: id, archived: true }, { $set: { archiveDeletedAt: expect.any(Date) } }, { session });
    expect(record.save).not.toHaveBeenCalled();
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ session, action: 'Delete' }));
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
  test('retry does not write a second audit', async () => {
    record.archiveDeletedAt = new Date();
    await deleteArchivedRecord(req, res);
    expect(Product.updateOne).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
  test('rejects stale or other-business records', async () => {
    Product.findOne.mockReturnValue({ session: jest.fn().mockResolvedValue(null) });
    await deleteArchivedRecord(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(logAudit).not.toHaveBeenCalled();
  });
  test('denies staff without module permission', async () => {
    req.user.role = 'employee';
    await deleteArchivedRecord(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(mongoose.startSession).not.toHaveBeenCalled();
  });
  test('fails closed when transactions are unavailable', async () => {
    session.withTransaction.mockRejectedValue(new Error('Unavailable'));
    await deleteArchivedRecord(req, res);
    expect(Product.updateOne).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
  });
  test('propagates audit failure out of transaction callback', async () => {
    logAudit.mockRejectedValue(new Error('Audit unavailable'));
    await deleteArchivedRecord(req, res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).not.toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
});

test('legacy archive email resolves to business full name; unknown email stays private', async () => {
  User.find.mockReturnValue({ select: () => ({ lean: async () => [
    { _id: id, fullName: 'Juan Dela Cruz', ownerEmailAddress: 'juan@example.com' }
  ] }) });
  const records = await resolveArchiveNames([{ archivedBy: 'JUAN@example.com' }, { archivedBy: 'missing@example.com' }], id);
  expect(records.map(record => record.archivedBy)).toEqual(['Juan Dela Cruz', 'Unknown user']);
  expect(User.find).toHaveBeenCalledWith({ $or: [{ _id: id }, { ownerId: id }] });
});
