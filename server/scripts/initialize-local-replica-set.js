// Run only after enabling replication on the local MongoDB Windows service.
const { MongoClient } = require('mongoose').mongo;
const client = new MongoClient('mongodb://127.0.0.1:27017/admin?directConnection=true', { serverSelectionTimeoutMS: 10000 });
(async () => {
  try {
    await client.connect();
    const admin = client.db('admin');
    const hello = await admin.command({ hello: 1 });
    if (hello.setName && hello.setName !== 'finstock-rs') throw new Error('A different replica set is already configured.');
    if (!hello.setName) await admin.command({ replSetInitiate: { _id: 'finstock-rs', members: [{ _id: 0, host: 'localhost:27017' }] } });
    for (let attempt = 0; attempt < 30; attempt++) {
      const result = await admin.command({ hello: 1 });
      if (result.isWritablePrimary && result.setName === 'finstock-rs') {
        console.log('Local MongoDB replica set is primary and ready for sale transactions. Existing business data was retained.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error('Replica set initialization started, but primary readiness was not confirmed.');
  } catch (error) {
    console.error('Replica setup did not finish:', error.codeName || error.message);
    process.exitCode = 1;
  } finally { await client.close(); }
})();
