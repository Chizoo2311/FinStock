const express = require('express');
const request = require('supertest');
const settingsRoutes = require('../routes/settings');

describe('settings route protection', () => {
  it('rejects unauthenticated requests', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/settings', settingsRoutes);

    const res = await request(app).get('/api/settings');
    expect(res.status).toBe(401);
  });
});
