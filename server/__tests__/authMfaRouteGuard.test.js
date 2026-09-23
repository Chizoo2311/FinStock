jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null), updateOne: jest.fn().mockResolvedValue({}) }));
const jwt = require('jsonwebtoken');

jest.mock('../utils/redisClient', () => ({
  getRedisClient: jest.fn(() => null)
}));

const { authenticateToken } = require('../middleware/auth');

describe('MFA-pending protected-route guard', () => {
  const previousSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = 'mfa-route-guard-test-secret';
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  it('does not accept the pending MFA challenge cookie as application authentication', async () => {
    const pendingChallenge = jwt.sign({
      purpose: 'login_mfa',
      userId: 'staff-id',
      email: 'staff@example.com'
    }, process.env.JWT_SECRET, { expiresIn: '15m' });
    const req = {
      headers: {},
      cookies: { mfa_challenge: pendingChallenge }
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: 'Access token required' });
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects a pending challenge copied into the normal access-token cookie', async () => {
    const pendingChallenge = jwt.sign({
      purpose: 'login_mfa',
      userId: 'staff-id',
      email: 'staff@example.com'
    }, process.env.JWT_SECRET, { expiresIn: '15m' });
    const req = {
      headers: {},
      cookies: { token: pendingChallenge }
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: 'MFA verification required' });
    expect(next).not.toHaveBeenCalled();
  });
});
