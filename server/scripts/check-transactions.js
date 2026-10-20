require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { MongoClient } = require('mongoose').mongo;

// Reports whether the configured MongoDB deployment can run the multi-document
// transactions that purchase orders, receiving, sales, stock movements and
// replacements depend on. See docs/mongodb-replica-set.md.
async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Check server/.env');
    process.exitCode = 1;
    return;
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const hello = await client.db('admin').command({ hello: 1 });
    const topology = hello.setName
      ? `replica set "${hello.setName}"`
      : hello.msg === 'isdbgrid'
        ? 'sharded cluster (mongos)'
        : 'standalone';
    console.log(`topology: ${topology}`);

    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        await client
          .db(client.options?.dbName || 'finstock')
          .collection('__txn_probe')
          .insertOne({ probedAt: new Date() }, { session });
        // Abort on purpose: the probe must never leave a document behind.
        throw new Error('__rollback__');
      });
    } catch (error) {
      if (error.message !== '__rollback__') {
        console.log(`transactions: UNAVAILABLE -> ${error.message}`);
        console.log('');
        console.log('Fix: convert MongoDB to a single-node replica set.');
        console.log('See docs/mongodb-replica-set.md');
        process.exitCode = 1;
        return;
      }
    } finally {
      await session.endSession();
    }

    console.log('transactions: SUPPORTED');
  } catch (error) {
    console.error(`Could not reach MongoDB: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
