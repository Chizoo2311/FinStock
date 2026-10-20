#!/usr/bin/env node
// Moves product SKUs from "unique in the whole system" to "unique within each business".
// Before this, a second business could not use an SKU that another business already had.
//
// Check only (changes nothing, safe to run any time):
//   node scripts/migrate-sku-per-business.js
//
// Apply (take a backup first in Settings > Backups):
//   node scripts/migrate-sku-per-business.js --apply
//
// Another database than the one in server/.env:  --uri "<MongoDB connection string with a database name>"
//
// What --apply does, in this order, and only when the check finds no SKU used twice inside one business:
//   1. creates the index unique_sku_per_business { userId, sku } (unique)
//   2. removes the old system-wide index sku_1, and the plain sku_1_userId_1 index it replaces
// No product is changed or deleted; only indexes. If step 1 fails, step 2 does not run and the
// old index stays, so SKUs remain protected either way.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const NEW_INDEX = 'unique_sku_per_business';
const OLD_INDEXES = ['sku_1', 'sku_1_userId_1'];

// SKUs used by more than one product inside the same business. Letter case is ignored, because the
// app stores SKUs in capitals and treats "abc" and "ABC" as the same SKU.
const findDuplicates = (products) => products.aggregate([
  { $group: { _id: { userId: '$userId', sku: { $toUpper: { $trim: { input: { $ifNull: ['$sku', ''] } } } } }, count: { $sum: 1 }, names: { $push: '$name' }, archived: { $push: '$archived' } } },
  { $match: { count: { $gt: 1 } } },
  { $sort: { '_id.userId': 1, '_id.sku': 1 } }
]).toArray();

const migrateSkuIndex = async (db, { apply = false, log = console.log } = {}) => {
  const products = db.collection('products');
  const indexes = await products.indexes().catch((error) => (error.codeName === 'NamespaceNotFound' ? [] : Promise.reject(error)));
  const names = indexes.map((index) => index.name);
  const duplicates = await findDuplicates(products);
  const total = await products.countDocuments();
  log(`Products: ${total}`);
  log(`Indexes now: ${names.join(', ') || '(none)'}`);
  if (duplicates.length) {
    log(`SKUs used more than once inside one business: ${duplicates.length}`);
    for (const entry of duplicates) {
      log(`  business ${entry._id.userId} | SKU "${entry._id.sku}" x${entry.count} | ${entry.names.map((name, i) => `${name}${entry.archived[i] ? ' (archived)' : ''}`).join(', ')}`);
    }
    log('Give each of these products its own SKU in Product Catalog (or Archive), then run this again. Nothing was changed.');
    return { ok: false, duplicates, changed: false };
  }
  log('No SKU is used twice inside one business.');
  const done = names.includes(NEW_INDEX) && !OLD_INDEXES.some((name) => names.includes(name));
  if (done) {
    log('Already migrated. Nothing to do.');
    return { ok: true, duplicates, changed: false };
  }
  if (!apply) {
    const steps = [...(names.includes(NEW_INDEX) ? [] : [`create ${NEW_INDEX}`]), ...OLD_INDEXES.filter((name) => names.includes(name)).map((name) => `remove ${name}`)];
    log(`Ready. Run again with --apply to ${steps.join(', ')}.`);
    return { ok: true, duplicates, changed: false };
  }
  if (!names.includes(NEW_INDEX)) {
    await products.createIndex({ userId: 1, sku: 1 }, { unique: true, name: NEW_INDEX });
    log(`Created ${NEW_INDEX}.`);
  }
  for (const name of OLD_INDEXES) {
    if (names.includes(name)) {
      await products.dropIndex(name);
      log(`Removed ${name}.`);
    }
  }
  log('Done. Each business can now use its own SKUs; inside one business an SKU is still unique.');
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
    const result = await migrateSkuIndex(mongoose.connection.db, { apply });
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

module.exports = { migrateSkuIndex, NEW_INDEX, OLD_INDEXES };
