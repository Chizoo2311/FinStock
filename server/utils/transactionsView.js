const { hiddenPoReferences } = require('./historyVisibility');
// A live, read-only projection. Never copy or mutate business records here.
const ref = (prefix) => ({ $concat: [prefix, '-', { $dateToString: { format: '%Y', date: '$createdAt', timezone: 'Asia/Manila' } }, '-', { $toUpper: { $substrBytes: [{ $toString: '$_id' }, 20, 4] } }] });
const base = (kind, collection) => ({
  _id: { $concat: [kind + ':', { $toString: '$_id' }] },
  sourceId: '$_id', sourceCollection: { $literal: collection },
  kind: { $literal: kind }, userId: 1, createdAt: 1,
});
const paid = () => ({ $cond: [
  { $and: [{ $gt: [{ $ifNull: ['$amountPaid', 0] }, 0] }, { $gte: [{ $ifNull: ['$amountPaid', 0] }, '$total'] }] }, 'Paid', 'Unpaid'
] });
// Scope every join by owner as well as source id.
const join = (from, field, as) => ({ $lookup: { from, let: { id: field, owner: '$userId' }, pipeline: [
  { $match: { $expr: { $and: [{ $eq: ['$_id', '$$id'] }, { $eq: ['$userId', '$$owner'] }] } } }
], as } });
const pipeline = [
  { $project: { ...base('sale', 'sales'), code: ref('TXN'), total: { $ifNull: ['$total', 0] }, status: { $cond: [{ $in: [{ $toLower: { $ifNull: ['$status', 'Completed'] } }, ['returned', 'partial return', 'partial-return']] }, 'Completed', { $ifNull: ['$status', 'Completed'] }] },
    customer: { $ifNull: ['$customerName', 'N/A'] }, processedByUserId: 1, items: { $size: { $ifNull: ['$items', []] } } } },
  { $unionWith: { coll: 'purchaseorders', pipeline: [
    { $project: { ...base('purchase-order', 'purchaseorders'), code: '$poNumber', total: 1, status: paid(),
      customer: '$supplier', purchaseOrderId: '$_id', recordedBy: '$createdByName', items: { $literal: 0 } } }
  ] } },
  { $unionWith: { coll: 'supplierpayments', pipeline: [
    join('purchaseorders', '$purchaseOrder', 'order'),
    { $set: { order: { $arrayElemAt: ['$order', 0] } } },
    { $project: { ...base('supplier-payment', 'supplierpayments'), code: '$poNumber',
      total: { $multiply: [-1, '$amount'] }, status: { $cond: [{ $ifNull: ['$order', false] },
        { $cond: [{ $and: [{ $gt: [{ $ifNull: ['$order.amountPaid', 0] }, 0] }, { $gte: ['$order.amountPaid', '$order.total'] }] }, 'Paid', 'Unpaid'] }, 'Paid'] },
      customer: { $ifNull: ['$supplierName', '$order.supplier'] }, purchaseOrderId: '$purchaseOrder', recordedBy: 1, items: { $literal: 0 } } }
  ] } },
  { $unionWith: { coll: 'replacements', pipeline: [
    { $match: { status: 'Completed' } },
    join('sales', '$sale', 'saleRecord'), join('exchangesettlements', '$settlement', 'settlementRecord'),
    { $set: { saleRecord: { $arrayElemAt: ['$saleRecord', 0] }, settlementRecord: { $arrayElemAt: ['$settlementRecord', 0] } } },
    { $project: { ...base('exchange', 'replacements'), code: ref('REP'), createdAt: '$completedAt', status: 1,
      customer: { $ifNull: ['$saleRecord.customerName', 'N/A'] }, items: { $size: { $ifNull: ['$items', []] } },
      total: { $cond: [{ $ifNull: ['$settlementRecord', false] },
        { $multiply: ['$settlementRecord.amount', { $cond: [{ $eq: ['$settlementRecord.direction', 'refund'] }, -1, 1] }] },
        { $ifNull: ['$priceDifference', 0] }] } } }
  ] } }
  , { $match: { $nor: [{ kind: { $in: ['purchase-order', 'supplier-payment'] }, code: { $in: hiddenPoReferences } }] } }
];

const isNotAllowed = (error) => error?.code === 13 || error?.code === 8000 || /not allowed|not authorized/i.test(error?.message || '');

const ensureTransactionsView = async (db) => {
  const existing = await db.listCollections({ name: 'transactions' }).next();
  if (existing) {
    // Never replace a real collection or an unrelated view.
    if (existing.type !== 'view' || existing.options?.viewOn !== 'sales') {
      throw new Error('transactions already exists and is not the expected view. No data was changed.');
    }
    if (JSON.stringify(existing.options.pipeline) !== JSON.stringify(pipeline)) {
      try {
        await db.command({ collMod: 'transactions', viewOn: 'sales', pipeline });
      } catch (error) {
        // A database user with read and write access may not change a view in place (hosted clusters refuse
        // collMod), but may drop and create one. The view holds no data of its own, so it is rebuilt instead.
        if (!isNotAllowed(error)) throw error;
        await db.collection('transactions').drop().catch((dropError) => { if (dropError.code !== 26) throw dropError; });
        try { await db.createCollection('transactions', { viewOn: 'sales', pipeline }); }
        // Another server instance rebuilt it at the same moment.
        catch (createError) { if (createError.code !== 48) throw createError; }
      }
    }
    return;
  }
  try { await db.createCollection('transactions', { viewOn: 'sales', pipeline }); }
  catch (error) { if (error.code !== 48) throw error; await ensureTransactionsView(db); }
};
module.exports = { pipeline, ensureTransactionsView };
