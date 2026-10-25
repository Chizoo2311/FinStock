// A user deleted from the archive gives up their email and phone so the same person can be added again.
const mockUser = jest.fn(function (data) { Object.assign(this, data, { _id: 'new-user-id' }); this.save = jest.fn().mockResolvedValue(this); });
jest.mock('../models/User', () => Object.assign(mockUser, { findById: jest.fn(), findOne: jest.fn(), updateOne: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn(), logAudit: jest.fn(), serializeDoc: value => value }));
jest.mock('../utils/notifications', () => ({ actorFromRequest: () => ({}), createForAuthorizedUsers: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/mailer', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));
jest.mock('../controllers/authController', () => ({ normalizeRole: role => role }));
const mongoose = require('mongoose');
const User = require('../models/User');
const { logAudit } = require('../utils/auditLog');
const { createUser } = require('../controllers/userController');
const { deleteArchivedRecord } = require('../controllers/archiveController');
const { releasedEmail } = require('../utils/deletedAccounts');

const ownerId = '507f1f77bcf86cd799439011';
const oldId = '507f1f77bcf86cd799439012';
let res, next;
const addRequest = () => ({
  user: { id: ownerId, effectiveUserId: ownerId, role: 'admin' },
  body: { fullName: 'Ana Cruz', email: 'Ana@Example.com', role: 'staff', permissions: { pointOfSale: true }, ownerContactNumber: '09171234567' }
});

beforeEach(() => {
  jest.clearAllMocks();
  res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  next = jest.fn();
  User.findById.mockReturnValue({ lean: async () => ({ _id: ownerId }) });
  User.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
});

test('deleting an archived user releases their email and phone, and the audit keeps the original email', async () => {
  const session = { withTransaction: jest.fn(fn => fn()), endSession: jest.fn() };
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
  User.findOne.mockReturnValue({ session: jest.fn().mockResolvedValue({ _id: oldId, fullName: 'Ana Cruz', ownerEmailAddress: 'ana@example.com' }) });
  await deleteArchivedRecord({ params: { type: 'user', id: oldId }, user: { role: 'admin', id: ownerId, effectiveUserId: ownerId } }, res);
  expect(User.updateOne).toHaveBeenCalledWith(
    { _id: oldId, ownerId, accountType: 'staff', archived: true },
    { $set: expect.objectContaining({ archiveDeletedAt: expect.any(Date), ownerEmailAddress: releasedEmail(oldId), businessEmail: releasedEmail(oldId), ownerContactNumber: '', isActive: false }) },
    { session });
  expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ email: 'ana@example.com', emailReleased: true }) }));
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  mongoose.startSession.mockRestore();
});

test('an older deleted user still holding the email is released and the person is added again', async () => {
  User.findOne.mockReset();
  User.findOne
    .mockResolvedValueOnce({ _id: oldId, ownerId, archived: true, archiveDeletedAt: new Date() })
    .mockReturnValue({ select: () => ({ lean: async () => null }) });
  await createUser(addRequest(), res, next);
  expect(User.updateOne).toHaveBeenCalledWith({ _id: oldId, archiveDeletedAt: { $ne: null } }, { $set: expect.objectContaining({ ownerEmailAddress: releasedEmail(oldId) }) });
  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(201);
});

test('a user still in the archive is not duplicated and the message says how to recover', async () => {
  User.findOne.mockReset();
  User.findOne.mockResolvedValueOnce({ _id: oldId, ownerId, archived: true, archiveDeletedAt: null });
  await createUser(addRequest(), res, next);
  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith({ message: expect.stringMatching(/archived user.*Restore them/) });
  expect(User.updateOne).not.toHaveBeenCalled();
  expect(mockUser).not.toHaveBeenCalled();
});

test('an active user with the same email is still refused', async () => {
  User.findOne.mockReset();
  User.findOne.mockResolvedValueOnce({ _id: oldId, ownerId, archived: false, archiveDeletedAt: null });
  await createUser(addRequest(), res, next);
  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith({ message: 'User already exists with this email' });
});

test('the phone check ignores deleted users', async () => {
  User.findOne.mockReset();
  User.findOne.mockResolvedValueOnce(null).mockReturnValue({ select: () => ({ lean: async () => null }) });
  await createUser(addRequest(), res, next);
  expect(User.findOne).toHaveBeenCalledWith(expect.objectContaining({ ownerContactNumber: '09171234567', archiveDeletedAt: null }));
  expect(res.status).toHaveBeenCalledWith(201);
});

test('a new user gets a server-made temporary password by email that expires in 7 days', async () => {
  const { sendEmail } = require('../utils/mailer');
  User.findOne.mockReset();
  User.findOne.mockResolvedValueOnce(null).mockReturnValue({ select: () => ({ lean: async () => null }) });
  const request = addRequest();
  request.body.password = 'Browser#Pass1';
  await createUser(request, res, next);
  const created = mockUser.mock.calls[0][0];
  expect(created).toMatchObject({ mustChangePassword: true });
  expect(created.password).not.toBe('Browser#Pass1');
  expect(created.temporaryPasswordExpiresAt.getTime() - Date.now()).toBeGreaterThan(6.99 * 24 * 3600e3);
  const { html } = sendEmail.mock.calls[0][0];
  expect(html).toContain(created.password);
  expect(html).toMatch(/Temporary Password/);
  expect(html).toMatch(/expires in 7 days/);
  expect(html).not.toMatch(/Forgot Password/);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/temporary password was emailed/) }));
});
