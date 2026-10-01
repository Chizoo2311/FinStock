const mongoose = require('mongoose');
const { pipeline } = require('../utils/transactionsView');
const Sale = require('../models/Sale');
const Replacement = require('../models/Replacement');
const { presentTransactionReplacement } = require('./replacementController');
const { enrichSalesWithRecordedCashiers } = require('../utils/salePresentation');

const readFilter = (user) => {
  const owner = ['admin', 'owner'].includes(user.role);
  const branches = [{ kind: { $in: ['purchase-order', 'supplier-payment'] } }];
  branches.push(owner || user.permissions?.salesReports === true ? { kind: 'sale' } :
    { kind: 'sale', processedByUserId: new mongoose.Types.ObjectId(user.id) });
  if (owner || user.permissions?.salesReports === true || user.permissions?.returnsRefunds === true) branches.push({ kind: 'exchange' });
  return { userId: new mongoose.Types.ObjectId(user.effectiveUserId), $or: branches };
};
exports.readFilter = readFilter;
exports.list = async (req, res, next) => {
  try {
    const db = mongoose.connection.db;
    const filter = readFilter(req.user);
    // Reading history must not require createCollection/collMod permissions.
    // Use the view's exact projection directly; never overwrite a conflicting namespace.
    const scopedPipeline = pipeline.map(stage => stage.$unionWith ? {
      $unionWith: { ...stage.$unionWith, pipeline: [{ $match: { userId: filter.userId } }, ...stage.$unionWith.pipeline] }
    } : stage);
    const rows = await db.collection('sales').aggregate([
      { $match: { userId: filter.userId } }, ...scopedPipeline,
      { $match: filter }, { $sort: { createdAt: -1, _id: 1 } }
    ], { maxTimeMS: 20000 }).toArray();
    const ids = (kind) => rows.filter(row => row.kind === kind).map(row => row.sourceId);
    const [sales, exchanges] = await Promise.all([
      Sale.find({ userId: req.user.effectiveUserId, _id: { $in: ids('sale') } }).lean(),
      Replacement.find({ userId: req.user.effectiveUserId, _id: { $in: ids('exchange') }, status: 'Completed' }).lean()
    ]);
    const enriched = await enrichSalesWithRecordedCashiers(sales, req.user.effectiveUserId);
    const sourceMap = new Map(enriched.map(sale => ['sale:' + sale._id, sale]));
    // Bound detail-enrichment concurrency for large histories.
    for (let i = 0; i < exchanges.length; i += 10) {
      const batch = await Promise.all(exchanges.slice(i, i + 10).map(presentTransactionReplacement));
      batch.forEach(record => sourceMap.set('exchange:' + record._id, record));
    }
    // Concurrent deletion/status change is recoverable; never return incomplete receipts.
    if (rows.some(row => ['sale', 'exchange'].includes(row.kind) && !sourceMap.has(row._id))) {
      return res.status(409).json({ message: 'Transaction records changed while loading. Refresh to get the latest records.' });
    }
    res.set('Cache-Control', 'no-store');
    res.json({ transactions: rows.map(row => ({ ...row, source: sourceMap.get(row._id) })), count: rows.length });
  } catch (error) { next(error); }
};
