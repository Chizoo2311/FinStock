jest.mock('../utils/activeSessions', () => ({ track: jest.fn().mockResolvedValue() }));
jest.mock('../models/User', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));

jest.mock('../models/EmailVerification', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));

jest.mock('../models/LoginOtp', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));

jest.mock('../models/PasswordReset', () => ({
  deleteMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn()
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
const jwt = require('jsonwebtoken');
const { sendOtpEmail } = require('../utils/mailer');
const { getToken, blacklistToken } = require('../middleware/auth');
const { OTP_EXPIRATION_SECONDS, OTP_EXPIRATION_MS } = require('../config/otp');

const makeRes = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn(),
  cookie: jest.fn().mockReturnThis(),
  clearCookie: jest.fn().mockReturnThis()
});

const makeReq = (body, cookies = {}) => ({
  body,
  cookies,
  ip: '127.0.0.1',
  headers: {},
  originalUrl: '/api/auth/verify-login-otp',
  method: 'POST'
});

const makeMfaChallenge = (userId = 'u1', email = 'owner@example.com', expiresIn = '15m') => jwt.sign({
  purpose: 'login_mfa',
  userId,
  email
}, process.env.JWT_SECRET, { expiresIn });

describe('authController global MFA enforcement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    LoginOtp.findOneAndUpdate.mockImplementation(async (filter, update) => {
      const query = LoginOtp.findOne();
      const record = typeof query?.sort === 'function' ? await query.sort({ createdAt: -1 }) : await query;
      if (!record || record.used || record.attempts >= 5) return null;
      if (update.$inc) record.attempts += update.$inc.attempts;
      if (update.$set) Object.assign(record, update.$set);
      return record;
    });
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
    getToken.mockReturnValue(null);
    blacklistToken.mockResolvedValue();
  });

  it.each([
    ['owner', 'admin', 'owner', ''],
    ['manager', 'employee', 'staff', 'Manager'],
    ['supervisor', 'employee', 'staff', 'Supervisor'],
    ['cashier', 'employee', 'staff', 'Cashier'],
    ['inventory staff', 'employee', 'staff', 'Inventory Staff'],
    ['custom role', 'employee', 'staff', 'Floor Coordinator']
  ])('requires the existing OTP challenge for a %s login regardless of role or permissions', async (
    label,
    role,
    accountType,
    customRoleName
  ) => {
    const email = `${label.replace(/\s/g, '-')}@example.com`;
    User.findOne.mockResolvedValue({
      _id: `${label}-id`,
      businessEmail: email,
      ownerEmailAddress: email,
      role,
      accountType,
      customRoleName,
      permissions: label === 'cashier' ? { pointOfSale: true } : {},
      isActive: true,
      emailVerified: true,
      comparePassword: jest.fn().mockResolvedValue(true)
    });
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();

    const req = {
      body: { email, password: 'GoodPass!1' },
      cookies: {},
      ip: '127.0.0.1',
      headers: {},
      originalUrl: '/api/auth/login',
      method: 'POST'
    };
    const res = makeRes();
    const next = jest.fn();

    await authController.login(req, res, next);

    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      requiresMfa: true,
      email
    }));
    expect(res.cookie).toHaveBeenCalledWith(
      'mfa_challenge',
      expect.any(String),
      expect.objectContaining({ httpOnly: true, maxAge: 15 * 60 * 1000 })
    );
    expect(res.cookie).not.toHaveBeenCalledWith('token', expect.anything(), expect.anything());
    expect(next).not.toHaveBeenCalled();
  });

  it('does not create an OTP or authenticated session after an incorrect password', async () => {
    User.findOne.mockResolvedValue({
      _id: 'staff-id',
      isActive: true,
      emailVerified: true,
      comparePassword: jest.fn().mockResolvedValue(false)
    });
    const res = makeRes();

    await authController.login(makeReq({
      email: 'staff@example.com',
      password: 'WrongPass!1'
    }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(LoginOtp.create).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('invalidates an existing browser session when valid credentials start a fresh MFA login', async () => {
    getToken.mockReturnValue('existing-session-token');
    User.findOne.mockResolvedValue({
      _id: 'staff-id',
      businessEmail: 'staff@example.com',
      ownerEmailAddress: 'staff@example.com',
      role: 'employee',
      accountType: 'staff',
      isActive: true,
      emailVerified: true,
      comparePassword: jest.fn().mockResolvedValue(true)
    });
    LoginOtp.deleteMany.mockResolvedValue();
    LoginOtp.create.mockResolvedValue();
    const res = makeRes();

    await authController.login(makeReq({
      email: 'staff@example.com',
      password: 'GoodPass!1'
    }), res, jest.fn());

    expect(blacklistToken).toHaveBeenCalledWith('existing-session-token');
    expect(res.clearCookie).toHaveBeenCalledWith('token', expect.objectContaining({ httpOnly: true }));
  });

  it('requires first-time email verification before the global login challenge', async () => {
    User.findOne.mockResolvedValue({
      _id: 'new-staff-id',
      businessEmail: 'new-staff@example.com',
      ownerEmailAddress: 'new-staff@example.com',
      role: 'employee',
      accountType: 'staff',
      isActive: true,
      emailVerified: false,
      comparePassword: jest.fn().mockResolvedValue(true)
    });
    const EmailVerification = require('../models/EmailVerification');
    EmailVerification.findOne.mockResolvedValue(null);
    EmailVerification.deleteMany.mockResolvedValue();
    EmailVerification.create.mockResolvedValue();
    const res = makeRes();

    await authController.login(makeReq({
      email: 'new-staff@example.com',
      password: 'GoodPass!1'
    }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      requiresEmailVerification: true
    }));
    expect(LoginOtp.create).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalledWith('token', expect.anything(), expect.anything());
  });

  it('rejects login OTP resend and verification without a password-backed challenge', async () => {
    const resendRes = makeRes();
    await authController.requestLoginOtp(
      makeReq({ email: 'staff@example.com' }),
      resendRes,
      jest.fn()
    );
    expect(resendRes.status).toHaveBeenCalledWith(401);
    expect(resendRes.json).toHaveBeenCalledWith(expect.objectContaining({ requiresPrimaryLogin: true }));

    const verifyRes = makeRes();
    await authController.verifyLoginOtp(
      makeReq({ email: 'staff@example.com', otp: '123456' }),
      verifyRes,
      jest.fn()
    );
    expect(verifyRes.status).toHaveBeenCalledWith(401);
    expect(verifyRes.cookie).not.toHaveBeenCalledWith('token', expect.anything(), expect.anything());
    expect(LoginOtp.findOne).not.toHaveBeenCalled();
  });

  it('rejects an expired or account-mismatched pending challenge', async () => {
    const expiredRes = makeRes();
    await authController.requestLoginOtp(
      makeReq(
        { email: 'staff@example.com' },
        { mfa_challenge: makeMfaChallenge('staff-id', 'staff@example.com', -1) }
      ),
      expiredRes,
      jest.fn()
    );
    expect(expiredRes.status).toHaveBeenCalledWith(401);

    User.findOne.mockResolvedValue({
      _id: 'different-staff-id',
      isActive: true,
      emailVerified: true
    });
    const mismatchRes = makeRes();
    await authController.requestLoginOtp(
      makeReq(
        { email: 'staff@example.com' },
        { mfa_challenge: makeMfaChallenge('staff-id', 'staff@example.com') }
      ),
      mismatchRes,
      jest.fn()
    );
    expect(mismatchRes.status).toHaveBeenCalledWith(401);
    expect(LoginOtp.create).not.toHaveBeenCalled();
  });

  it('keeps disabled accounts out before issuing any MFA challenge', async () => {
    User.findOne.mockResolvedValue({
      _id: 'disabled-id',
      isActive: false,
      comparePassword: jest.fn()
    });
    const res = makeRes();

    await authController.login(makeReq({
      email: 'disabled@example.com',
      password: 'GoodPass!1'
    }), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid email or password' });
    expect(LoginOtp.create).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('clears both the authenticated and pending-MFA cookies on logout', async () => {
    getToken.mockReturnValue('authenticated-token');
    const req = makeReq({});
    req.user = { id: 'staff-id', role: 'employee' };
    const res = makeRes();

    await authController.logout(req, res);

    expect(blacklistToken).toHaveBeenCalledWith('authenticated-token');
    expect(res.clearCookie).toHaveBeenCalledWith('token', expect.objectContaining({ httpOnly: true }));
    expect(res.clearCookie).toHaveBeenCalledWith('mfa_challenge', expect.objectContaining({ httpOnly: true }));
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
    LoginOtp.findOneAndUpdate.mockImplementation(async (filter, update) => {
      const query = LoginOtp.findOne();
      const record = typeof query?.sort === 'function' ? await query.sort({ createdAt: -1 }) : await query;
      if (!record || record.used || record.attempts >= 5) return null;
      if (update.$inc) record.attempts += update.$inc.attempts;
      if (update.$set) Object.assign(record, update.$set);
      return record;
    });
    jest.useFakeTimers({ doNotFake: ['nextTick'] });
    jest.setSystemTime(NOW);
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
    getToken.mockReturnValue(null);
    blacklistToken.mockResolvedValue();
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
      makeReq(
        { email: 'owner@example.com', otp: '123456' },
        { mfa_challenge: makeMfaChallenge() }
      ),
      res,
      jest.fn()
    );

    expect(record.used).toBe(true);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.any(Object) }));
    const accessTokenCall = res.cookie.mock.calls.find(([name]) => name === 'token');
    const accessToken = jwt.verify(accessTokenCall[1], process.env.JWT_SECRET);
    expect(accessToken).toEqual(expect.objectContaining({
      mfaVerified: true,
      authenticationMethods: ['password', 'email_otp']
    }));
    expect(res.clearCookie).toHaveBeenCalledWith('mfa_challenge', expect.objectContaining({ httpOnly: true }));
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
      makeReq(
        { email: 'owner@example.com', otp: '123456' },
        { mfa_challenge: makeMfaChallenge() }
      ),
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
      makeReq(
        { email: 'owner@example.com', otp: '999999' },
        { mfa_challenge: makeMfaChallenge() }
      ),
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
      makeReq(
        { email: 'owner@example.com' },
        { mfa_challenge: makeMfaChallenge() }
      ),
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
