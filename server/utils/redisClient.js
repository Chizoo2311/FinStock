const { createClient } = require('redis');

const redisUrl = process.env.REDIS_URL;
let client = null;
let ready = false;

if (redisUrl) {
  client = createClient({ url: redisUrl });
  client.on('error', (err) => {
    console.warn('Redis error:', err.message);
  });
  client.connect()
    .then(() => {
      ready = true;
      console.log('Redis connected');
    })
    .catch((err) => {
      console.warn('Redis connection failed:', err.message);
      ready = false;
    });
}

const getRedisClient = () => {
  if (!client || !ready) return null;
  return client;
};

module.exports = {
  getRedisClient
};
