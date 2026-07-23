const REQUIRED_KEYS = [
  'JWT_SECRET',
  'MONGODB_URI'
];

const validateEnv = () => {
  const missing = REQUIRED_KEYS.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
};

module.exports = {
  validateEnv
};
