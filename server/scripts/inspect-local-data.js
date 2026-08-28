require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const User = require('../models/User');

const collections = [
  'users',
  'products',
  'productcategories',
  'sales',
  'cashadjustments',
  'cashbalances',
  'stockmovements',
  'suppliers',
  'purchaseorders',
  'receivings',
  'settings'
];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000),
    family: 4
  });

  const users = await User.find({})
    .select('businessEmail ownerEmailAddress role accountType ownerId isActive archived emailVerified')
    .lean();

  console.log('Users:');
  console.log(JSON.stringify(users, null, 2));
  console.log('');
  console.log('Collection counts and userId samples:');

  for (const name of collections) {
    const collection = mongoose.connection.collection(name);
    const count = await collection.countDocuments();
    const samples = await collection.aggregate([
      { $match: { userId: { $exists: true } } },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
      { $limit: 10 }
    ]).toArray();

    console.log(JSON.stringify({
      collection: name,
      count,
      userIdSamples: samples
    }, null, 2));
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
