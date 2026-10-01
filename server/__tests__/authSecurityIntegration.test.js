// Opt-in, isolated local replica-set tests. Never connects to the application database.
const enabled = process.env.RUN_AUTH_DB_TESTS === '1';
jest.mock('../utils/mailer', () => ({ sendOtpEmail: jest.fn().mockResolvedValue({ messageId: 'test' }) }));
const mongoose = require('mongoose');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const express = require('express');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const User = require('../models/User');
const LoginOtp = require('../models/LoginOtp');
const EmailVerification = require('../models/EmailVerification');
const PasswordReset = require('../models/PasswordReset');
const RegistrationInvite = require('../models/RegistrationInvite');
const RevokedToken = require('../models/RevokedToken');
const AuthThrottle = require('../models/AuthThrottle');
const AuditLog = require('../models/AuditLog');
const { reserveOtpAttempt, consumeOtp, generateOtp } = require('../utils/otpSecurity');
const { authenticateToken, blacklistToken } = require('../middleware/auth');
const authRoutes = require('../routes/auth');
const { sendOtpEmail } = require('../utils/mailer');

(enabled ? describe : describe.skip)('authentication with real isolated MongoDB transactions', () => {
  const databaseName = `finstock_auth_test_${crypto.randomBytes(8).toString('hex')}`;
  const previousEnv = process.env.NODE_ENV;
  const previousSecret = process.env.JWT_SECRET;
  let app;
  let user;
  const email = 'security-test@example.com';
  const password = 'Different!Secure37';
  const accessToken = (version = user.sessionVersion) => jwt.sign({
    id: String(user._id), sessionVersion: version, role: 'admin', mfaVerified: true,
    jti: crypto.randomUUID()
  }, process.env.JWT_SECRET, { expiresIn: '1h' });

  beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName: databaseName, serverSelectionTimeoutMS: 3000 });
    await Promise.all([User, LoginOtp, PasswordReset, EmailVerification, RegistrationInvite, RevokedToken, AuthThrottle, AuditLog].map((Model) => Model.init()));
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/auth', authRoutes);
    app.get('/protected', authenticateToken, (req, res) => res.json({ role: req.user.role }));
    app.use((error, req, res, next) => res.status(error.status || 500).json({ message: error.message }));
  }, 15000);

  beforeEach(async () => {
    await Promise.all([User, LoginOtp, PasswordReset, EmailVerification, RegistrationInvite, RevokedToken, AuthThrottle, AuditLog].map((Model) => Model.deleteMany({})));
    user = await User.create({ ownerEmailAddress: email, businessEmail: email, password, isActive: true, emailVerified: true, role: 'admin' });
    sendOtpEmail.mockClear();
  });

  afterAll(async () => {
    // The generated name is checked before deleting only this test database.
    if (mongoose.connection.name === databaseName && /^finstock_auth_test_[a-f0-9]{16}$/.test(databaseName)) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
    process.env.NODE_ENV = previousEnv;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  test('limits parallel guesses to five and consumes a code only once', async () => {
    const record = await LoginOtp.create({ email, otpHash: await bcrypt.hash(generateOtp(), 4), expiresAt: new Date(Date.now() + 300000) });
    const guesses = await Promise.all(Array.from({ length: 20 }, () => reserveOtpAttempt(LoginOtp, record)));
    expect(guesses.filter(Boolean)).toHaveLength(5);
    const claims = await Promise.all(Array.from({ length: 10 }, () => consumeOtp(LoginOtp, record)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  test('logout persists revocation and fails closed on storage failure', async () => {
    const token = accessToken();
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).post('/auth/logout').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect(await RevokedToken.countDocuments()).toBe(1);
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    const failure = jest.spyOn(RevokedToken, 'updateOne').mockRejectedValueOnce(new Error('Unavailable'));
    await expect(blacklistToken(accessToken())).rejects.toThrow('Unavailable');
    failure.mockRestore();
  });

  test('password change revokes existing sessions and pending MFA challenges', async () => {
    const token = accessToken();
    const pending = jwt.sign({ purpose: 'login_mfa', userId: String(user._id), email, sessionVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '15m' });
    const changed = await request(app).post('/auth/change-password').set('Authorization', `Bearer ${token}`).send({ currentPassword: password, newPassword: 'Changed!Secure38' });
    expect(changed.status).toBe(200);
    expect(changed.body.requiresLogin).toBe(true);
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    expect((await request(app).post('/auth/request-login-otp').set('Cookie', `mfa_challenge=${pending}`).send({ email })).status).toBe(401);
  });

  test('password change rejects a new password identical to the current password with a clear message', async () => {
    const response = await request(app).post('/auth/change-password')
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({ currentPassword: password, newPassword: password });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('New password must be different from your current password.');
    const unchanged = await User.findById(user._id).select('+password +passwordHistory');
    expect(unchanged.sessionVersion).toBe(0);
    expect(unchanged.passwordHistory).toHaveLength(0);
    expect(await unchanged.comparePassword(password)).toBe(true);
  });

  test('password history blocks recent reuse across change and reset', async () => {
    const firstToken = accessToken();
    const firstChange = await request(app).post('/auth/change-password')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ currentPassword: password, newPassword: 'Changed!Secure38' });
    expect(firstChange.status).toBe(200);

    const changedUser = await User.findById(user._id).select('+password +passwordHistory');
    expect(changedUser.passwordHistory).toHaveLength(1);
    expect(changedUser.passwordHistory[0].hash).not.toBe(password);
    expect(await bcrypt.compare(password, changedUser.passwordHistory[0].hash)).toBe(true);

    const secondToken = accessToken(changedUser.sessionVersion);
    const reuseOriginal = await request(app).post('/auth/change-password')
      .set('Authorization', `Bearer ${secondToken}`)
      .send({ currentPassword: 'Changed!Secure38', newPassword: password });
    expect(reuseOriginal.status).toBe(400);
    expect(reuseOriginal.body.message).toMatch(/not used recently/i);

    const resetRecord = await PasswordReset.create({
      email,
      userId: user._id,
      sessionVersion: changedUser.sessionVersion,
      otpHash: 'unused',
      verifiedAt: new Date(),
      expiresAt: new Date(Date.now() + 300000)
    });
    const challenge = jwt.sign({ purpose: 'password_reset', resetId: String(resetRecord._id), email }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const resetReuse = await request(app).post('/auth/reset-password')
      .set('Cookie', `password_reset_challenge=${challenge}`)
      .send({ email, newPassword: password });
    expect(resetReuse.status).toBe(400);
    expect(resetReuse.body.message).toMatch(/not used recently/i);
    expect((await PasswordReset.findById(resetRecord._id)).used).toBe(false);

    const resetNew = await request(app).post('/auth/reset-password')
      .set('Cookie', `password_reset_challenge=${challenge}`)
      .send({ email, newPassword: 'Reset!Secure39' });
    expect(resetNew.status).toBe(200);

    const resetUser = await User.findById(user._id).select('+password +passwordHistory');
    const thirdToken = accessToken(resetUser.sessionVersion);
    const reuseChanged = await request(app).post('/auth/change-password')
      .set('Authorization', `Bearer ${thirdToken}`)
      .send({ currentPassword: 'Reset!Secure39', newPassword: 'Changed!Secure38' });
    expect(reuseChanged.status).toBe(400);
    expect(reuseChanged.body.message).toMatch(/not used recently/i);
  });

  test('concurrent reset deliveries commit once and identical retries return success', async () => {
    const token = accessToken();
    const record = await PasswordReset.create({ email, userId: user._id, sessionVersion: 0, otpHash: 'unused', verifiedAt: new Date(), expiresAt: new Date(Date.now() + 300000) });
    const challenge = jwt.sign({ purpose: 'password_reset', resetId: String(record._id), email }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const reset = (newPassword) => request(app).post('/auth/reset-password').set('Cookie', `password_reset_challenge=${challenge}`).send({ email, newPassword });
    const responses = await Promise.all([reset('Reset!Secure39'), reset('Reset!Secure39')]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const updated = await User.findById(user._id).select('+password');
    expect(updated.sessionVersion).toBe(1);
    expect(await updated.comparePassword('Reset!Secure39')).toBe(true);
    expect(await AuditLog.countDocuments({ action: 'Password Reset', actorId: String(user._id) })).toBe(1);
    expect((await reset('Another!Secure39')).status).toBe(400);
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test('reset rolls back token consumption if the account changed after code issuance', async () => {
    const record = await PasswordReset.create({ email, userId: user._id, sessionVersion: 0, otpHash: 'unused', verifiedAt: new Date(), expiresAt: new Date(Date.now() + 300000) });
    await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
    const challenge = jwt.sign({ purpose: 'password_reset', resetId: String(record._id), email }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const response = await request(app).post('/auth/reset-password').set('Cookie', `password_reset_challenge=${challenge}`).send({ email, newPassword: 'Reset!Secure39' });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect((await PasswordReset.findById(record._id)).used).toBe(false);
    expect(await (await User.findById(user._id).select('+password')).comparePassword(password)).toBe(true);
  });

  test('reset rolls back password and consumption if its audit cannot commit', async () => {
    const record = await PasswordReset.create({ email, userId: user._id, sessionVersion: 0, otpHash: 'unused', verifiedAt: new Date(), expiresAt: new Date(Date.now() + 300000) });
    const challenge = jwt.sign({ purpose: 'password_reset', resetId: String(record._id), email }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const failure = jest.spyOn(AuditLog.prototype, 'save').mockRejectedValueOnce(new Error('Audit unavailable'));
    try {
      const response = await request(app).post('/auth/reset-password').set('Cookie', `password_reset_challenge=${challenge}`).send({ email, newPassword: 'Reset!Secure39' });
      expect(response.status).toBe(503);
      expect((await PasswordReset.findById(record._id)).used).toBe(false);
      const unchanged = await User.findById(user._id).select('+password');
      expect(unchanged.sessionVersion).toBe(0);
      expect(await unchanged.comparePassword(password)).toBe(true);
    } finally { failure.mockRestore(); }
  });

  test('email changes require the current password and invalidate verification and sessions', async () => {
    const token = accessToken();
    const change = (body) => request(app).put('/auth/profile').set('Authorization', `Bearer ${token}`).send(body);
    expect((await change({ ownerEmailAddress: 'new@example.com' })).status).toBe(403);
    expect((await change({ ownerEmailAddress: 'new@example.com', currentPassword: password })).status).toBe(200);
    const updated = await User.findById(user._id).select('+password');
    expect(updated.emailVerified).toBe(false);
    expect(updated.sessionVersion).toBe(1);
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  test.each([{ isActive: false }, { archived: true }, null])('rejects disabled, archived and deleted accounts: %j', async (change) => {
    const token = accessToken();
    if (change) await User.updateOne({ _id: user._id }, { $set: change });
    else await User.deleteOne({ _id: user._id });
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    expect((await request(app).post('/auth/login').send({ email, password })).status).toBe(401);
  });

  test('account throttling survives IP changes and password policy rejects truncation and common passwords', async () => {
    for (let index = 0; index < 10; index += 1) {
      expect((await request(app).post('/auth/login').set('X-Forwarded-For', `192.0.2.${index}`).send({ email, password: 'Wrong!123' })).status).toBe(401);
    }
    expect((await request(app).post('/auth/login').send({ email, password })).status).toBe(429);
    const token = accessToken();
    for (const newPassword of ['Password123!', `Aa1!${'é'.repeat(35)}`]) {
      expect((await request(app).post('/auth/change-password').set('Authorization', `Bearer ${token}`).send({ currentPassword: password, newPassword })).status).toBe(400);
    }
  });

  test('registration consumes its invite atomically, returns no access token and supports retry', async () => {
    const inviteToken = crypto.randomBytes(32).toString('hex');
    await RegistrationInvite.create({ tokenHash: crypto.createHash('sha256').update(inviteToken).digest('hex'), expiresAt: new Date(Date.now() + 300000) });
    const body = { inviteToken, businessName: 'Test Store', businessType: 'Retail', businessAddress: 'Test Address', contactNumber: '09123456789', businessEmail: 'store@example.com', fullName: 'New Owner', ownerContactNumber: '09123456789', ownerEmailAddress: 'newowner@example.com', password, confirmPassword: password };
    const [registered, duplicate] = await Promise.all([request(app).post('/auth/register').send(body), request(app).post('/auth/register').send(body)]);
    expect(duplicate.status).toBe(201);
    expect(duplicate.body).toEqual(registered.body);
    expect(registered.status).toBe(201);
    expect((registered.headers['set-cookie'] || []).every((cookie) => !cookie.startsWith('token=ey'))).toBe(true);
    expect((await User.findOne({ ownerEmailAddress: body.ownerEmailAddress })).emailVerified).toBe(false);
    expect((await request(app).post('/auth/register').send(body)).status).toBe(201);
    expect(await User.countDocuments({ ownerEmailAddress: body.ownerEmailAddress })).toBe(1);
  });

  test('reset OTP is bounded, expires, and can only authorize one browser verification', async () => {
    await request(app).post('/auth/forgot-password').send({ email });
    const otp = sendOtpEmail.mock.calls[0][1];
    const first = await request(app).post('/auth/verify-otp').send({ email, otp });
    expect(first.status).toBe(200);
    expect((await request(app).post('/auth/verify-otp').send({ email, otp })).status).toBe(400);
    await PasswordReset.updateMany({}, { $set: { verifiedAt: null, attempts: 5 } });
    expect((await request(app).post('/auth/verify-otp').send({ email, otp })).status).toBe(429);
    await PasswordReset.updateMany({}, { $set: { attempts: 0, expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).post('/auth/verify-otp').send({ email, otp })).status).toBe(400);
  });

  test('email verification commits consumption and verification together', async () => {
    await User.updateOne({ _id: user._id }, { $set: { emailVerified: false } });
    const token = accessToken();
    expect((await request(app).get('/protected').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    expect((await request(app).post('/auth/request-email-otp').send({ email })).status).toBe(200);
    const otp = sendOtpEmail.mock.calls[0][1];
    expect((await request(app).post('/auth/verify-email-otp').send({ email, otp })).status).toBe(200);
    expect((await User.findById(user._id)).emailVerified).toBe(true);
    expect((await EmailVerification.findOne({ email })).used).toBe(true);
    expect((await request(app).post('/auth/verify-email-otp').send({ email, otp })).status).toBe(400);
  });

  test('rejects business contact email as an unverified recovery alias', async () => {
    await User.updateOne({ _id: user._id }, { $set: { businessEmail: 'contact@example.com' } });
    expect((await request(app).post('/auth/login').send({ email: 'contact@example.com', password })).status).toBe(401);
    expect((await request(app).post('/auth/forgot-password').send({ email: 'contact@example.com' })).status).toBe(200);
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });
});
