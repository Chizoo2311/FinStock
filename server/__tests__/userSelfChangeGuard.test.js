jest.mock('../models/User');
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null), logAudit: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/notifications', () => ({ createForAuthorizedUsers: jest.fn().mockResolvedValue(null), actorFromRequest: () => ({}) }));

const User = require('../models/User');
const { updateUser, updateUserStatus, archiveUser } = require('../controllers/userController');

const ownerId = '507f1f77bcf86cd799439011';
const staffId = '507f1f77bcf86cd799439012';
const otherId = '507f1f77bcf86cd799439013';
const lean = (value) => ({ lean: () => Promise.resolve(value), select: () => ({ lean: () => Promise.resolve(value) }) });
const response = () => {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  return res;
};
const request = (id, body) => ({ params: { id }, body, user: { id: staffId, effectiveUserId: ownerId, permissions: { userManagement: true } } });

beforeEach(() => {
  jest.clearAllMocks();
  User.findById.mockReturnValue(lean({ _id: ownerId }));
});

test.each([
  ['permissions', updateUser, { permissions: { userManagement: true, settings: true } }],
  ['status', updateUserStatus, { isActive: false }],
  ['archive', archiveUser, {}]
])('a user cannot change their own %s', async (label, handler, body) => {
  const res = response();
  await handler(request(staffId, body), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(403);
  expect(User.findOneAndUpdate).not.toHaveBeenCalled();
});

test('an email already used by another account is refused', async () => {
  User.findOne.mockReturnValueOnce(lean({ _id: 'someone-else' }));
  const res = response();
  await updateUser(request(otherId, { email: 'Taken@Example.com' }), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(409);
  expect(User.findOne.mock.calls[0][0].$or).toEqual([{ ownerEmailAddress: 'taken@example.com' }, { businessEmail: 'taken@example.com' }]);
  expect(User.findOneAndUpdate).not.toHaveBeenCalled();
});

test('changing an email updates both sign-in fields', async () => {
  User.findOne.mockReturnValueOnce(lean(null)).mockReturnValueOnce(lean({ _id: otherId, ownerEmailAddress: 'old@example.com' }));
  User.findOneAndUpdate.mockReturnValue(lean({ _id: otherId, fullName: 'Ana Cruz', ownerEmailAddress: 'new@example.com', role: 'employee', permissions: {}, isActive: true }));
  const res = response();
  await updateUser(request(otherId, { email: 'new@example.com' }), res, jest.fn());
  const update = User.findOneAndUpdate.mock.calls[0][1].$set;
  expect(update.ownerEmailAddress).toBe('new@example.com');
  expect(update.businessEmail).toBe('new@example.com');
  expect(update.emailVerified).toBe(false);
});
