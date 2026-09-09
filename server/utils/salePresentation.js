const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');

const normalizeCustomerLabel = (value) => String(value || '').trim() || 'N/A';

const isAnonymousCustomer = (value) => {
  const normalized = String(value || '').trim().toUpperCase();
  return !normalized || normalized === 'N/A';
};

const parseAuditDetails = (details) => {
  if (!details) return {};
  if (typeof details === 'object') return details;
  try {
    return JSON.parse(details);
  } catch (error) {
    return {};
  }
};

const saleIdFromAudit = (log) => {
  const details = parseAuditDetails(log?.details);
  return String(details?.sale?._id || details?.saleId || details?.transactionId || '').trim();
};

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const resolveAccountNames = async (logs) => {
  const references = Array.from(new Set(
    (logs || [])
      .flatMap((log) => [log?.actorId, log?.actor])
      .map((value) => String(value || '').trim().toLowerCase())
      .filter(Boolean)
  ));
  if (!references.length) return new Map();

  const objectIds = references.filter((value) => mongoose.Types.ObjectId.isValid(value));
  const emails = references.filter((value) => value.includes('@'));
  const selectors = [];
  if (objectIds.length) selectors.push({ _id: { $in: objectIds } });
  if (emails.length) {
    selectors.push(
      { ownerEmailAddress: { $in: emails } },
      { businessEmail: { $in: emails } }
    );
  }
  if (!selectors.length) return new Map();

  const users = await User.find({ $or: selectors })
    .select('fullName ownerEmailAddress businessEmail')
    .lean();
  const names = new Map();
  users.forEach((user) => {
    const fullName = String(user?.fullName || '').trim();
    if (!fullName) return;
    [user?._id, user?.ownerEmailAddress, user?.businessEmail]
      .map((value) => String(value || '').trim().toLowerCase())
      .filter(Boolean)
      .forEach((value) => names.set(value, fullName));
  });
  return names;
};

const enrichSalesWithRecordedCashiers = async (sales, ownerId) => {
  const saleList = Array.isArray(sales) ? sales : [];
  const missingIds = saleList
    .filter((sale) => !String(sale?.processedBy || '').trim())
    .map((sale) => String(sale?._id || '').trim())
    .filter(Boolean);
  if (!missingIds.length || !ownerId) return saleList;
  const missingIdSet = new Set(missingIds);

  const logs = await AuditLog.find({
    ownerId: String(ownerId),
    entity: 'Sale',
    action: 'Create',
    details: { $regex: missingIds.map(escapeRegex).join('|') }
  })
    .select('actorId actor details createdAt')
    .sort({ createdAt: -1 })
    .lean();
  if (!logs.length) return saleList;

  const accountNames = await resolveAccountNames(logs);
  const cashierBySale = new Map();
  logs.forEach((log) => {
    const saleId = saleIdFromAudit(log);
    if (!missingIdSet.has(saleId) || cashierBySale.has(saleId)) return;
    const actorId = String(log?.actorId || '').trim();
    const actor = String(log?.actor || '').trim();
    const accountName = accountNames.get(actorId.toLowerCase())
      || accountNames.get(actor.toLowerCase())
      || actor
      || actorId;
    if (accountName && accountName.toLowerCase() !== 'unknown') {
      cashierBySale.set(saleId, accountName);
    }
  });

  return saleList.map((sale) => ({
    ...sale,
    processedBy: String(sale?.processedBy || '').trim()
      || cashierBySale.get(String(sale?._id || '').trim())
      || ''
  }));
};

module.exports = {
  normalizeCustomerLabel,
  isAnonymousCustomer,
  parseAuditDetails,
  saleIdFromAudit,
  enrichSalesWithRecordedCashiers
};
