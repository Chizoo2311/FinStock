require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const User = require('../models/User');

const ownerScopedCollections = [
  'products',
  'productcategories',
  'sales',
  'cashadjustments',
  'stockmovements',
  'suppliers',
  'purchaseorders',
  'receivings',
  'settings'
];

async function main() {
  const email = String(process.argv[2] || process.env.LOCAL_OWNER_EMAIL || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: node scripts/remap-imported-data-owner.js user@example.com');
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000),
    family: 4
  });

  const owner = await User.findOne({
    $or: [
      { businessEmail: email },
      { ownerEmailAddress: email }
    ]
  }).select('_id businessEmail ownerEmailAddress');

  if (!owner) {
    throw new Error(`No local owner found for ${email}`);
  }

  const targetOwnerId = owner._id;
  console.log(`Remapping imported data to ${owner.ownerEmailAddress || owner.businessEmail} (${targetOwnerId})`);

  const cashBalances = mongoose.connection.collection('cashbalances');
  const existingBalances = await cashBalances
    .find({ userId: { $exists: true } })
    .sort({ updatedAt: -1, createdAt: -1 })
    .toArray();

  if (existingBalances.length > 0) {
    const [balanceToKeep, ...balancesToRemove] = existingBalances;
    if (balancesToRemove.length > 0) {
      await cashBalances.deleteMany({ _id: { $in: balancesToRemove.map((balance) => balance._id) } });
    }
    await cashBalances.updateOne(
      { _id: balanceToKeep._id },
      { $set: { userId: targetOwnerId, updatedAt: new Date() } }
    );
    console.log(`cashbalances: kept 1, removed ${balancesToRemove.length}`);
  }

  for (const name of ownerScopedCollections) {
    const collection = mongoose.connection.collection(name);
    const result = await collection.updateMany(
      { userId: { $exists: true } },
      { $set: { userId: targetOwnerId } }
    );

    console.log(`${name}: matched ${result.matchedCount}, modified ${result.modifiedCount}`);
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message || error);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
