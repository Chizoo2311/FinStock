// Add User emails a random temporary password. It expires after 24 hours and never opens a session: signing in
// with it only leads to choosing a new password, after which it stops working.
jest.mock('../utils/activeSessions', () => ({ track: jest.fn().mockResolvedValue() }));
jest.mock('../models/User', () => ({ findOne: jest.fn(), findOneAndUpdate: jest.fn(), updateOne: jest.fn() }));
jest.mock('../models/LoginOtp', () => ({ deleteMany: jest.fn(), create: jest.fn(), findOne: jest.fn() }));
jest.mock('../utils/mailer', () => ({ sendOtpEmail: jest.fn().mockResolvedValue({}) }));
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue() }));
jest.mock('../middleware/auth', () => ({ blacklistToken: jest.fn(), getToken: jest.fn() }));
const bcrypt = require('bcryptjs');
const authController = require('../controllers/authController');
const User = require('../models/User');
const { safeAuditLog } = require('../utils/auditLog');
const { generateTemporaryPassword, temporaryPasswordExpiry, temporaryPasswordExpired, TEMPORARY_PASSWORD_HOURS } = require('../utils/temporaryPassword');

const email = 'staff@example.com';
const makeRes = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn(), cookie: jest.fn().mockReturnThis(), clearCookie: jest.fn().mockReturnThis() });
const makeReq = (body) => ({ body, cookies: {}, ip: '127.0.0.1', headers: {}, originalUrl: '/api/auth', method: 'POST' });
const staff = (overrides = {}) => ({
  _id: 'staff-id', ownerEmailAddress: email, role: 'employee', accountType: 'staff', isActive: true, emailVerified: false,
  mustChangePassword: true, temporaryPasswordExpiresAt: new Date(Date.now() + 3600e3), password: 'temp-hash', passwordHistory: [],
  comparePassword: jest.fn(async (value) => value === 'Temp#Pass23'), ...overrides
});

beforeEach(() => jest.clearAllMocks());

describe('temporary password helper', () => {
  test('is random, 12 characters, and has upper, lower, digit and symbol', () => {
    const values = new Set(Array.from({ length: 50 }, () => generateTemporaryPassword()));
    expect(values.size).toBe(50);
    for (const value of values) expect(value).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%])[A-Za-z\d!@#$%]{12}$/);
  });
  test(`expires after ${TEMPORARY_PASSWORD_HOURS} hours`, () => {
    const now = Date.parse('2026-10-25T00:00:00Z');
    const expiresAt = temporaryPasswordExpiry(now);
    expect(expiresAt.toISOString()).toBe('2026-10-26T00:00:00.000Z');
    expect(temporaryPasswordExpired({ temporaryPasswordExpiresAt: expiresAt }, now + 1)).toBe(false);
    expect(temporaryPasswordExpired({ temporaryPasswordExpiresAt: expiresAt }, expiresAt.getTime())).toBe(true);
    expect(temporaryPasswordExpired({})).toBe(true);
  });
});

describe('sign in with a temporary password', () => {
  test('asks for a new password and opens no session', async () => {
    User.findOne.mockResolvedValue(staff());
    const res = makeRes();
    await authController.login(makeReq({ email, password: 'Temp#Pass23' }), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ requiresPasswordChange: true, email }));
    expect(res.cookie).not.toHaveBeenCalledWith('token', expect.anything(), expect.anything());
  });
  test('an expired temporary password is refused with a recovery step', async () => {
    User.findOne.mockResolvedValue(staff({ temporaryPasswordExpiresAt: new Date(Date.now() - 1000) }));
    const res = makeRes();
    await authController.login(makeReq({ email, password: 'Temp#Pass23' }), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ temporaryPasswordExpired: true, message: expect.stringMatching(/Forgot Password/) }));
  });
  test('a wrong password still gets the generic message', async () => {
    User.findOne.mockResolvedValue(staff());
    const res = makeRes();
    await authController.login(makeReq({ email, password: 'Wrong#Pass1' }), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email or password' });
  });
});

describe('choose a new password', () => {
  const body = { email, temporaryPassword: 'Temp#Pass23', newPassword: 'MyOwn#Pass9' };

  test('replaces the temporary password, clears the flag, verifies the email and signs out other sessions', async () => {
    User.findOne.mockResolvedValue(staff());
    User.updateOne.mockResolvedValue({ modifiedCount: 1 });
    const res = makeRes();
    await authController.completeTemporaryPassword(makeReq(body), res, jest.fn());
    const [filter, update] = User.updateOne.mock.calls[0];
    expect(filter).toMatchObject({ _id: 'staff-id', password: 'temp-hash', mustChangePassword: true });
    expect(update.$set).toMatchObject({ mustChangePassword: false, temporaryPasswordExpiresAt: null, emailVerified: true });
    expect(await bcrypt.compare('MyOwn#Pass9', update.$set.password)).toBe(true);
    expect(update.$inc).toEqual({ sessionVersion: 1 });
    expect(safeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'Password Change', details: expect.objectContaining({ replacedTemporaryPassword: true }) }));
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ passwordChanged: true }));
  });
  test('a wrong temporary password changes nothing', async () => {
    User.findOne.mockResolvedValue(staff());
    const res = makeRes();
    await authController.completeTemporaryPassword(makeReq({ ...body, temporaryPassword: 'Guess#123' }), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(User.updateOne).not.toHaveBeenCalled();
  });
  test('an expired temporary password changes nothing', async () => {
    User.findOne.mockResolvedValue(staff({ temporaryPasswordExpiresAt: new Date(Date.now() - 1000) }));
    const res = makeRes();
    await authController.completeTemporaryPassword(makeReq(body), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
    expect(User.updateOne).not.toHaveBeenCalled();
  });
  test('the new password must differ from the temporary one', async () => {
    User.findOne.mockResolvedValue(staff());
    const res = makeRes();
    await authController.completeTemporaryPassword(makeReq({ ...body, newPassword: 'Temp#Pass23' }), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(User.updateOne).not.toHaveBeenCalled();
  });
  test('once changed, the temporary password no longer works and a repeated submit returns the same success', async () => {
    const changed = staff({ mustChangePassword: false, temporaryPasswordExpiresAt: null, comparePassword: jest.fn(async (value) => value === 'MyOwn#Pass9') });
    User.findOne.mockResolvedValue(changed);
    const repeat = makeRes();
    await authController.completeTemporaryPassword(makeReq(body), repeat, jest.fn());
    expect(repeat.json).toHaveBeenCalledWith(expect.objectContaining({ passwordChanged: true }));
    const reuse = makeRes();
    await authController.completeTemporaryPassword(makeReq({ ...body, newPassword: 'Another#Pass7' }), reuse, jest.fn());
    expect(reuse.status).toHaveBeenCalledWith(401);
    expect(User.updateOne).not.toHaveBeenCalled();
  });
});
