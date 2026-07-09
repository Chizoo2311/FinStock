require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const crypto = require('crypto');
const mongoose = require('mongoose');
const RegistrationInvite = require('../models/RegistrationInvite');

const normalizeMongoUri = (uri) => {
  if (!uri || !uri.startsWith('mongodb://')) return uri;
  return uri.replace(/^mongodb:\/\/localhost(?=[:/])/, 'mongodb://127.0.0.1');
};

const hashInviteToken = (token) =>
  crypto.createHash('sha256').update(String(token || '').trim()).digest('hex');

async function main() {
  const mongoUri = normalizeMongoUri(process.env.MONGODB_URI);
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }

  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const ttlHours = Number(process.argv[2] || 24);
  if (!Number.isFinite(ttlHours) || ttlHours <= 0) {
    throw new Error('TTL hours must be a positive number.');
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashInviteToken(token);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await mongoose.connect(mongoUri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000),
    family: 4
  });

  const invite = await RegistrationInvite.create({
    tokenHash,
    purpose: 'owner_registration',
    expiresAt
  });

  console.log('Registration invite created.');
  console.log(`Invite ID: ${invite._id}`);
  console.log(`Expires At: ${expiresAt.toISOString()}`);
  console.log(`Invite URL: ${clientOrigin}/DoctorX?invite=${token}`);

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message || error);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
