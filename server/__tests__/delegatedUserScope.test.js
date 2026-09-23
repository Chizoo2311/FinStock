jest.mock('../models/User', () => ({ findById: jest.fn(), find: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn(), serializeDoc: value => value }));
jest.mock('../utils/notifications', () => ({ actorFromRequest: () => ({}), createForAuthorizedUsers: jest.fn().mockResolvedValue(null) }));
jest.mock('../controllers/authController', () => ({ normalizeRole: role => role }));
const User = require('../models/User');
const controller = require('../controllers/userController');
const ownerId = '507f1f77bcf86cd799439011';
const staffId = '507f1f77bcf86cd799439012';
const targetId = '507f1f77bcf86cd799439013';
let req, res, next;
beforeEach(() => {
  jest.clearAllMocks();
  req = { user: { id: staffId, ownerId, effectiveUserId: ownerId, role: 'employee', permissions: { userManagement: true } }, params: { id: targetId }, body: { isActive: true } };
  res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  next = jest.fn();
  User.findById.mockReturnValue({ lean: async () => ({ _id: ownerId }) });
  User.find.mockReturnValue({ lean: async () => [], sort: () => ({ lean: async () => [] }) });
  User.findOne.mockReturnValue({ lean: async () => null });
  User.findOneAndUpdate.mockReturnValue({ lean: async () => null });
});

test.each(['getAllUsers', 'getArchivedUsers'])('%s uses the business owner, not staff actor, for scope', async action => {
  await controller[action](req, res, next);
  expect(User.findById).toHaveBeenCalledWith(ownerId);
  expect(User.find).toHaveBeenCalledWith(expect.objectContaining({ ownerId, accountType: 'staff' }));
  expect(res.json).toHaveBeenCalledWith({ users: [] });
  expect(next).not.toHaveBeenCalled();
});

test.each(['updateUser', 'updateUserStatus', 'archiveUser', 'restoreUser'])('%s excludes owner and other-business accounts', async action => {
  await controller[action](req, res, next);
  const query = action === 'updateUser' ? User.findOne : User.findOneAndUpdate;
  expect(query.mock.calls[0][0]).toEqual(expect.objectContaining({ _id: targetId, ownerId, accountType: 'staff' }));
  expect(res.status).toHaveBeenCalledWith(404);
  expect(next).not.toHaveBeenCalled();
});
