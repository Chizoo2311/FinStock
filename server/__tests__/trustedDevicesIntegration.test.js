// Opt-in: only a uniquely named disposable database on the local replica set.
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
jest.mock('../utils/mailer', () => ({ sendOtpEmail: jest.fn().mockResolvedValue({}) }));
jest.mock('../middleware/authThrottle', () => ({ authThrottle: () => (req, res, next) => next() }));
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');
const cookieParser = require('cookie-parser');
const User = require('../models/User');
const LoginOtp = require('../models/LoginOtp');
const TrustedDevice = require('../models/TrustedDevice');
const AuditLog = require('../models/AuditLog');
const RevokedToken = require('../models/RevokedToken');
const PasswordReset = require('../models/PasswordReset');
const trust = require('../utils/trustedDevices');
const { sendOtpEmail } = require('../utils/mailer');

(enabled ? describe : describe.skip)('trusted devices with real transactions', () => {
  const dbName = `finstock_trust_test_${crypto.randomBytes(8).toString('hex')}`;
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api/auth', require('../routes/auth'));
  app.use((error, req, res, next) => res.status(500).json({ message: 'Test request failed' }));
  let user, record, challenge, payload;
  const cookie = (response, name) => response.headers['set-cookie']?.findLast((value) => value.startsWith(`${name}=`))?.split(';')[0];
  const access = (id = user._id) => `token=${jwt.sign({ id: String(id), role: 'admin', sessionVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
  const verify = (body = payload, mfa = challenge) => request(app).post('/api/auth/verify-login-otp').set('Cookie', mfa).set('User-Agent', 'Mozilla Windows Chrome/130').send(body);
  const login = (deviceCookie, password = 'TrustTest!123') => request(app).post('/api/auth/login').set('Cookie', deviceCookie || '').send({ email: user.ownerEmailAddress, password });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'trusted-device-integration-test-secret';
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName) throw new Error('Local replica set required');
    for (const model of [User, LoginOtp, TrustedDevice, AuditLog, RevokedToken, PasswordReset]) await model.init();
  }, 30000);
  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    for (const model of [User, LoginOtp, TrustedDevice, AuditLog, RevokedToken, PasswordReset]) await model.deleteMany({});
    user = await User.create({ ownerEmailAddress: 'trust@example.com', businessEmail: 'trust@example.com', password: 'TrustTest!123', isActive: true, emailVerified: true, role: 'admin' });
    record = await LoginOtp.create({ email: user.ownerEmailAddress, otpHash: await bcrypt.hash('123456', 4), expiresAt: new Date(Date.now() + 300000) });
    challenge = `mfa_challenge=${jwt.sign({ purpose: 'login_mfa', userId: String(user._id), email: user.ownerEmailAddress, sessionVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '15m' })}`;
    payload = { email: user.ownerEmailAddress, otp: '123456', trustDevice: true, requestKey: crypto.randomUUID() };
  });
  afterAll(async () => {
    if (mongoose.connection.name === dbName && /^finstock_trust_test_[a-f0-9]{16}$/.test(dbName)) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  test('verified trust is stored hashed, lasts 30 days, and skips only OTP on later login', async () => {
    const response = await verify();
    expect(response.status).toBe(200);
    expect(new Date(response.body.trustedUntil).getTime() - Date.now()).toBeGreaterThan(trust.TRUST_MS - 5000);
    const browserCookie = cookie(response, trust.COOKIE);
    expect(response.headers['set-cookie'].find((value) => value.startsWith(`${trust.COOKIE}=`))).toMatch(/HttpOnly/);
    expect(response.headers['set-cookie'].find((value) => value.startsWith(`${trust.COOKIE}=`))).toMatch(/Path=\/api\/auth/);
    const device = await TrustedDevice.findOne().select('+tokenHash');
    expect(device.tokenHash).toBe(trust.digest(browserCookie.split('=')[1]));
    expect(device.tokenHash).not.toBe(browserCookie.split('=')[1]);
    const later = await login(browserCookie);
    expect(later.status).toBe(200);
    const decoded = jwt.verify(cookie(later, 'token').split('=')[1], process.env.JWT_SECRET);
    expect(decoded.authenticationMethods).toEqual(['password', 'trusted_device']);
    expect(sendOtpEmail).not.toHaveBeenCalled();
    expect((await TrustedDevice.findOne()).expiresAt).toEqual(device.expiresAt);
    expect(cookie(later, trust.COOKIE)).toBeUndefined();
    expect((await login(browserCookie, 'Wrong!123')).status).toBe(401);
  });

  test('unchecked option issues normal login without trusting a device', async () => {
    const response = await verify({ ...payload, trustDevice: false });
    expect(response.status).toBe(200);
    expect(cookie(response, trust.COOKIE)).toBeUndefined();
    expect(await TrustedDevice.countDocuments()).toBe(0);
    expect((await login()).body.requiresMfa).toBe(true);
  });

  test.each(['missing', 'tampered', 'expired', 'revoked', 'version', 'different account'])('%s device trust requires OTP again', async (kind) => {
    const response = await verify();
    let browserCookie = cookie(response, trust.COOKIE);
    if (kind === 'missing') browserCookie = '';
    if (kind === 'tampered') browserCookie = `${trust.COOKIE}=${'a'.repeat(64)}`;
    if (kind === 'expired') await TrustedDevice.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    if (kind === 'revoked') await TrustedDevice.deleteMany({});
    if (kind === 'version') await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
    if (kind === 'different account') await TrustedDevice.updateMany({}, { userId: new mongoose.Types.ObjectId() });
    const later = await login(browserCookie);
    expect(later.status).toBe(202);
    expect(later.body.requiresMfa).toBe(true);
    expect(sendOtpEmail).toHaveBeenCalledTimes(1);
  });

  test.each(['inactive', 'archived', 'unverified'])('%s account cannot use trusted login', async (kind) => {
    const response = await verify();
    await User.updateOne({ _id: user._id }, kind === 'inactive' ? { isActive: false } : kind === 'archived' ? { archived: true } : { emailVerified: false });
    const later = await login(cookie(response, trust.COOKIE));
    expect([401, 403]).toContain(later.status);
    expect(later.body.user).toBeUndefined();
  });

  test('concurrent duplicate deliveries return one trust record, cookie, expiry and audit', async () => {
    const responses = await Promise.all([verify(), verify()]);
    expect(responses.map((value) => value.status)).toEqual([200, 200]);
    expect(cookie(responses[0], trust.COOKIE)).toEqual(cookie(responses[1], trust.COOKIE));
    expect(responses[0].body.trustedUntil).toEqual(responses[1].body.trustedUntil);
    expect(await TrustedDevice.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'TrustDevice' })).toBe(1);
    expect((await verify({ ...payload, requestKey: crypto.randomUUID() })).status).toBe(400);
  });

  test('audit failure rolls back OTP, user last login and trust; same request can retry', async () => {
    jest.spyOn(AuditLog.prototype, 'save').mockRejectedValueOnce(new Error('Injected audit outage'));
    const failed = await verify();
    expect(failed.status).toBe(503);
    expect(cookie(failed, trust.COOKIE)).toBeUndefined();
    expect((await LoginOtp.findById(record._id)).used).toBe(false);
    expect((await User.findById(user._id)).lastLogin).toBeUndefined();
    expect(await TrustedDevice.countDocuments()).toBe(0);
    expect((await verify()).status).toBe(200);
  });

  test('unavailable transactions never fall back to partial writes', async () => {
    jest.spyOn(mongoose, 'startSession').mockResolvedValueOnce({ withTransaction: async () => { throw new Error('Unavailable'); }, endSession: async () => {} });
    expect((await verify()).status).toBe(503);
    expect((await LoginOtp.findById(record._id)).used).toBe(false);
    expect(await TrustedDevice.countDocuments()).toBe(0);
  });

  test('wrong codes, exhausted guesses and missing password challenge cannot create trust', async () => {
    expect((await verify(payload, '')).status).toBe(401);
    for (let i = 0; i < 5; i++) expect((await verify({ ...payload, otp: '999999' })).status).toBe(400);
    expect((await verify()).status).toBe(429);
    expect(await TrustedDevice.countDocuments()).toBe(0);
  });

  test.each([{ trustDevice: 'true' }, { requestKey: 'short' }, { requestKey: undefined }])('rejects invalid trust payload %j', async (change) => {
    expect((await verify({ ...payload, ...change })).status).toBe(400);
    expect(await TrustedDevice.countDocuments()).toBe(0);
  });

  test('list is private; removal is scoped, audited, idempotent and prevents replay restoration', async () => {
    const verified = await verify();
    const browserCookie = cookie(verified, trust.COOKIE);
    const otherId = new mongoose.Types.ObjectId();
    const other = await TrustedDevice.create({ userId: otherId, label: 'Other browser', tokenHash: 'other', sessionVersion: 0, expiresAt: new Date(Date.now() + trust.TRUST_MS) });
    expect((await request(app).get('/api/auth/trusted-devices')).status).toBe(401);
    const list = await request(app).get('/api/auth/trusted-devices').set('Cookie', `${access()}; ${browserCookie}`);
    expect(list.body.devices).toHaveLength(1);
    expect(list.body.devices[0].current).toBe(true);
    expect(list.body.devices[0].tokenHash).toBeUndefined();
    expect(list.headers['cache-control']).toBe('no-store');
    await request(app).delete(`/api/auth/trusted-devices/${other._id}`).set('Cookie', access());
    expect(await TrustedDevice.findById(other._id)).not.toBeNull();
    const remove = () => request(app).delete(`/api/auth/trusted-devices/${record._id}`).set('Cookie', `${access()}; ${browserCookie}`);
    expect((await remove()).status).toBe(200);
    expect((await remove()).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'RemoveTrustedDevice' })).toBe(1);
    expect((await verify()).status).toBe(409);
    expect(await TrustedDevice.findById(record._id)).toBeNull();
    expect((await login(browserCookie)).body.requiresMfa).toBe(true);
  });

  test('failed removal audit leaves the device trusted for retry', async () => {
    await verify();
    jest.spyOn(AuditLog.prototype, 'save').mockRejectedValueOnce(new Error('Injected audit outage'));
    const removed = await request(app).delete(`/api/auth/trusted-devices/${record._id}`).set('Cookie', access());
    expect(removed.status).toBe(503);
    expect(await TrustedDevice.findById(record._id)).not.toBeNull();
  });

  test('logout keeps trust, while password change invalidates it', async () => {
    const verified = await verify();
    const browserCookie = cookie(verified, trust.COOKIE);
    const logout = await request(app).post('/api/auth/logout').set('Cookie', `${cookie(verified, 'token')}; ${browserCookie}`);
    expect(logout.status).toBe(200);
    expect(cookie(logout, trust.COOKIE)).toBeUndefined();
    expect((await login(browserCookie)).status).toBe(200);
    const changed = await request(app).post('/api/auth/change-password').set('Cookie', access()).send({ currentPassword: 'TrustTest!123', newPassword: 'ChangedTrust!123' });
    expect(changed.status).toBe(200);
    expect((await login(browserCookie, 'ChangedTrust!123')).body.requiresMfa).toBe(true);
  });

  test('password reset invalidates previous device trust', async () => {
    const verified = await verify();
    const reset = await PasswordReset.create({ userId: user._id, email: user.ownerEmailAddress, sessionVersion: 0,
      otpHash: await bcrypt.hash('654321', 4), expiresAt: new Date(Date.now() + 300000), verifiedAt: new Date() });
    const resetCookie = `password_reset_challenge=${jwt.sign({ purpose: 'password_reset', resetId: String(reset._id), email: user.ownerEmailAddress }, process.env.JWT_SECRET, { expiresIn: '5m' })}`;
    const response = await request(app).post('/api/auth/reset-password').set('Cookie', resetCookie)
      .send({ email: user.ownerEmailAddress, newPassword: 'ResetTrust!123' });
    expect(response.status).toBe(200);
    expect((await login(cookie(verified, trust.COOKIE), 'ResetTrust!123')).body.requiresMfa).toBe(true);
  });

  test.each(['expired OTP', 'changed account'])('%s cannot finalize device trust', async (kind) => {
    if (kind === 'expired OTP') await LoginOtp.updateOne({ _id: record._id }, { expiresAt: new Date(Date.now() - 1000) });
    else await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
    const response = await verify();
    expect(response.status).toBe(kind === 'expired OTP' ? 400 : 401);
    expect(await TrustedDevice.countDocuments()).toBe(0);
    expect((await LoginOtp.findById(record._id)).used).toBe(false);
  });

  test('staff can trust and manage only their own device without owner permissions', async () => {
    await User.updateOne({ _id: user._id }, { role: 'employee', accountType: 'staff', ownerId: new mongoose.Types.ObjectId(), permissions: {} });
    const verified = await verify();
    expect(verified.status).toBe(200);
    expect(verified.body.user.permissions.settingsAccountsSecurity).toBe(true);
    const list = await request(app).get('/api/auth/trusted-devices').set('Cookie', cookie(verified, 'token'));
    expect(list.status).toBe(200);
    expect(list.body.devices).toHaveLength(1);
    const removed = await request(app).delete(`/api/auth/trusted-devices/${record._id}`).set('Cookie', cookie(verified, 'token'));
    expect(removed.status).toBe(200);
  });

  test('production trust cookies are Secure and HTTP-only with a fixed expiry', () => {
    const previous = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const res = { cookie: jest.fn() };
      const expiresAt = new Date(Date.now() + trust.TRUST_MS);
      trust.setTrustCookie(res, 'a'.repeat(64), expiresAt);
      expect(res.cookie).toHaveBeenCalledWith(trust.COOKIE, expect.any(String), expect.objectContaining({
        secure: true, httpOnly: true, sameSite: 'lax', path: '/api/auth', expires: expiresAt
      }));
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
