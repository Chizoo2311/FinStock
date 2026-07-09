require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Product = require('../models/Product');

const normalizeMongoUri = (uri) => {
  if (!uri || !uri.startsWith('mongodb://')) return uri;
  return uri.replace(/^mongodb:\/\/localhost(?=[:/])/, 'mongodb://127.0.0.1');
};

const parseAssignments = (args) => {
  const updates = [];

  for (const arg of args) {
    const [skuRaw, reorderRaw] = String(arg || '').split('=');
    const sku = String(skuRaw || '').trim().toUpperCase();
    const reorderLevel = Number(reorderRaw);

    if (!sku || !Number.isFinite(reorderLevel) || reorderLevel < 0) {
      throw new Error(`Invalid argument "${arg}". Use SKU=NUMBER, for example F-GH-10=12`);
    }

    updates.push({ sku, reorderLevel: Math.floor(reorderLevel) });
  }

  return updates;
};

const main = async () => {
  const assignments = parseAssignments(process.argv.slice(2));
  if (!assignments.length) {
    throw new Error('No updates provided. Example: node scripts/set-reorder-levels.js F-GH-10=12 K6012=30');
  }

  const mongoUri = normalizeMongoUri(process.env.MONGODB_URI);
  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000),
    family: 4
  });

  for (const { sku, reorderLevel } of assignments) {
    const updated = await Product.findOneAndUpdate(
      { sku },
      { $set: { reorderLevel } },
      { new: true }
    ).lean();

    if (!updated) {
      console.log(`SKU not found: ${sku}`);
      continue;
    }

    console.log(`Updated ${sku}: reorderLevel=${updated.reorderLevel}`);
  }

  await mongoose.disconnect();
};

main().catch(async (error) => {
  console.error(error.message || error);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
