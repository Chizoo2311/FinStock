#!/usr/bin/env node
// Replaces the cash adjustment retry guard with one that works on every database.
// The old index { userId, clientRequestId } (unique, sparse) also covered adjustments without a request id,
// so it could not be built where such adjustments already existed, and where it did exist a second
// adjustment without an id was refused. The new index only covers adjustments that carry a request id.
//
// Check only (changes nothing, safe to run any time):
//   node scripts/migrate-cash-adjustment-index.js
//
// Apply (take a backup first in Settings > Backups):
//   node scripts/migrate-cash-adjustment-index.js --apply
//
// Another database than the one in server/.env:  --uri "<MongoDB connection string with a database name>"
//
// What --apply does, in this order, and only when no request id is used twice inside one business:
//   1. creates unique_cash_adjustment_request { userId, clientRequestId } for adjustments with a request id
//   2. removes the old userId_1_clientRequestId_1 index if it exists
// No adjustment is changed or deleted; only indexes.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const NEW_INDEX = 'unique_cash_adjustment_request';
const OLD_INDEX = 'userId_1_clientRequestId_1';

const migrateCashAdjustmentIndex = async (db, { apply = false, log = console.log } = {}) => {
  const adjustments = db.collection('cashadjustments');
  const indexes = await adjustments.indexes().catch((error) => (error.codeName === 'NamespaceNotFound' ? [] : Promise.reject(error)));
  const names = indexes.map((index) => index.name);
  const duplicates = await adjustments.aggregate([
    { $match: { clientRequestId: { $type: 'string' } } },
    { $group: { _id: { userId: '$userId', clientRequestId: '$clientRequestId' }, count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } }
  ]).toArray();
  log(`Cash adjustments: ${await adjustments.countDocuments()} (${await adjustments.countDocuments({ clientRequestId: { $not: { $type: 'string' } } })} without a request id)`);
  log(`Indexes now: ${names.join(', ') || '(none)'}`);
  if (duplicates.length) {
    log(`Request ids used more than once inside one business: ${duplicates.length}`);
    for (const entry of duplicates) log(`  business ${entry._id.userId} | request id "${entry._id.clientRequestId}" x${entry.count} | adjustments ${entry.ids.join(', ')}`);
    log('These look like one adjustment recorded twice. Review them in Payments & Cash before running this again. Nothing was changed.');
    return { ok: false, duplicates, changed: false };
  }
  log('No request id is used twice inside one business.');
  if (names.includes(NEW_INDEX) && !names.includes(OLD_INDEX)) {
    log('Already migrated. Nothing to do.');
    return { ok: true, duplicates, changed: false };
  }
  if (!apply) {
    const steps = [...(names.includes(NEW_INDEX) ? [] : [`create ${NEW_INDEX}`]), ...(names.includes(OLD_INDEX) ? [`remove ${OLD_INDEX}`] : [])];
    log(`Ready. Run again with --apply to ${steps.join(', ')}.`);
    return { ok: true, duplicates, changed: false };
  }
  if (!names.includes(NEW_INDEX)) {
    await adjustments.createIndex({ userId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } }, name: NEW_INDEX });
    log(`Created ${NEW_INDEX}.`);
  }
  if (names.includes(OLD_INDEX)) {
    await adjustments.dropIndex(OLD_INDEX);
    log(`Removed ${OLD_INDEX}.`);
  }
  log('Done. A retried cash adjustment is recorded once; adjustments without a request id are no longer refused.');
  return { ok: true, duplicates, changed: true };
};

const main = async () => {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const uriAt = argv.indexOf('--uri');
  const unknown = argv.filter((arg, index) => !['--apply', '--uri'].includes(arg) && index !== uriAt + 1);
  if (unknown.length || (uriAt >= 0 && !argv[uriAt + 1])) throw new Error(`Unknown option: ${unknown.join(' ') || '--uri needs a connection string'}`);
  const uri = uriAt >= 0 ? argv[uriAt + 1] : process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set in server/.env. Pass --uri "<connection string>".');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000, autoIndex: false });
  try {
    // Only the host and database name are printed, never the user name or password.
    console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}${apply ? '' : ' (check only, nothing will change)'}`);
    const result = await migrateCashAdjustmentIndex(mongoose.connection.db, { apply });
    process.exitCode = result.ok ? 0 : 2;
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Migration stopped: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { migrateCashAdjustmentIndex, NEW_INDEX, OLD_INDEX };
