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
