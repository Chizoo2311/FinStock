jest.mock('mongoose', () => ({
  startSession: jest.fn()
}));

jest.mock('../models/User', () => ({
  findOne: jest.fn()
}));

jest.mock('../models/EmailVerification', () => ({}));
jest.mock('../models/LoginOtp', () => ({}));
jest.mock('../models/RegistrationInvite', () => ({}));

jest.mock('../models/PasswordReset', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn()
}));

jest.mock('../utils/mailer', () => ({
  sendOtpEmail: jest.fn()
}));

jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue() }));
jest.mock('../middleware/auth', () => ({ blacklistToken: jest.fn(), getToken: jest.fn() }));

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const { sendOtpEmail } = require('../utils/mailer');
const authController = require('../controllers/authController');
const { PASSWORD_RESET_EXPIRATION_SECONDS } = require('../config/otp');

const NOW = new Date('2026-09-16T07:00:00.000Z');
const EMAIL = 'owner@example.com';

const makeReq = (body, cookies = {}) => ({
  body,
  cookies,
  ip: '127.0.0.1',
  headers: {},
  originalUrl: '/api/auth/password-reset',
  method: 'POST'
});

const makeRes = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis(),
  cookie: jest.fn().mockReturnThis(),
  clearCookie: jest.fn().mockReturnThis()
});

describe('progressive password reset flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    process.env.JWT_SECRET = 'password-reset-test-secret';
    User.findOne.mockResolvedValue({ _id: 'user-1' });
    PasswordReset.findOne.mockResolvedValue(null);
    PasswordReset.deleteMany.mockResolvedValue({ deletedCount: 1 });
    PasswordReset.create.mockResolvedValue({ _id: 'reset-1' });
    sendOtpEmail.mockResolvedValue({ messageId: 'mail-1' });
  });

  afterEach(() => jest.useRealTimers());

  test('issues a delivered code with server-authoritative five-minute expiry and 30-second resend timing', async () => {
    const res = makeRes();
    await authController.forgotPassword(makeReq({ email: EMAIL }), res, jest.fn());

    expect(PASSWORD_RESET_EXPIRATION_SECONDS).toBe(300);
    expect(sendOtpEmail).toHaveBeenCalledWith(EMAIL, expect.stringMatching(/^\d{6}$/), { expiresInSeconds: 300 });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      expiresAt: '2026-09-16T07:05:00.000Z',
      expiresInSeconds: 300,
      resendAvailableAt: '2026-09-16T07:00:30.000Z'
    }));
  });

  test('reports delivery failure as a safe error and removes the unusable code', async () => {
    sendOtpEmail.mockRejectedValue(new Error('SMTP host password rejected'));
    const res = makeRes();
    await authController.forgotPassword(makeReq({ email: EMAIL }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith({
      message: 'We were unable to send a verification code to your email address. Please try again in a moment.'
    });
    expect(PasswordReset.deleteMany).toHaveBeenLastCalledWith({ _id: 'reset-1' });
  });

  test('successful OTP verification records proof and issues an HttpOnly reset challenge', async () => {
    const otpHash = await bcrypt.hash('123456', 4);
    const record = {
      _id: 'reset-1',
      otpHash,
      expiresAt: new Date(NOW.getTime() + 300000),
      attempts: 0,
      save: jest.fn().mockResolvedValue()
    };
    PasswordReset.findOne.mockResolvedValue(record);
    const res = makeRes();

    await authController.verifyOtp(makeReq({ email: EMAIL, otp: '123456' }), res, jest.fn());

    expect(record.verifiedAt).toEqual(NOW);
    expect(record.save).toHaveBeenCalled();
    expect(res.cookie).toHaveBeenCalledWith('password_reset_challenge', expect.any(String), expect.objectContaining({
      httpOnly: true,
      maxAge: 300000
    }));
    expect(res.json).toHaveBeenCalledWith({ message: 'Verification code confirmed.' });
  });

  test('rejects a direct reset request without verified server proof', async () => {
    const res = makeRes();
    await authController.resetPassword(makeReq({ email: EMAIL, newPassword: 'StrongPass!1' }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect(User.findOne).not.toHaveBeenCalled();
    expect(mongoose.startSession).not.toHaveBeenCalled();
  });

  test('changes the password and consumes verified proof inside one transaction', async () => {
    const challenge = jwt.sign({ purpose: 'password_reset', resetId: 'reset-1', email: EMAIL }, process.env.JWT_SECRET, { expiresIn: 300 });
    const record = {
      _id: 'reset-1',
      expiresAt: new Date(NOW.getTime() + 300000),
      verifiedAt: NOW,
      used: false,
      save: jest.fn().mockResolvedValue()
    };
    const user = { password: 'old', save: jest.fn().mockResolvedValue() };
    PasswordReset.findOne.mockResolvedValue(record);
    User.findOne.mockResolvedValue(user);
    const session = {
      withTransaction: jest.fn().mockImplementation(async (work) => work()),
      endSession: jest.fn().mockResolvedValue()
    };
    mongoose.startSession.mockResolvedValue(session);
    const res = makeRes();

    await authController.resetPassword(
      makeReq({ email: EMAIL, newPassword: 'StrongPass!1' }, { password_reset_challenge: challenge }),
      res,
      jest.fn()
    );

    expect(user.password).toBe('StrongPass!1');
    expect(user.save).toHaveBeenCalledWith({ session });
    expect(record.used).toBe(true);
    expect(record.save).toHaveBeenCalledWith({ session });
    expect(res.clearCookie).toHaveBeenCalledWith('password_reset_challenge', expect.objectContaining({ httpOnly: true }));
    expect(res.json).toHaveBeenCalledWith({ message: 'Password reset successful' });
    expect(session.endSession).toHaveBeenCalled();
  });
});
