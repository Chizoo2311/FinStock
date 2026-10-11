#!/usr/bin/env node
// Restores a FinStock backup file without the app and without the backup history.
// This is the way back when the database itself is lost: the history rows live in that database,
// so the Restore button in Settings > Backups has nothing to show.
//
// List the backup files in the bucket (newest first):
//   node scripts/restore-backup.js --list
//
// Restore one into an EMPTY database:
//   node scripts/restore-backup.js --file <name from the list> --to "<MongoDB connection string with a database name>"
//
// Simpler, on the same MongoDB server that server/.env points to: give only a NEW database name.
//   node scripts/restore-backup.js --file <name from the list> --as finstock_restore_test
//
// Restore a file that was downloaded from the bucket by hand:
//   node scripts/restore-backup.js --local "C:\path\to\backup.fsbk" --to "<connection string>"
//
// Needed in server/.env (or in the environment): BACKUP_ENCRYPTION_KEY, and for --list / --file the four R2_ settings.
// The target database must be empty. Nothing is ever written to a database that already holds data,
// so pointing this at the live database by mistake changes nothing.
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const archive = require('../utils/backupArchive');
const storage = require('../utils/backupStorage');
const { writeBackupInto } = require('../utils/backupRestore');

const PREFIX = 'finstock-backups/';

const parseArgs = (argv) => {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (name === '--list' || name === '--help') args[name.slice(2)] = true;
    else if (['--file', '--local', '--to', '--as'].includes(name)) { args[name.slice(2)] = argv[index + 1]; index += 1; }
    else throw new Error(`Unknown option: ${name}`);
  }
  return args;
};

const size = (bytes) => (bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const requireStorage = () => {
  const missing = storage.missingStorageConfig();
  if (missing.length) throw new Error(`Missing storage settings: ${missing.join(', ')}. Add them to server/.env, or download the file from the bucket and use --local.`);
};

// The database name is shown, never the connection string, which holds the password.
const targetName = (uri) => {
  const name = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, 'http://')).pathname.replace(/^\//, '');
  if (!name) throw new Error('The connection string must name the database to restore into, for example ...mongodb.net/finstock_restored');
  return decodeURIComponent(name);
};

const run = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.list && !args.file && !args.local)) {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 21).map((line) => line.replace(/^\/\/ ?/, '')).join('\n'));
    return;
  }

  if (args.list) {
    requireStorage();
    const files = await storage.list(PREFIX);
    if (!files.length) { console.log('No backup files were found in the bucket.'); return; }
    console.log(`${files.length} backup file(s), newest first:\n`);
    for (const file of files) {
      console.log(`  ${file.key.replace(PREFIX, '')}   ${size(file.sizeBytes).padStart(9)}   ${new Date(file.modifiedAt).toLocaleString()}`);
    }
    return;
  }

  const key = archive.parseEncryptionKey(process.env.BACKUP_ENCRYPTION_KEY);
  if (!key) throw new Error('BACKUP_ENCRYPTION_KEY is missing or is not a 32-byte key. Put the key that was used when the backup was made in server/.env.');
  if (args.as) {
    // Same server as the app (MONGODB_URI), different database name.
    if (!/^[A-Za-z0-9_-]{1,38}$/.test(args.as)) throw new Error('The database name for --as may use letters, numbers, _ and - only (up to 38 characters).');
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set in server/.env, so --as cannot be used. Use --to with a full connection string.');
    const [base, query = ''] = process.env.MONGODB_URI.trim().split('?');
    const match = base.match(/^(mongodb(?:\+srv)?:\/\/[^/]+)(?:\/.*)?$/);
    if (!match) throw new Error('MONGODB_URI in server/.env is not a MongoDB connection string.');
    args.to = `${match[1]}/${args.as}${query ? `?${query}` : ''}`;
  }
  if (!args.to) throw new Error('Say where to restore: --as <new database name>, or --to "<MongoDB connection string with a database name>".');
  const database = targetName(args.to);

  let source;
  let label;
  if (args.local) {
    if (!fs.existsSync(args.local)) throw new Error(`File not found: ${args.local}`);
    source = fs.createReadStream(args.local);
    label = path.basename(args.local);
  } else {
    requireStorage();
    label = args.file.replace(PREFIX, '');
    source = await storage.download(`${PREFIX}${label}`);
  }

  const client = new mongoose.mongo.MongoClient(args.to, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  let wrote = false;
  const target = client.db(database);
  try {
    const existing = await target.listCollections({}, { nameOnly: true }).toArray();
    if (existing.length) {
      throw new Error(`The database "${database}" already has ${existing.length} collection(s). Nothing was changed. Restore into a new, empty database name instead.`);
    }
    console.log(`Restoring ${label} into the empty database "${database}"...`);
    const result = await writeBackupInto({ source, key, target, BSON: mongoose.mongo.BSON, onWrite: () => { wrote = true; } });
    console.log(`\nDone. ${result.documents.toLocaleString()} records restored into "${database}".`);
    console.log(`Backup was taken from "${result.source.database}" on ${new Date(result.source.createdAt).toLocaleString()}.\n`);
    for (const [name, count] of Object.entries(result.collections).sort()) console.log(`  ${name.padEnd(28)} ${String(count).padStart(8)}`);
    console.log('');
    for (const warning of result.warnings) console.log(`Note: ${warning}`);
    console.log(`\nNext: check the data, then point the server at this database (MONGODB_URI) and restart it.`);
  } catch (error) {
    // Only what this run created is removed; a database that already held data was never written to.
    if (wrote) {
      await target.dropDatabase().catch(() => {});
      throw new Error(`${error.message}\nThe partly restored database "${database}" was removed. Nothing else was changed.`);
    }
    throw error;
  } finally {
    await client.close().catch(() => {});
  }
};

run().catch((error) => {
  console.error(`\nRestore did not complete: ${error.message}`);
  process.exitCode = 1;
});
