jest.mock('../server', () => ({
  app: (req, res) => res.json({ ok: true }),
  connectToDatabase: jest.fn()
}));
const request = require('supertest');

test('standalone entry shares initialization and retries after a failed connection', async () => {
  const { connectToDatabase } = require('../server');
  connectToDatabase.mockRejectedValueOnce(new Error('private connection detail')).mockResolvedValue(undefined);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const app = require('../app');
    const failed = await request(app).get('/api/health');
    expect(failed.status).toBe(503);
    expect(failed.text).not.toContain('private connection detail');
    const results = await Promise.all([request(app).get('/api/health'), request(app).get('/api/health')]);
    expect(results.map(r => r.status)).toEqual([200, 200]);
    expect(connectToDatabase).toHaveBeenCalledTimes(2);
  } finally { log.mockRestore(); }
});
