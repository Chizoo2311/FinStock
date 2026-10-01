const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const { ensureTransactionsView } = require('../utils/transactionsView');
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.db;
    const existing = await db.listCollections({ name: 'transactions' }).next();
    if (existing?.type === 'collection' && process.argv.includes('--archive-empty')) {
      if (await db.collection('transactions').countDocuments({}) !== 0) throw new Error('Non-empty collection requires manual review.');
      const backup = `transactions_empty_backup_${Date.now()}`;
      await db.collection('transactions').rename(backup, { dropTarget: false });
      console.log(`Preserved the empty collection as ${backup}.`);
    }
    await ensureTransactionsView(db);
    const count = await mongoose.connection.db.collection('transactions').countDocuments({}, { maxTimeMS: 30000 });
    console.log(`Transactions live view ready: ${count} records. Source records were not modified.`);
  } catch (error) { console.error(`Transactions view setup failed (${error.codeName || error.name}). No source records were modified.`); process.exitCode = 1; }
  finally { await mongoose.disconnect(); }
})();
