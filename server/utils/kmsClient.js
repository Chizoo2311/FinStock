let cachedClient = null;

const getKmsClient = () => {
  if (cachedClient) return cachedClient;
  const provider = process.env.KMS_PROVIDER;
  if (!provider) return null;
  if (provider !== 'aws') {
    throw new Error(`Unsupported KMS_PROVIDER: ${provider}`);
  }
  // Lazy require so local dev without AWS SDK still works.
  const { KMSClient } = require('@aws-sdk/client-kms');
  cachedClient = new KMSClient({
    region: process.env.AWS_REGION
  });
  return cachedClient;
};

module.exports = {
  getKmsClient
};
