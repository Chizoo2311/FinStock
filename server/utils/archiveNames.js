const User = require('../models/User');

// Resolve legacy email/ID labels only within the current business.
const resolveArchiveNames = async (records, ownerId) => {
  if (!records.some(record => /@|^[a-f\d]{24}$/i.test(String(record.archivedBy || '')))) return records;
  const users = await User.find({ $or: [{ _id: ownerId }, { ownerId }] })
    .select('_id fullName ownerEmailAddress businessEmail').lean();
  const names = new Map();
  for (const user of users) {
    if (!user.fullName?.trim()) continue;
    for (const key of [user._id, user.ownerEmailAddress, user.businessEmail]) {
      if (key) names.set(String(key).trim().toLowerCase(), user.fullName.trim());
    }
  }
  return records.map(record => {
    const label = String(record.archivedBy || '').trim();
    const fullName = names.get(label.toLowerCase());
    return { ...record, archivedBy: fullName || (label.includes('@') || /^[a-f\d]{24}$/i.test(label) ? 'Unknown user' : label) };
  });
};

module.exports = { resolveArchiveNames };
