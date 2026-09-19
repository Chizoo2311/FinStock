/* Report-only isolated probes. No .env, database, mail, or external AI calls.
 * Run: node --experimental-vm-modules docs/qa/2026-09-17/reproduce.cjs
 * REPRODUCED means a defect was observed, not a security test passed.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../../..');
const serverRequire = createRequire(path.join(root, 'server/package.json'));
const clientRequire = createRequire(path.join(root, 'client/package.json'));
const jwt = serverRequire('jsonwebtoken');
const express = serverRequire('express');
const request = serverRequire('supertest');
const results = [];
const owner = '64b000000000000000000001';
const staff = '64b000000000000000000002';
const productId = '64b000000000000000000003';
const secret = 'isolated-qa-fixture-not-a-real-secret';
const env = { NODE_ENV: 'production', JWT_SECRET: secret };
const quiet = { log() {}, info() {}, warn() {}, error() {} };
const notifications = {
  notifyInventoryStateChange: async () => {}, createForAuthorizedUsers: async () => {},
  actorFromRequest: () => ({ actorId: staff, actorName: 'QA Staff' }), formatMoney: String
};
const audit = { safeAuditLog: async () => {}, logAudit: async () => {}, serializeDoc: x => x };
const defaults = {
  '../utils/notifications': notifications, '../utils/auditLog': audit,
  '../utils/suspicious': { logSuspicious() {} }, '../utils/mailer': { sendOtpEmail: async () => {} },
  '../utils/redisClient': { getRedisClient: () => null }
};
function load(relative, mocks = {}, customEnv = {}) {
  const file = path.join(root, relative);
  const localRequire = createRequire(file);
  const dependencies = { ...defaults, ...mocks };
  const module = { exports: {} };
  const sandbox = { module, exports: module.exports, Buffer, URL, console: quiet,
    setTimeout, clearTimeout, process: { env: { ...env, ...customEnv } },
    require: name => Object.hasOwn(dependencies, name) ? dependencies[name] : localRequire(name) };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  return module.exports;
}
function query(value) {
  const q = { then: (a, b) => Promise.resolve(value).then(a, b) };
  for (const method of ['lean', 'sort', 'select', 'session', 'populate', 'limit', 'skip']) q[method] = () => q;
  return q;
}
async function invoke(handler, input = {}) {
  let status = 200, body, error;
  const req = { user: { id: staff, effectiveUserId: owner, fullName: 'QA Staff' }, params: {}, query: {}, body: {}, ...input };
  const res = { status(code) { status = code; return this; }, json(value) { body = value; return this; }, cookie() {}, clearCookie() {} };
  await handler(req, res, value => { error = value; });
  if (error) throw error;
  return { status, body };
}
async function probe(id, title, run) {
  try { results.push({ id, title, status: 'REPRODUCED', evidence: await run() }); }
  catch (error) { results.push({ id, title, status: 'PROBE_FAILED', error: error.message }); process.exitCode = 1; }
}
function authFor(userDocument) {
  return load('server/middleware/auth.js', { '../models/User': {
    findById: () => query(userDocument), findByIdAndUpdate: async () => {}
  } });
}
function appFor(router, user) {
  const app = express(); app.use(express.json());
  if (user) app.use((req, res, next) => { req.user = user; next(); });
  app.use(router); return app;
}
async function main() {
  await probe('SEC-01', 'Staff response and audit serialization retain password hashes', async () => {
    const marker = 'SYNTHETIC_PASSWORD_HASH';
    const controller = load('server/controllers/userController.js', {
      '../models/User': { findById: () => query({ _id: owner }), find: () => query([{ _id: staff, password: marker, permissions: {} }]) },
      './authController': { normalizeRole: x => x }
    });
    const response = await invoke(controller.getAllUsers);
    assert.equal(response.body.users[0].password, marker);
    let stored;
    const auditUtil = load('server/utils/auditLog.js', { '../models/AuditLog': class {
      constructor(value) { stored = value; } async save() {}
    } });
    await auditUtil.logAudit({ ownerId: owner, entity: 'User', action: 'Create', details: { user: { password: marker } } });
    assert.ok(stored.details.includes(marker));
    return { responseContainsPassword: true, auditContainsPassword: true, realCredentialsUsed: false };
  });
  await probe('SEC-02', 'Revoked permission remains usable through old JWT', async () => {
    const auth = authFor({ isActive: true, archived: false, permissions: { paymentsCash: false }, role: 'employee' });
    const app = express();
    app.get('/', auth.authenticateToken, auth.requirePermission('paymentsCash'), (req, res) => res.json({ permitted: true }));
    const token = jwt.sign({ id: staff, ownerId: owner, role: 'employee', permissions: { paymentsCash: true } }, secret, { expiresIn: '7d' });
    const response = await request(app).get('/').set('Authorization', `Bearer ${token}`);
    assert.equal(response.status, 200);
    return { databasePermission: false, oldTokenPermission: true, status: response.status, middlewareMode: 'production' };
  });
  await probe('SEC-03', 'Password change does not invalidate an existing access token', async () => {
    const user = { isActive: true, archived: false, password: 'old-fixture', comparePassword: async () => true, save: async () => {} };
    const auth = authFor(user);
    let blacklists = 0;
    const controller = load('server/controllers/authController.js', {
      '../models/User': { findById: async () => user },
      '../middleware/auth': { blacklistToken: async () => { blacklists++; }, getToken: () => null }
    });
    const token = jwt.sign({ id: staff, ownerId: owner, role: 'employee' }, secret, { expiresIn: '7d' });
    const changed = await invoke(controller.changePassword, { body: { currentPassword: 'old-fixture', newPassword: 'new-fixture' } });
    const app = express(); app.get('/', auth.authenticateToken, (req, res) => res.json({ authenticated: true }));
    const response = await request(app).get('/').set('Authorization', `Bearer ${token}`);
    assert.equal(changed.status, 200); assert.equal(response.status, 200); assert.equal(blacklists, 0);
    return { passwordChanged: user.password === 'new-fixture', oldTokenStatus: response.status, blacklistCalls: blacklists };
  });
  await probe('SEC-04', 'Anonymous insight generation reaches AI adapter', async () => {
    let calls = 0;
    const router = load('server/routes/insights.js', {
      '@google/generative-ai': { SchemaType: {}, GoogleGenerativeAI: class { getGenerativeModel() { return {
        generateContent: async () => { calls++; return { response: { text: () => JSON.stringify({ items: [], summary: 'fixture' }) } }; }
      }; } } }
    }, { GEMINI_API_KEY: 'fixture-not-real', NODE_ENV: 'development' });
    const response = await request(appFor(router)).post('/generate').send({ horizon: 7, type: 'sales', reportData: [] });
    assert.equal(response.status, 200); assert.equal(calls, 1);
    return { authenticated: false, status: response.status, mockedAiCalls: calls, externalCalls: 0, excludesGlobalCsrfAndRateLimit: true };
  });
  await probe('FUN-01', 'Vercel insight generation performs zero AI calls', async () => {
    let calls = 0;
    const router = load('server/routes/insights.js', {
      '@google/generative-ai': { SchemaType: {}, GoogleGenerativeAI: class { getGenerativeModel() { return {
        generateContent: async () => { calls++; return { response: { text: () => '{"items":[]}' } }; }
      }; } } }
    }, { GEMINI_API_KEY: 'fixture-not-real', VERCEL: '1' });
    const response = await request(appFor(router)).post('/generate').send({ horizon: 7, type: 'sales', reportData: [] });
    assert.equal(calls, 0); assert.equal(response.body.source, 'local-fallback');
    return { mockedAiCalls: calls, status: response.status, source: response.body.source };
  });
  await probe('DATA-01', 'Product edit writes stock without movement or transaction', async () => {
    let saved = 0;
    const product = { _id: productId, stock: 10, sku: 'QA', status: 'Low Stock',
      async save(options) { assert.equal(options, undefined); saved++; return this; }, toObject() { return { stock: this.stock }; } };
    const controller = load('server/controllers/productController.js', { '../models/Product': { findOne: async () => product } });
    const response = await invoke(controller.updateProduct, { params: { id: productId }, body: { stock: 999.9 } });
    assert.equal(response.status, 200); assert.equal(product.stock, 999); assert.equal(saved, 1);
    return { beforeStock: 10, submittedStock: 999.9, savedStock: product.stock, sessionPassed: false, stockMovementDependency: false };
  });
  await probe('DATA-02', 'Purchase order update accepts fabricated total and cancellation of received order', async () => {
    let written, filter, options;
    const controller = load('server/controllers/procurementController.js', { '../models/PurchaseOrder': {
      findOneAndUpdate: (f, update, opts) => { filter = f; written = update.$set; options = opts; return query({ _id: productId, ...written }); }
    } });
    const router = load('server/routes/procurement.js', {
      '../middleware/auth': { authenticateToken: (req, res, next) => next(), requirePermission: () => (req, res, next) => next() },
      '../controllers/procurementController': controller
    });
    const response = await request(appFor(router, { id: staff, effectiveUserId: owner })).patch(`/purchase-orders/${productId}`)
      .send({ total: 0, items: 999, status: 'Cancelled' });
    assert.equal(response.status, 200); assert.equal(written.total, 0); assert.equal(written.items, 999);
    assert.equal(filter.status, undefined); assert.equal(options.runValidators, undefined);
    return { status: response.status, written, currentStatusChecked: false, currentOrderRead: false };
  });
  await probe('DATA-03', 'Receiving date validation blocks replay before idempotency lookup', async () => {
    let lookup = 0;
    const controller = load('server/controllers/procurementController.js', { '../models/Receiving': {
      findOne: () => { lookup++; return query({ _id: productId, clientRequestId: 'qa-previous-receipt' }); }
    } });
    const response = await invoke(controller.createReceiving, { body: {
      poNumber: 'QA-PO', receivedDate: '2000-01-01', receivedBy: 'QA Staff', receivedItems: [], clientRequestId: 'qa-previous-receipt'
    } });
    assert.equal(response.status, 400); assert.equal(lookup, 0);
    return { status: response.status, message: response.body.message, duplicateLookupCalls: lookup };
  });
  await probe('DATA-04', 'Archived purchase order can still be received', async () => {
    let stockWrites = 0, movementWrites = 0;
    const po = { _id: productId, poNumber: 'QA-PO', supplier: 'QA', status: 'Pending', archived: true,
      itemDetails: [{ productId, productName: 'QA Product', quantity: 1 }], save: async () => {} };
    const product = { _id: productId, stock: 0, status: 'Out of Stock', save: async () => { stockWrites++; } };
    const realMongoose = serverRequire('mongoose');
    const controller = load('server/controllers/procurementController.js', {
      mongoose: { Types: realMongoose.Types, startSession: async () => ({ withTransaction: async fn => fn(), endSession() {} }) },
      '../models/PurchaseOrder': { findOne: () => query(po) }, '../models/Product': { findOne: () => query(product) },
      '../models/Receiving': { aggregate: () => query([]), create: async rows => rows.map(row => ({ _id: staff, ...row })) },
      '../models/StockMovement': { insertMany: async rows => { movementWrites += rows.length; } }
    });
    const response = await invoke(controller.createReceiving, { body: {
      poNumber: 'QA-PO', receivedDate: new Date().toISOString(), receivedBy: 'QA Staff', receivedItems: [{ productId, receivedQty: 1 }]
    } });
    assert.equal(response.status, 201); assert.equal(stockWrites, 1); assert.equal(movementWrites, 1);
    return { archived: true, status: response.status, simulatedStock: product.stock, stockWrites, movementWrites };
  });
  await probe('DATA-05', 'Opening cash reports success when compatibility balance write fails; retry conflicts', async () => {
    let opening = null, legacyFailures = 0;
    const controller = load('server/controllers/cashController.js', {
      '../models/CashOpeningBalance': { findOne: () => query(opening), create: async value => (opening = { _id: productId, ...value }) },
      '../models/CashBalance': { findOneAndUpdate: async () => { legacyFailures++; throw new Error('injected write failure'); } }
    });
    const input = { body: { openingAmount: 100 } };
    const first = await invoke(controller.setOpeningCash, input);
    const second = await invoke(controller.setOpeningCash, input);
    assert.equal(first.status, 201); assert.equal(second.status, 409); assert.equal(legacyFailures, 1);
    return { firstStatus: first.status, openingCommittedInFixture: true, compatibilityWriteFailed: true, retryStatus: second.status };
  });
  await probe('FUN-02', 'Inventory-only staff cannot load products required by their screen', async () => {
    const auth = authFor({ isActive: true, archived: false });
    const controller = new Proxy({}, { get: () => (req, res) => res.json({ products: [] }) });
    const router = load('server/routes/products.js', { '../middleware/auth': auth, '../controllers/productController': controller });
    const token = jwt.sign({ id: staff, ownerId: owner, role: 'employee', permissions: { inventoryStatus: true, stockManagement: true } }, secret);
    const response = await request(appFor(router)).get('/').set('Authorization', `Bearer ${token}`);
    assert.equal(response.status, 403);
    return { permissions: ['inventoryStatus', 'stockManagement'], productListStatus: response.status };
  });
  await probe('SEC-05', 'Local logout blacklist is lost with a fresh server instance', async () => {
    const first = authFor({ isActive: true, archived: false });
    const second = authFor({ isActive: true, archived: false });
    const token = jwt.sign({ id: staff, role: 'employee', ownerId: owner }, secret, { expiresIn: '7d' });
    await first.blacklistToken(token);
    const statuses = [];
    for (const auth of [first, second]) {
      const app = express(); app.get('/', auth.authenticateToken, (req, res) => res.json({ ok: true }));
      statuses.push((await request(app).get('/').set('Authorization', `Bearer ${token}`)).status);
    }
    assert.deepEqual(statuses, [401, 200]);
    return { redisAvailable: false, sameInstanceStatus: statuses[0], freshInstanceStatus: statuses[1] };
  });
  await probe('OFF-01', 'Shared offline catalog crosses business scopes', async () => {
    const { IDBFactory } = clientRequire('fake-indexeddb');
    const locks = new Map();
    const navigator = { onLine: true, locks: { request: (key, fn) => {
      const next = (locks.get(key) || Promise.resolve()).then(fn); locks.set(key, next.catch(() => {})); return next;
    } } };
    const context = vm.createContext({ indexedDB: new IDBFactory(), navigator, window: new EventTarget(), Event, console: quiet });
    const source = relative => new vm.SourceTextModule(fs.readFileSync(path.join(root, relative), 'utf8'), { context });
    const module = source('client/src/services/offlinePos.js');
    await module.link(async name => {
      if (name.includes('errorMessages')) return source('client/src/utils/errorMessages.js');
      if (name.includes('salePricing')) return source('client/src/utils/salePricing.js');
      return new vm.SyntheticModule(['salesAPI', 'systemAPI'], function () {
        this.setExport('salesAPI', { offlineCatalog: async () => ({ products: [{ _id: productId, name: 'Business A private catalog', stock: 1, price: 10 }],
          token: 'business-A-fixture-token', issuedAt: Date.now() - 1000, validUntil: Date.now() + 100000 }) });
        this.setExport('systemAPI', {});
      }, { context });
    });
    await module.evaluate(); const pos = module.namespace;
    const scopeA = pos.offlineScope({ id: owner, ownerId: owner });
    const scopeB = pos.offlineScope({ id: staff, ownerId: staff });
    await pos.preparePos(scopeA); navigator.onLine = false;
    const stateB = await pos.readPos(scopeB);
    assert.equal(stateB.catalog.token, 'business-A-fixture-token');
    await pos.saveOfflineSale(scopeB, { clientRequestId: 'qa-business-b', items: [{ productId, quantity: 1 }] },
      { total: 11.2, items: [{ product: productId, price: 10 }] });
    assert.equal((await pos.readPos(scopeB)).sales.length, 1);
    return { distinctBusinessScopes: true, businessBInheritedCatalogA: true, businessBLocalSaleAccepted: true, serverSyncNotExecuted: true };
  });
  await probe('SEC-07', 'CSV export preserves a formula prefix', async () => {
    const observed = [];
    for (const relative of ['client/src/pages/owner/Sales/SalesReport.jsx', 'client/src/pages/owner/Inventory/Inventory&Reports.jsx']) {
      const source = fs.readFileSync(path.join(root, relative), 'utf8');
      const match = source.match(/const toCsvSafe = \(value\) => \{[\s\S]*?\n  \};/);
      assert.ok(match, 'CSV helper must still exist');
      const encode = vm.runInNewContext(`${match[0]}\ntoCsvSafe;`);
      const output = encode('=1+1');
      assert.equal(output, '=1+1'); observed.push({ file: relative, encodedHarmlessFormula: output });
    }
    return { observed, spreadsheetExecutionTested: false };
  });
  await probe('DATA-06', 'Settings write failure leaves User company data changed', async () => {
    const user = { businessName: 'Before' };
    let userWrites = 0;
    const controller = load('server/controllers/settingsController.js', {
      '../models/User': { findById: () => query(user), findByIdAndUpdate: async (id, update) => { Object.assign(user, update.$set); userWrites++; } },
      '../models/Settings': { findOne: () => query(null), findOneAndUpdate: () => { throw new Error('injected settings write failure'); } }
    });
    await assert.rejects(invoke(controller.updateSettings, { body: { company: { businessName: 'After' } } }), /injected settings write failure/);
    assert.equal(user.businessName, 'After'); assert.equal(userWrites, 1);
    return { responseWouldBeError: true, userBusinessNameAfterFailure: user.businessName, settingsWriteFailed: true, userWrites };
  });
  await probe('DATA-07', 'Nontransactional sale persists after movement failure and retry reports success', async () => {
    let stock = 10, persistedSale = null, movementCalls = 0;
    class SaleFixture {
      constructor(data) { Object.assign(this, data); this._id = productId; this.$locals = {}; }
      async save() { persistedSale = this; return this; }
      static findOne() { return query(persistedSale); }
    }
    const product = () => ({ _id: productId, name: 'QA Product', sku: 'QA', price: 10, stock, status: 'Low Stock', save: async () => {} });
    const controller = load('server/controllers/salesController.js', {
      mongoose: { startSession: async () => ({ withTransaction: async () => { throw Object.assign(new Error('Transactions are not supported'), { code: 20 }); }, endSession() {} }) },
      '../models/Sale': SaleFixture,
      '../models/Product': { find: () => query([product()]), findOne: () => query(product()), updateOne: async (filter, update) => { stock += update.$inc.stock; return { matchedCount: 1 }; } },
      '../models/StockMovement': { insertMany: async () => { movementCalls++; throw new Error('injected movement write failure'); } }
    });
    const input = { body: { clientRequestId: 'qa-fallback-sale', items: [{ productId, quantity: 2 }], taxRate: 0.12, deliveryFee: 0, amountTendered: 100 } };
    const first = await invoke(controller.completeSale, input);
    const second = await invoke(controller.completeSale, input);
    assert.equal(first.status, 500); assert.ok(persistedSale); assert.equal(stock, 10); assert.equal(second.status, 200);
    assert.equal(second.body.duplicate, true); assert.equal(movementCalls, 1);
    return { firstStatus: first.status, simulatedSalePersists: true, stockAfterFailure: stock, movementRecords: 0,
      retryStatus: second.status, retrySuccess: second.body.success, transactionRequirementExplicitlyEnabled: false };
  });
  const output = { generatedAt: new Date().toISOString(), mode: 'isolated real-code probes with mocked persistence/network',
    databaseConnected: false, productionMutations: false, results };
  fs.writeFileSync(path.join(__dirname, 'probe-results.json'), JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify(output, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
