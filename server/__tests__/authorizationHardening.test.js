jest.mock('../models/RevokedToken', () => ({ exists: jest.fn().mockResolvedValue(null) }));
jest.mock('../controllers/userController', () => Object.fromEntries([
  'getAllUsers', 'getArchivedUsers', 'createUser', 'updateUser', 'updateUserStatus',
  'archiveUser', 'restoreUser', 'deleteUser'
].map(key => [key, jest.fn((req, res) => res.json({ ok: true }))])));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const controller = require('../controllers/userController');
const { requirePermission } = require('../middleware/auth');
const { validateInsightRequest, authorizeInsightRequest } = require('../middleware/insightValidation');
const ownerId = '507f1f77bcf86cd799439011';
const staffId = '507f1f77bcf86cd799439012';
const previousSecret = process.env.JWT_SECRET;
const previousNodeEnv = process.env.NODE_ENV;
afterAll(() => {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
  if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousNodeEnv;
});
let app;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'rbac-test-secret';
  app = express();
  app.use(express.json());
  app.use('/users', require('../routes/users'));
});
const token = (payload) => jwt.sign(payload, process.env.JWT_SECRET);
test.each(['employee', 'staff', 'admin', 'owner'])('staff with role %s requires explicit userManagement permission', async role => {
  const res = await request(app).get('/users').auth(token({ id: staffId, ownerId, role }), { type: 'bearer' });
  expect(res.status).toBe(403);
  expect(controller.getAllUsers).not.toHaveBeenCalled();
});

test.each(['employee', 'staff', 'admin', 'owner'])('staff role %s with delegated permission can access users and archive', async role => {
  const auth = token({ id: staffId, ownerId, role, accountType: 'staff', customRoleName: 'Inventory Staff', permissions: { userManagement: true } });
  for (const endpoint of ['/users', '/users/archived']) {
    expect((await request(app).get(endpoint).auth(auth, { type: 'bearer' })).status).toBe(200);
  }
});

test.each(['status', 'archive', 'restore'])('delegated staff can use %s only with permission', async action => {
  for (const allowed of [false, true]) {
    const auth = token({ id: staffId, ownerId, role: 'employee', permissions: { userManagement: allowed } });
    const response = await request(app).patch(`/users/${staffId}/${action}`).auth(auth, { type: 'bearer' }).send({ isActive: true });
    expect(response.status).toBe(allowed ? 200 : 403);
  }
});

test('archive settings permission alone does not grant user administration', async () => {
  const auth = token({ id: staffId, ownerId, role: 'employee', permissions: { settingsArchive: true } });
  expect((await request(app).get('/users/archived').auth(auth, { type: 'bearer' })).status).toBe(403);
});
test('owner can list staff', async () => {
  const res = await request(app).get('/users').auth(token({ id: ownerId, ownerId, role: 'admin' }), { type: 'bearer' });
  expect(res.status).toBe(200);
});
test.each(['admin', 'owner'])('owner cannot promote staff to %s', async role => {
  const res = await request(app).put(`/users/${staffId}`).auth(token({ id: ownerId, ownerId, role: 'admin' }), { type: 'bearer' }).send({ role });
  expect(res.status).toBe(400);
  expect(controller.updateUser).not.toHaveBeenCalled();
});
test.each(['admin', 'owner'])('owner cannot create staff with %s role', async role => {
  const res = await request(app).post('/users').auth(token({ id: ownerId, ownerId, role: 'admin' }), { type: 'bearer' })
    .send({ fullName: 'Staff User', email: 'staff@example.com', role, password: 'Unique!Staff963' });
  expect(res.status).toBe(400);
  expect(controller.createUser).not.toHaveBeenCalled();
});
test('legacy admin staff cannot bypass module permissions', () => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  requirePermission('inventoryReports')({ user: { id: staffId, ownerId, role: 'admin', permissions: {} } }, res, next);
  expect(res.status).toHaveBeenCalledWith(403);
  expect(next).not.toHaveBeenCalled();
});
test.each([
  { type: 'sales', horizon: -1, reportData: [] },
  { type: 'sales', horizon: 9999999, reportData: [] },
  { type: 'other', horizon: 7, reportData: [] },
  { type: 'sales', horizon: 7, reportData: [{ recentDailySales: ['bad'] }] }
])('invalid insights rejected before work: %j', async body => {
  app.post('/insights', validateInsightRequest, (req, res) => res.sendStatus(200));
  expect((await request(app).post('/insights').send(body)).status).toBe(400);
});
test('sales permission cannot generate inventory insights', async () => {
  app.post('/insights', (req, res, next) => {
    req.user = { id: staffId, ownerId, role: 'employee', permissions: { salesReports: true } }; next();
  }, validateInsightRequest, authorizeInsightRequest, (req, res) => res.sendStatus(200));
  expect((await request(app).post('/insights').send({ type: 'inventory', horizon: 7, reportData: [] })).status).toBe(403);
  expect((await request(app).post('/insights').send({ type: 'sales', horizon: '7', reportData: [] })).status).toBe(200);
});
