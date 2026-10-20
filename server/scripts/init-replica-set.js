require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { MongoClient } = require('mongoose').mongo;

// One-time `rs.initiate()` for a local mongod that has already been restarted
// with `replSetName: rs0` in mongod.cfg. Exists so the replica set can be
// initiated without installing mongosh. See docs/mongodb-replica-set.md.
const REPLICA_SET_NAME = process.env.MONGO_REPLICA_SET_NAME || 'rs0';
const HOST = process.env.MONGO_REPLICA_SET_HOST || '127.0.0.1:27017';

async function main() {
  // directConnection is required: before initiation the node reports itself as
  // a replica set member with no config, which normal discovery will not select.
  const client = new MongoClient(`mongodb://${HOST}/?directConnection=true`, {
    serverSelectionTimeoutMS: 5000
  });

  try {
    await client.connect();
    const admin = client.db('admin');

    const hello = await admin.command({ hello: 1 });
    if (hello.setName) {
      console.log(`Replica set "${hello.setName}" is already initiated. Nothing to do.`);
      return;
    }
    if (!hello.isreplicaset) {
      console.error(
        'This mongod is still a standalone. Add a "replication: replSetName: ' +
        `${REPLICA_SET_NAME}" block to mongod.cfg and restart the MongoDB service first.`
      );
      process.exitCode = 1;
      return;
    }

    await admin.command({
      replSetInitiate: {
        _id: REPLICA_SET_NAME,
        members: [{ _id: 0, host: HOST }]
      }
    });
    console.log(`Initiated replica set "${REPLICA_SET_NAME}" with member ${HOST}.`);
    console.log('Wait a few seconds for the node to become primary, then run:');
    console.log('  node server/scripts/check-transactions.js');
  } catch (error) {
    if (error.codeName === 'AlreadyInitialized') {
      console.log('Replica set is already initiated. Nothing to do.');
      return;
    }
    console.error(`Could not initiate the replica set: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
