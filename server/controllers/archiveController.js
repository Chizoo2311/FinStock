const mongoose = require('mongoose');
const { logAudit } = require('../utils/auditLog');
const { requirePermission } = require('../middleware/auth');
const { releasedContactFields } = require('../utils/deletedAccounts');

const types = {
  product: ['Product', 'productCatalog'],
  user: ['User', 'userManagement'],
  supplier: ['Supplier', 'supplyProcurement'],
  purchaseOrder: ['PurchaseOrder', 'supplyProcurement']
};

// Retain historical references, but permanently remove the record from the
// archive and disallow restoration. Stock, cash and report history stay intact.
const deleteArchivedRecord = async (req, res) => {
  const config = Object.hasOwn(types, req.params.type) ? types[req.params.type] : null;
  if (!config || !mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid archived record. Nothing changed.' });
  }
  let permitted = false;
  requirePermission(config[1])(req, res, () => { permitted = true; });
  if (!permitted) return;
  const ownerId = req.user.effectiveUserId;
  if (!ownerId) return res.status(401).json({ message: 'Sign in again. Nothing changed.' });
  const Model = require(`../models/${config[0]}`);
  const scope = req.params.type === 'user'
    ? { ownerId, accountType: 'staff' }
    : { userId: ownerId };
  let session;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const record = await Model.findOne({ _id: req.params.id, ...scope, archived: true }).session(session);
      if (!record) {
        const error = new Error('Archived record is unavailable. Refresh the archive. Nothing changed.');
        error.status = 404;
        throw error;
      }
      // A repeated delivery returns the original successful outcome.
      if (record.archiveDeletedAt) return;
      // Only this one field is written. Saving the whole document re-checked every field, so an older record
      // that no longer meets today's rules (a missing price or supplier, an old phone format) could not be deleted.
      record.archiveDeletedAt = new Date();
      // A deleted user also frees their email and phone so the same person can be added again.
      const releasesContact = req.params.type === 'user';
      await Model.updateOne({ _id: record._id, ...scope, archived: true }, { $set: {
        archiveDeletedAt: record.archiveDeletedAt, ...(releasesContact ? releasedContactFields(record._id) : {}) } }, { session });
      await logAudit({ req, entity: config[0], action: 'Delete', session,
        details: { recordId: String(record._id), name: record.fullName || record.name || record.company || record.poNumber,
          archivedAt: record.archivedAt, archivedBy: record.archivedBy, archiveDeletedAt: record.archiveDeletedAt,
          ...(releasesContact ? { email: record.ownerEmailAddress || record.businessEmail, emailReleased: true } : {}),
          historyRetained: true } });
    });
    return res.json({ success: true, id: req.params.id, message: 'Record deleted from archive. Historical references retained.' });
  } catch (error) {
    if (!error.status) console.error('Archive delete failed:', error.name, error.message);
    const uncertain = error.hasErrorLabel?.('UnknownTransactionCommitResult');
    return res.status(error.status || 503).json({ message: error.status ? error.message : uncertain
      ? 'Deletion could not be confirmed. Refresh the archive or retry safely.'
      : 'Could not delete the archived record. Nothing changed. Please retry.' });
  } finally {
    if (session) await session.endSession();
  }
};

module.exports = { deleteArchivedRecord };
