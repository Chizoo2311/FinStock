const enabled = Boolean(process.env.TEST_ACTIVE_SESSIONS_URI);
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const express = require('express');
const request = require('supertest');
const ActiveSession = require('../models/ActiveSession');
const RevokedToken = require('../models/RevokedToken');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const TrustedDevice = require('../models/TrustedDevice');
const { authenticateToken } = require('../middleware/auth');
const controller = require('../controllers/activeSessionController');
const { digest } = require('../utils/activeSessions');
(enabled ? describe : describe.skip)('active sessions on isolated replica-set database', () => {
  let oldEnv, oldSecret, owner, outsider, one, two, other;
  const app = express();
  app.get('/sessions', authenticateToken, controller.list);
  app.delete('/sessions/:id', authenticateToken, controller.revoke);
  app.get('/private', authenticateToken, (req, res) => res.json({ ok: true }));
  const token = id => jwt.sign({ id: String(id), sessionVersion: 0, loginSessionVersion: 0, jti: new mongoose.Types.ObjectId().toString() }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const get = t => request(app).get('/sessions').set('Authorization', 'Bearer ' + t).set('User-Agent', 'Mozilla/5.0 Chrome/120 Windows');
  const remove = (t, id) => request(app).delete('/sessions/' + id).set('Authorization', 'Bearer ' + t);
  beforeAll(async () => {
    oldEnv = process.env.NODE_ENV; oldSecret = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'development'; process.env.JWT_SECRET = 'session-integration-only-secret';
    await mongoose.connect(process.env.TEST_ACTIVE_SESSIONS_URI, { dbName: 'finstock_sessions_test_' + Date.now() });
    await Promise.all([ActiveSession.init(), RevokedToken.init(), User.init(), AuditLog.init(), TrustedDevice.init()]);
  });
  afterAll(async () => {
    if (/^finstock_sessions_test_\d+$/.test(mongoose.connection.name)) await mongoose.connection.dropDatabase();
    await mongoose.disconnect(); process.env.NODE_ENV = oldEnv;
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  });
  beforeEach(async () => {
    await Promise.all([ActiveSession.deleteMany({}), RevokedToken.deleteMany({}), User.deleteMany({}), AuditLog.deleteMany({}), TrustedDevice.deleteMany({})]);
    owner = new mongoose.Types.ObjectId(); outsider = new mongoose.Types.ObjectId();
    await User.collection.insertMany([owner, outsider].map(_id => ({ _id, businessEmail: `${_id}@example.test`, ownerEmailAddress: `${_id}@example.test`, fullName: 'Test', role: 'admin', isActive: true, emailVerified: true, sessionVersion: 0, loginSessionVersion: 0 })));
    one = token(owner); two = token(owner); other = token(outsider);
  });
  test('tracks browsers, marks current, hides token digests and other accounts', async () => {
    await get(one); await get(two); await get(other);
    const res = await get(one);
    expect(res.status).toBe(200); expect(res.body.sessions).toHaveLength(2);
    expect(res.body.sessions.filter(s => s.current)).toHaveLength(1);
    expect(res.body.sessions.every(s => !s.digest && !s.token)).toBe(true);
  });
  test('individual sign-out revokes authentication and is owner scoped', async () => {
    await get(one); const list = await get(two); const target = list.body.sessions.find(s => s.current).id;
    await remove(other, target);
    expect((await get(two)).status).toBe(200);
    expect((await remove(one, target)).status).toBe(200);
    expect((await get(two)).status).toBe(401);
    expect((await get(one)).status).toBe(200);
    expect((await remove(one, target)).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'SignOutSession' })).toBe(1);
  });
  test('sign out all invalidates recorded and unrecorded tokens but preserves trust', async () => {
    await TrustedDevice.create({ userId: owner, tokenHash: digest('trust'), sessionVersion: 0, label: 'Test browser', expiresAt: new Date(Date.now() + 60000) });
    await get(one);
    const res = await remove(one, 'all'); expect(res.status).toBe(200); expect(res.body.signedOutCurrent).toBe(true);
    expect((await get(one)).status).toBe(401); expect((await get(two)).status).toBe(401);
    expect((await get(other)).status).toBe(200);
    expect(await TrustedDevice.countDocuments({ userId: owner })).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'SignOutAllSessions' })).toBe(1);
  });
  test('current session sign-out clears cookie', async () => {
    const list = await get(one); const res = await remove(one, list.body.sessions[0].id);
    expect(res.body.signedOutCurrent).toBe(true); expect(res.headers['set-cookie'][0]).toContain('token=;');
  });
  test('audit failure rolls back session deletion and token revocation', async () => {
    await get(one); const rows = await get(two); const target = rows.body.sessions.find(row => row.current).id;
    const spy = jest.spyOn(AuditLog.prototype, 'save').mockRejectedValueOnce(new Error('audit unavailable'));
    const result = await remove(one, target); spy.mockRestore();
    expect(result.status).toBe(503);
    expect(await ActiveSession.exists({ _id: target })).toBeTruthy();
    expect(await RevokedToken.exists({ digest: digest(two) })).toBeNull();
    expect((await get(two)).status).toBe(200);
  });
  test('expired and revoked credentials cannot become active again', async () => {
    const expired = jwt.sign({ id: String(owner), sessionVersion: 0 }, process.env.JWT_SECRET, { expiresIn: -1 });
    expect((await get(expired)).status).toBe(403);
    await RevokedToken.create({ digest: digest(one), expiresAt: new Date(Date.now() + 60000) });
    expect((await get(one)).status).toBe(401); expect(await ActiveSession.countDocuments()).toBe(0);
  });
});
