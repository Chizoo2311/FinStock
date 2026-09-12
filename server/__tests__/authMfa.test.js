jest.mock('../models/User', () => ({
  findOne: jest.fn()
}));

jest.mock('../models/EmailVerification', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn()
}));

jest.mock('../models/LoginOtp', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn()
}));

jest.mock('../models/PasswordReset', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn()
}));

jest.mock('../utils/mailer', () => ({
  sendOtpEmail: jest.fn().mockResolvedValue({})
}));

jest.mock('../utils/auditLog', () => ({
  safeAuditLog: jest.fn().mockResolvedValue()
}));

jest.mock('../middleware/auth', () => ({
  blacklistToken: jest.fn(),
  getToken: jest.fn()
}));

const authController = require('../controllers/authController');
const User = require('../models/User');
const LoginOtp = require('../models/LoginOtp');
const bcrypt = require('bcryptjs');
const { sendOtpEmail } = require('../utils/mailer');
const { OTP_EXPIRATION_SECONDS, OTP_EXPIRATION_MS } = require('../config/otp');

const makeRes = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  cookie: jest.fn().mockReturnThis()
});

const makeReq = (body) => ({
  body,
  ip: '127.0.0.1',
  headers: {},
  originalUrl: '/api/auth/verify-login-otp',
  method: 'POST'
});

describe('authController MFA enforcement', () => {
  const previousMfaOwner = process.env.MFA_ENFORCE_OWNER;
  const previousMfaAll = process.env.MFA_ENFORCE_ALL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MFA_ENFORCE_OWNER = 'true';
    process.env.MFA_ENFORCE_ALL = 'false';
  });

  afterAll(() => {
    if (previousMfaOwner === undefined) delete process.env.MFA_ENFORCE_OWNER;
    else process.env.MFA_ENFORCE_OWNER = previousMfaOwner;

    if (previousMfaAll === undefined) delete process.env.MFA_ENFORCE_ALL;
    else process.env.MFA_ENFORCE_ALL = previousMfaAll;
  });

  it('requires OTP flow for owner/admin login when MFA is enabled', async () => {
    User.findOne.mockResolvedValue({
      _id: 'u1',
      businessEmail: 'owner@example.com',
      ownerEmailAddress: 'owner@example.com',
      role: 'admin',
      accountType: 'owner',
      isActive: true,
      emailVerified: true,
      comparePassword: jest.fn().mockResolvedValue(true)
    });
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    const req = {
      body: { email: 'owner@example.com', password: 'GoodPass!1' },
      ip: '127.0.0.1',
      headers: {},
      originalUrl: '/api/auth/login',
      method: 'POST'
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await authController.login(req, res, next);

    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      requiresMfa: true,
      email: 'owner@example.com'
    }));
    expect(next).not.toHaveBeenCalled();
  });
});

describe('login OTP expiration', () => {
  const NOW = new Date('2026-01-01T00:00:00.000Z');

  const activeUser = () => ({
    _id: 'u1',
    businessEmail: 'owner@example.com',
    ownerEmailAddress: 'owner@example.com',
    role: 'admin',
    accountType: 'owner',
    isActive: true,
    emailVerified: true,
    save: jest.fn().mockResolvedValue(),
    comparePassword: jest.fn().mockResolvedValue(true)
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick'] });
    jest.setSystemTime(NOW);
    process.env.MFA_ENFORCE_OWNER = 'true';
    process.env.MFA_ENFORCE_ALL = 'false';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses a 5 minute OTP lifetime', () => {
    expect(OTP_EXPIRATION_SECONDS).toBe(300);
    expect(OTP_EXPIRATION_MS).toBe(300000);
  });

  it('stores an expiry one OTP lifetime after the code is generated', async () => {
    User.findOne.mockResolvedValue(activeUser());
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    const res = makeRes();
    await authController.login(
      makeReq({ email: 'owner@example.com', password: 'GoodPass!1' }),
      res,
      jest.fn()
    );

    const created = LoginOtp.create.mock.calls[0][0];
    expect(created.expiresAt.getTime() - NOW.getTime()).toBe(OTP_EXPIRATION_MS);

    // The client is handed the same server timestamp it must count down to.
    const payload = res.json.mock.calls[0][0];
    expect(payload.requiresMfa).toBe(true);
    expect(new Date(payload.expiresAt).toISOString()).toBe(created.expiresAt.toISOString());
    expect(payload.expiresInSeconds).toBe(OTP_EXPIRATION_SECONDS);
  });

  it('tells the recipient how long the code lasts', async () => {
    User.findOne.mockResolvedValue(activeUser());
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    await authController.login(
      makeReq({ email: 'owner@example.com', password: 'GoodPass!1' }),
      makeRes(),
      jest.fn()
    );

    expect(sendOtpEmail).toHaveBeenCalledWith(
      'owner@example.com',
      expect.any(String),
      { expiresInSeconds: OTP_EXPIRATION_SECONDS }
    );
  });

  it('supersedes any previous login code when a new one is issued', async () => {
    User.findOne.mockResolvedValue(activeUser());
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    await authController.login(
      makeReq({ email: 'owner@example.com', password: 'GoodPass!1' }),
      makeRes(),
      jest.fn()
    );

    expect(LoginOtp.deleteMany).toHaveBeenCalledWith({ email: 'owner@example.com' });
    expect(LoginOtp.deleteMany.mock.invocationCallOrder[0])
      .toBeLessThan(LoginOtp.create.mock.invocationCallOrder[0]);
  });

  it('accepts a correct code inside the expiry window', async () => {
    const record = {
      otpHash: await bcrypt.hash('123456', 4),
      expiresAt: new Date(NOW.getTime() + OTP_EXPIRATION_MS),
      attempts: 0,
      used: false,
      save: jest.fn().mockResolvedValue()
    };
    LoginOtp.findOne.mockReturnValue({ sort: jest.fn().mockResolvedValue(record) });
    LoginOtp.deleteMany.mockResolvedValue();
    User.findOne.mockResolvedValue(activeUser());

    jest.setSystemTime(new Date(NOW.getTime() + OTP_EXPIRATION_MS - 1000));

    const res = makeRes();
    await authController.verifyLoginOtp(
      makeReq({ email: 'owner@example.com', otp: '123456' }),
      res,
      jest.fn()
    );

    expect(record.used).toBe(true);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.any(Object) }));
  });

  it('rejects a correct code once the expiry window has passed', async () => {
    const record = {
      otpHash: await bcrypt.hash('123456', 4),
      expiresAt: new Date(NOW.getTime() + OTP_EXPIRATION_MS),
      attempts: 0,
      used: false,
      save: jest.fn().mockResolvedValue()
    };
    LoginOtp.findOne.mockReturnValue({ sort: jest.fn().mockResolvedValue(record) });
    User.findOne.mockResolvedValue(activeUser());

    jest.setSystemTime(new Date(NOW.getTime() + OTP_EXPIRATION_MS + 1));

    const res = makeRes();
    await authController.verifyLoginOtp(
      makeReq({ email: 'owner@example.com', otp: '123456' }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      message: 'This code has expired. Request a new code.',
      expired: true
    });
    expect(record.used).toBe(false);
  });

  it('rejects an incorrect code inside the window without authenticating', async () => {
    const record = {
      otpHash: await bcrypt.hash('123456', 4),
      expiresAt: new Date(NOW.getTime() + OTP_EXPIRATION_MS),
      attempts: 0,
      used: false,
      save: jest.fn().mockResolvedValue()
    };
    LoginOtp.findOne.mockReturnValue({ sort: jest.fn().mockResolvedValue(record) });
    User.findOne.mockResolvedValue(activeUser());

    jest.setSystemTime(new Date(NOW.getTime() + 10 * 1000));

    const res = makeRes();
    await authController.verifyLoginOtp(
      makeReq({ email: 'owner@example.com', otp: '999999' }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid OTP' });
    expect(record.attempts).toBe(1);
    expect(record.used).toBe(false);
  });

  it('gives a resent code a fresh full lifetime', async () => {
    User.findOne.mockResolvedValue(activeUser());
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    jest.setSystemTime(new Date(NOW.getTime() + 40 * 1000));

    const res = makeRes();
    await authController.requestLoginOtp(
      makeReq({ email: 'owner@example.com' }),
      res,
      jest.fn()
    );

    const created = LoginOtp.create.mock.calls[0][0];
    expect(created.expiresAt.getTime()).toBe(NOW.getTime() + 40 * 1000 + OTP_EXPIRATION_MS);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      expiresAt: created.expiresAt,
      expiresInSeconds: OTP_EXPIRATION_SECONDS
    }));
  });
});
