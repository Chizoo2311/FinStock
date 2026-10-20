// Uses only a uniquely named disposable database on the local replica set.
const enabled = process.env.RUN_FUNCTIONAL_DB_TESTS === '1';
jest.mock('../utils/suspicious', () => ({ logSuspicious: jest.fn() }));
jest.mock('../utils/notifications', () => ({
  actorFromRequest: (req) => ({ actorId: req.user.id, actorName: 'QA Owner' }),
  createForAuthorizedUsers: jest.fn().mockResolvedValue(null),
  notifyInventoryStateChange: jest.fn().mockResolvedValue(null),
  formatMoney: (value) => String(value)
}));
const mongoose = require('mongoose');
const crypto = require('crypto');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const PurchaseOrder = require('../models/PurchaseOrder');
const Receiving = require('../models/Receiving');
const StockMovement = require('../models/StockMovement');
const SupplierPayment = require('../models/SupplierPayment');
const CashAdjustment = require('../models/CashAdjustment');
const CashOpeningBalance = require('../models/CashOpeningBalance');
const CashReconciliation = require('../models/CashReconciliation');
const CashBalance = require('../models/CashBalance');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/Settings');
const User = require('../models/User');
const Sale = require('../models/Sale');
const ExchangeSettlement = require('../models/ExchangeSettlement');
const Notification = require('../models/Notification');
const NotificationRetry = require('../models/NotificationRetry');
const procurement = require('../controllers/procurementController');
const payments = require('../controllers/supplierPaymentController');
const cash = require('../controllers/cashController');
const settings = require('../controllers/settingsController');
const products = require('../controllers/productController');
const sales = require('../controllers/salesController');
const { getBusinessDateKey } = require('../utils/businessTime');

(enabled ? describe : describe.skip)('functional integrity with real MongoDB transactions', () => {
  const dbName = `finstock_functional_test_${crypto.randomBytes(8).toString('hex')}`;
  const models = [Product, Supplier, PurchaseOrder, Receiving, StockMovement, SupplierPayment, CashAdjustment, CashOpeningBalance, CashReconciliation, CashBalance, AuditLog, Settings, User, Sale, ExchangeSettlement, Notification, NotificationRetry];
  let owner;
  let supplier;
  let product;
  const req = (body = {}, id, ownerId = String(owner._id)) => ({
    body, params: { id: id ? String(id) : undefined }, query: {}, headers: {},
    user: { id: ownerId, effectiveUserId: ownerId, role: 'admin', fullName: 'QA Owner', email: 'qa@example.com' }
  });
  const invoke = async (handler, request) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, res, (error) => { res.error = error; });
    return res;
  };
  const orderBody = () => ({ supplier: supplier.company, supplierId: String(supplier._id), clientRequestId: crypto.randomUUID(), itemDetails: [{ productId: String(product._id), quantity: 4, unitCost: 1 }] });
  const createOrder = async () => {
    const result = await invoke(procurement.createPurchaseOrder, req(orderBody()));
    expect(result.error).toBeUndefined();
    expect(result.statusCode).toBe(201);
    return result.body.purchaseOrder;
  };
  const openCash = async () => {
    const result = await invoke(cash.setOpeningCash, req({ openingAmount: 1000, clientRequestId: crypto.randomUUID() }));
    expect(result.error).toBeUndefined();
    expect(result.statusCode).toBe(201);
    return result;
  };
  const receiptBody = (order, quantity = 1) => ({ clientRequestId: crypto.randomUUID(), poNumber: order.poNumber, receivedDate: new Date().toISOString(), receivedBy: 'QA Owner', receivedItems: [{ productId: String(product._id), receivedQty: quantity }] });
  test('backdated receiving enforces creation boundary and replays without duplicate stock', async () => {
    const order = await createOrder();
    const createdAt = new Date(Date.now() - 3 * 86400000);
    await PurchaseOrder.collection.updateOne({ _id: order._id }, { $set: { createdAt } });
    const rejected = await invoke(procurement.createReceiving, req({ ...receiptBody(order), receivedDate: new Date(createdAt.getTime() - 1).toISOString() }));
    expect(rejected.statusCode).toBe(400);
    expect(await Receiving.countDocuments({})).toBe(0);
    expect(await StockMovement.countDocuments({})).toBe(0);
    expect((await Product.findById(product._id)).stock).toBe(10);
    const receivedDate = new Date(Date.now() - 86400000).toISOString();
    const body = { ...receiptBody(order), receivedDate };
    const accepted = await invoke(procurement.createReceiving, req(body));
    expect(accepted.error).toBeUndefined();
    expect(accepted.statusCode).toBe(201);
    expect(new Date(accepted.body.receiving.receivedDate).toISOString()).toBe(receivedDate);
    expect((await StockMovement.findOne({ reference: order.poNumber })).date.toISOString()).toBe(receivedDate);
    const replay = await invoke(procurement.createReceiving, req(body));
    expect(replay.body.duplicate).toBe(true);
    expect(await Receiving.countDocuments({})).toBe(1);
    expect((await Product.findById(product._id)).stock).toBe(11);
  });
  const rejectAudit = () => jest.spyOn(AuditLog.prototype, 'save').mockRejectedValueOnce(new Error('Injected audit failure'));

  test('archive deletion retains stock/history, replays safely and blocks restoration', async () => {
    const { deleteArchivedRecord } = require('../controllers/archiveController');
    await Product.updateOne({ _id: product._id }, { archived: true, archivedBy: 'qa@example.com' });
    const request = req({}, product._id);
    request.params.type = 'product';
    const result = await invoke(deleteArchivedRecord, request);
    expect(result.statusCode).toBe(200);
    const retained = await Product.findById(product._id);
    expect(retained.stock).toBe(10);
    expect(retained.archiveDeletedAt).toBeTruthy();
    expect((await invoke(products.getArchivedProducts, req())).body.products).toEqual([]);
    expect((await invoke(products.restoreProduct, req({}, product._id))).statusCode).toBe(404);
    expect((await invoke(deleteArchivedRecord, request)).statusCode).toBe(200);
    expect(await AuditLog.countDocuments({ entity: 'Product', action: 'Delete' })).toBe(1);
  });

  test('archive deletion rolls back when its audit cannot commit', async () => {
    const { deleteArchivedRecord } = require('../controllers/archiveController');
    await Product.updateOne({ _id: product._id }, { archived: true });
    const request = req({}, product._id);
    request.params.type = 'product';
    rejectAudit();
    expect((await invoke(deleteArchivedRecord, request)).statusCode).toBe(503);
    expect((await Product.findById(product._id)).archiveDeletedAt).toBeNull();
    expect(await AuditLog.countDocuments({ entity: 'Product', action: 'Delete' })).toBe(0);
  });

  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/?directConnection=true', { dbName, serverSelectionTimeoutMS: 3000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName) throw new Error('Local replica set required');
    for (const model of models) await model.init();
  }, 30000);
  beforeEach(async () => {
    jest.restoreAllMocks();
    for (const model of models) await model.deleteMany({});
    owner = await User.create({ password: 'Qa!Different123', businessName: 'Before', businessEmail: 'qa@example.com', ownerEmailAddress: 'qa@example.com' });
    supplier = await Supplier.create({ userId: owner._id, company: 'QA Supply', contactPerson: 'QA Person', phone: '+639171234567', email: 'supplier@example.com' });
    product = await Product.create({ userId: owner._id, name: 'QA Product', sku: 'QA-001', cost: 20, price: 30, stock: 10, suppliers: [{ supplierId: supplier._id, name: supplier.company, cost: 25 }] });
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    if (mongoose.connection.name === dbName && dbName.startsWith('finstock_functional_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  test('PO uses supplier price snapshot and ignores forged reference, costs and totals', async () => {
    const body = { ...orderBody(), total: 1, items: 999, poNumber: 'FORGED' };
    const result = await invoke(procurement.createPurchaseOrder, req(body));
    expect(result.error).toBeUndefined();
    expect(result.body.purchaseOrder.total).toBe(100);
    expect(result.body.purchaseOrder.items).toBe(4);
    expect(result.body.purchaseOrder.itemDetails[0].unitCost).toBe(25);
    expect(result.body.purchaseOrder.poNumber).not.toBe('FORGED');
    expect(result.body.purchaseOrder.poNumber).toMatch(/^PO-\d{4}-\d{4}$/);
    const replay = await invoke(procurement.createPurchaseOrder, req(body));
    expect(replay.body.duplicate).toBe(true);
    expect(await PurchaseOrder.countDocuments()).toBe(1);
  });
  // Add Product no longer asks for a cost per supplier (it saves 0), so a supplier link without its own cost
  // uses the product's catalog cost, never the selling price or another product's cost.
  test('zero supplier cost uses the product catalog cost', async () => {
    await Product.updateOne({ _id: product._id }, { $set: { 'suppliers.0.cost': 0 } });
    const result = await invoke(procurement.createPurchaseOrder, req(orderBody()));
    expect(result.statusCode).toBe(201);
    expect(result.body.purchaseOrder.itemDetails[0].unitCost).toBe(20);
  });
  test('a product with no positive cost anywhere cannot be ordered', async () => {
    await Product.updateOne({ _id: product._id }, { $set: { 'suppliers.0.cost': 0, cost: 0 } });
    expect((await invoke(procurement.createPurchaseOrder, req(orderBody()))).statusCode).toBe(400);
    expect(await PurchaseOrder.countDocuments()).toBe(0);
  });
  test.each(['Pay Now', 'Pay Upon Receiving'])('%s preserves procurement and creates cash only on payment', async paymentArrangement => {
    await openCash();
    const body = { ...orderBody(), paymentArrangement };
    const result = await invoke(procurement.createPurchaseOrder, req(body));
    expect(result.error).toBeUndefined();
    expect(result.statusCode).toBe(201);
    const paid = paymentArrangement === 'Pay Now';
    expect(result.body.purchaseOrder.status).toBe('Pending');
    expect(result.body.purchaseOrder.paymentStatus).toBe(paid ? 'Paid' : 'Unpaid');
    expect(await SupplierPayment.countDocuments()).toBe(paid ? 1 : 0);
    expect(await CashAdjustment.countDocuments()).toBe(0);
    expect((await Product.findById(product._id)).stock).toBe(10);
    await invoke(procurement.createPurchaseOrder, req(body));
    expect(await PurchaseOrder.countDocuments()).toBe(1);
    expect(await SupplierPayment.countDocuments()).toBe(paid ? 1 : 0);
    const history = await invoke(payments.transactions, req());
    expect(history.body.transactions.filter(row => row.kind === 'purchase-order')[0].cashOut).toBe(0);
    expect(history.body.transactions.filter(row => row.kind === 'supplier-payment').length).toBe(paid ? 1 : 0);
    if (paid) expect(history.body.transactions.find(row => row.kind === 'supplier-payment').typeLabel).toBe('Purchase Order');
    const summary = await invoke(cash.getCashSummary, req());
    expect(summary.error).toBeUndefined();
    expect(summary.body.currentPosition.currentCashBalance).toBe(paid ? 900 : 1000);
    expect(summary.body.cashLedger.filter(row => row.sourceType === 'supplier_payment').length).toBe(paid ? 1 : 0);
    if (paid) expect(summary.body.cashLedger.find(row => row.sourceType === 'supplier_payment').type).toBe('Purchase Order');
  });
  test.each(['partial', 'remaining', 'after'])('full payment at %s receiving stage changes cash exactly once', async stage => {
    await openCash(); const order = await createOrder();
    const first = await invoke(procurement.createReceiving, req({ ...receiptBody(order, 2), recordFullPayment: stage === 'partial' }));
    expect(first.error).toBeUndefined();
    expect(first.body.purchaseOrder.status).toBe('Partial');
    expect(first.body.purchaseOrder.paymentStatus).toBe(stage === 'partial' ? 'Paid' : 'Unpaid');
    const remainingBody = { ...receiptBody(order, 2), recordFullPayment: stage !== 'after' };
    const second = await invoke(procurement.createReceiving, req(remainingBody));
    expect(second.error).toBeUndefined();
    expect(second.body.purchaseOrder.status).toBe('Received');
    if (stage === 'after') {
      expect(second.body.purchaseOrder.paymentStatus).toBe('Paid');
      expect((await invoke(payments.create, req({ clientRequestId: crypto.randomUUID() }, order._id))).statusCode).toBe(201);
    }
    await invoke(procurement.createReceiving, req(remainingBody));
    expect(await SupplierPayment.countDocuments()).toBe(1);
    expect(await CashAdjustment.countDocuments()).toBe(0);
    expect((await Product.findById(product._id)).stock).toBe(14);
    const position = await cash._test.getBusinessDayPosition({ userId: owner._id, businessDate: getBusinessDateKey(new Date()), timeZone: 'Asia/Manila' });
    expect(position.position.expectedCash).toBe(900);
  });
  test('automatic completion uses authenticated full name and pays once despite a false payment flag', async () => {
    await openCash();
    const order = await createOrder();
    const request = req({ ...receiptBody(order, 4), receivedBy: 'Forged Receiver', recordFullPayment: false });
    request.user.fullName = "Jos\u00e9 Dela Cruz-Santos Jr.";
    const result = await invoke(procurement.createReceiving, request);
    expect(result.error).toBeUndefined();
    expect(result.statusCode).toBe(201);
    expect(result.body.receiving.receivedBy).toBe(request.user.fullName);
    expect(result.body.purchaseOrder.paymentStatus).toBe('Paid');
    expect((await StockMovement.findOne()).performedByName).toBe(request.user.fullName);
    expect((await invoke(procurement.createReceiving, request)).body.duplicate).toBe(true);
    expect(await SupplierPayment.countDocuments()).toBe(1);
    expect(await Receiving.countDocuments()).toBe(1);
  });
  test('automatic completion requires cash permission and rolls back all receiving writes', async () => {
    await openCash();
    const order = await createOrder();
    const request = req(receiptBody(order, 4));
    request.user.id = String(new mongoose.Types.ObjectId());
    request.user.role = 'employee';
    request.user.permissions = { supplyProcurement: true };
    expect((await invoke(procurement.createReceiving, request)).statusCode).toBe(403);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect((await PurchaseOrder.findById(order._id)).status).toBe('Pending');
    expect(await Receiving.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
    expect(await SupplierPayment.countDocuments()).toBe(0);
  });
  test('Pay Now without opening cash rolls back the PO and payment', async () => {
    const result = await invoke(procurement.createPurchaseOrder, req({ ...orderBody(), paymentArrangement: 'Pay Now' }));
    expect(result.statusCode).toBe(409);
    expect(await PurchaseOrder.countDocuments()).toBe(0);
    expect(await SupplierPayment.countDocuments()).toBe(0);
  });
  test('payment failure during receiving rolls back received stock and movements', async () => {
    const order = await createOrder();
    const result = await invoke(procurement.createReceiving, req({ ...receiptBody(order, 4), recordFullPayment: false }));
    expect(result.statusCode).toBe(409);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect(await Receiving.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
  });
  test('insufficient drawer cash rolls back Pay Now and receiving payment', async () => {
    await openCash();
    await CashOpeningBalance.updateOne({ userId: owner._id }, { amount: 50 });
    const result = await invoke(procurement.createPurchaseOrder, req({ ...orderBody(), paymentArrangement: 'Pay Now' }));
    expect(result.statusCode).toBe(409);
    expect(await PurchaseOrder.countDocuments()).toBe(0);
    const order = await createOrder();
    const receipt = await invoke(procurement.createReceiving, req({ ...receiptBody(order), recordFullPayment: true }));
    expect(receipt.statusCode).toBe(409);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect(await Receiving.countDocuments()).toBe(0);
    expect(await SupplierPayment.countDocuments()).toBe(0);
  });
  test('inline payment requires delegated cash permission and records the authenticated actor', async () => {
    await openCash();
    const request = req({ ...orderBody(), paymentArrangement: 'Pay Now' });
    const staffId = new mongoose.Types.ObjectId();
    request.user = { ...request.user, id: String(staffId), role: 'inventory_staff', permissions: { supplyProcurement: true } };
    expect((await invoke(procurement.createPurchaseOrder, request)).statusCode).toBe(403);
    expect(await PurchaseOrder.countDocuments()).toBe(0);
    request.user.permissions.paymentsCash = true;
    expect((await invoke(procurement.createPurchaseOrder, request)).statusCode).toBe(201);
    const payment = await SupplierPayment.findOne();
    expect(String(payment.recordedById)).toBe(String(staffId));
    expect(String(payment.userId)).toBe(String(owner._id));
  });
  test('receiving a Pay Now PO never creates a second payment', async () => {
    await openCash();
    const result = await invoke(procurement.createPurchaseOrder, req({ ...orderBody(), paymentArrangement: 'Pay Now' }));
    const order = result.body.purchaseOrder;
    const receipt = await invoke(procurement.createReceiving, req({ ...receiptBody(order, 4), recordFullPayment: true }));
    expect(receipt.statusCode).toBe(201);
    expect(receipt.body.purchaseOrder.status).toBe('Received');
    expect(receipt.body.purchaseOrder.paymentStatus).toBe('Paid');
    expect((await Product.findById(product._id)).stock).toBe(14);
    expect(await SupplierPayment.countDocuments()).toBe(1);
    expect(await CashAdjustment.countDocuments()).toBe(0);
  });
  test('historical orders without new fields load unpaid and can be paid without a supplier ID', async () => {
    await openCash(); const order = await createOrder();
    await PurchaseOrder.collection.updateOne({ _id: new mongoose.Types.ObjectId(order._id) }, { $unset: { paymentArrangement: '', paymentStatus: '', amountPaid: '', supplierId: '' } });
    const history = await invoke(payments.list, req({}, order._id));
    expect(history.body.paymentStatus).toBe('Unpaid');
    expect(history.body.payments).toHaveLength(0);
    expect(await SupplierPayment.countDocuments()).toBe(0);
    expect((await invoke(payments.create, req({ clientRequestId: crypto.randomUUID() }, order._id))).statusCode).toBe(201);
    expect((await SupplierPayment.findOne()).supplierName).toBe(supplier.company);
  });
  test('partial supplier amounts are rejected and historical partial obligations are not charged again', async () => {
    await openCash(); const order = await createOrder();
    expect((await invoke(payments.create, req({ amount: 25, clientRequestId: crypto.randomUUID() }, order._id))).statusCode).toBe(400);
    await PurchaseOrder.updateOne({ _id: order._id }, { amountPaid: 25 });
    expect((await invoke(payments.create, req({ clientRequestId: crypto.randomUUID() }, order._id))).statusCode).toBe(409);
    expect(await SupplierPayment.countDocuments()).toBe(0);
  });
  test('duplicate products are rejected before purchase-order creation', async () => {
    const body = orderBody(); body.itemDetails.push(body.itemDetails[0]);
    expect((await invoke(procurement.createPurchaseOrder, req(body))).statusCode).toBe(400);
  });
  test.each(['total', 'items', 'supplierId', 'itemDetails', 'poNumber'])('PO update rejects submitted %s', async (field) => {
    const order = await createOrder();
    expect((await invoke(procurement.updatePurchaseOrder, req({ [field]: 1 }, order._id))).statusCode).toBe(400);
    expect((await PurchaseOrder.findById(order._id)).total).toBe(100);
  });
  test.each(['Partial', 'Received', 'Cancelled'])('cannot cancel or edit a %s order', async (status) => {
    const order = await createOrder();
    await PurchaseOrder.updateOne({ _id: order._id }, { status });
    expect((await invoke(procurement.updatePurchaseOrder, req({ status: 'Cancelled' }, order._id))).statusCode).toBe(409);
  });
  test('archived order cannot receive stock or be edited', async () => {
    const order = await createOrder();
    await PurchaseOrder.updateOne({ _id: order._id }, { archived: true });
    expect((await invoke(procurement.createReceiving, req(receiptBody(order)))).statusCode).toBe(409);
    expect((await invoke(procurement.updatePurchaseOrder, req({ notes: 'Changed' }, order._id))).statusCode).toBe(409);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect(await Receiving.countDocuments()).toBe(0);
  });
  test('receiving audit failure rolls back stock, movements, receipt and PO status', async () => {
    const order = await createOrder(); rejectAudit();
    const result = await invoke(procurement.createReceiving, req(receiptBody(order)));
    expect(result.error.message).toMatch(/Injected/);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect(await Receiving.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
    expect((await PurchaseOrder.findById(order._id)).status).toBe('Pending');
  });
  test('receiving replay returns original even when request date is now in the past', async () => {
    const order = await createOrder(); const body = receiptBody(order);
    expect((await invoke(procurement.createReceiving, req(body))).statusCode).toBe(201);
    const replay = await invoke(procurement.createReceiving, req({ ...body, receivedDate: '2000-01-01' }));
    expect(replay.body.duplicate).toBe(true);
    expect((await Product.findById(product._id)).stock).toBe(11);
    expect(await Receiving.countDocuments()).toBe(1);
  });
  test('concurrent full receiving commits one stock increment', async () => {
    await openCash();
    const order = await createOrder();
    const results = await Promise.all([1, 2].map(() => invoke(procurement.createReceiving, req(receiptBody(order, 4)))));
    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 400]);
    expect((await Product.findById(product._id)).stock).toBe(14);
    expect(await Receiving.countDocuments()).toBe(1);
  });
  test('product catalog update cannot modify stock', async () => {
    const result = await invoke(products.updateProduct, req({ stock: 999 }, product._id));
    expect(result.statusCode).toBe(400);
    expect((await Product.findById(product._id)).stock).toBe(10);
  });
  test('settings audit failure rolls back company identity and settings', async () => {
    rejectAudit();
    const result = await invoke(settings.updateSettings, req({ company: { businessName: 'After' } }));
    expect(result.error.message).toMatch(/Injected/);
    expect((await User.findById(owner._id)).businessName).toBe('Before');
    expect(await Settings.countDocuments()).toBe(0);
  });
  test('opening audit failure rolls back both opening and legacy balance', async () => {
    rejectAudit();
    const result = await invoke(cash.setOpeningCash, req({ openingAmount: 1000 }));
    expect(result.error.message).toMatch(/Injected/);
    expect(await CashOpeningBalance.countDocuments()).toBe(0);
    expect(await CashBalance.countDocuments()).toBe(0);
  });
  test('opening replay returns the original amount across business dates', async () => {
    const key = crypto.randomUUID();
    await invoke(cash.setOpeningCash, req({ openingAmount: 1000, clientRequestId: key }));
    await CashOpeningBalance.updateOne({ clientRequestId: key }, { effectiveDate: '2000-01-01' });
    const replay = await invoke(cash.setOpeningCash, req({ openingAmount: 5000, clientRequestId: key }));
    expect(replay.body.duplicate).toBe(true);
    expect(replay.body.balance.openingBalance).toBe(1000);
    expect(await CashOpeningBalance.countDocuments()).toBe(1);
  });
  test('supplier payment creates exactly one linked cash out on concurrent replay', async () => {
    const order = await createOrder(); await openCash();
    const body = { amount: 100, clientRequestId: crypto.randomUUID() };
    const results = await Promise.all([1, 2].map(() => invoke(payments.create, req(body, order._id))));
    expect(results.every((result) => !result.error && result.statusCode < 300)).toBe(true);
    expect(await SupplierPayment.countDocuments()).toBe(1);
    expect(await CashAdjustment.countDocuments()).toBe(0);
    expect((await PurchaseOrder.findById(order._id)).amountPaid).toBe(100);
    const history = await invoke(payments.list, req({}, order._id));
    expect(history.body.remainingBalance).toBe(0);
    expect(history.body.paymentStatus).toBe('Paid');
    const position = await cash._test.getBusinessDayPosition({ userId: owner._id, businessDate: getBusinessDateKey(new Date()), timeZone: 'Asia/Manila' });
    expect(position.position.expectedCash).toBe(900);
  });
  test('payment audit failure rolls back obligation, payment history and cash out', async () => {
    const order = await createOrder(); await openCash(); rejectAudit();
    const result = await invoke(payments.create, req({ amount: 100, clientRequestId: crypto.randomUUID() }, order._id));
    expect(result.error.message).toMatch(/Injected/);
    expect(await SupplierPayment.countDocuments()).toBe(0);
    expect(await CashAdjustment.countDocuments()).toBe(0);
    expect((await PurchaseOrder.findById(order._id)).amountPaid).toBe(0);
  });
  test('concurrent payments cannot exceed the order obligation', async () => {
    const order = await createOrder(); await openCash();
    const results = await Promise.all([1, 2].map(() => invoke(payments.create, req({ amount: 100, clientRequestId: crypto.randomUUID() }, order._id))));
    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 201]);
    expect((await PurchaseOrder.findById(order._id)).amountPaid).toBe(100);
    expect(await CashAdjustment.countDocuments()).toBe(0);
  });
  test('cross-business payment and payment history access are rejected', async () => {
    const order = await createOrder(); const other = String(new mongoose.Types.ObjectId());
    expect((await invoke(payments.list, req({}, order._id, other))).statusCode).toBe(404);
    expect((await invoke(payments.create, req({ amount: 100, clientRequestId: crypto.randomUUID() }, order._id, other))).statusCode).toBe(404);
  });
  test('paid pending order cannot be cancelled', async () => {
    const order = await createOrder(); await openCash();
    await invoke(payments.create, req({ amount: 100, clientRequestId: crypto.randomUUID() }, order._id));
    expect((await invoke(procurement.updatePurchaseOrder, req({ status: 'Cancelled' }, order._id))).statusCode).toBe(409);
  });
  test('cash reconciliation replay returns original and includes supplier cash out', async () => {
    const order = await createOrder(); await openCash();
    await invoke(payments.create, req({ amount: 100, clientRequestId: crypto.randomUUID() }, order._id));
    const body = { actualCash: 900, clientRequestId: crypto.randomUUID() };
    const result = await invoke(cash.createCashReconciliation, req(body));
    expect(result.error).toBeUndefined();
    expect(result.body.reconciliation.expectedCash).toBe(900);
    const replay = await invoke(cash.createCashReconciliation, req({ ...body, businessDate: '2000-01-01' }));
    expect(replay.body.duplicate).toBe(true);
    expect(await CashReconciliation.countDocuments()).toBe(1);
    expect((await invoke(payments.create, req({ amount: 10, clientRequestId: crypto.randomUUID() }, order._id))).statusCode).toBe(400);
  });
  test('sale audit failure rolls back persisted sale, stock and movements', async () => {
    rejectAudit();
    await expect(sales._test.recordSale(req({ clientRequestId: crypto.randomUUID(), items: [{ productId: String(product._id), quantity: 1 }], taxRate: 0.12, amountTendered: 100, paymentMethod: 'Cash' }))).rejects.toThrow('Injected');
    expect(await Sale.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments()).toBe(0);
    expect((await Product.findById(product._id)).stock).toBe(10);
  });
  test('notification failure is persisted and recovered without duplicate delivery', async () => {
    const actual = jest.requireActual('../utils/notifications');
    jest.spyOn(Notification, 'updateOne').mockRejectedValueOnce(new Error('Injected notification failure'));
    const payload = { ownerId: owner._id, permissionKey: 'supplyProcurement', category: 'inventory', eventType: 'qa_event', relatedModule: 'Supply & Procurement', title: 'QA delivery', dedupeKey: 'qa-once' };
    await actual.createForAuthorizedUsers(payload);
    expect(await NotificationRetry.countDocuments()).toBe(1);
    await actual.retryFailedNotifications(new mongoose.Types.ObjectId());
    expect(await NotificationRetry.countDocuments()).toBe(1);
    await actual.retryFailedNotifications(owner._id);
    expect(await NotificationRetry.countDocuments()).toBe(0);
    expect(await Notification.countDocuments()).toBe(1);
    await actual.createForAuthorizedUsers(payload);
    expect(await Notification.countDocuments()).toBe(1);
  });
  test('reconciliation audit failure leaves no finalized count', async () => {
    await openCash(); rejectAudit();
    const result = await invoke(cash.createCashReconciliation, req({ actualCash: 1000, clientRequestId: crypto.randomUUID() }));
    expect(result.error.message).toMatch(/Injected/);
    expect(await CashReconciliation.countDocuments()).toBe(0);
  });
});
