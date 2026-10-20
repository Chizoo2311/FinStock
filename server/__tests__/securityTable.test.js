const express = require('express');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const { csrfProtection } = require('../middleware/csrf');
const settingsRoutes = require('../routes/settings');

process.env.JWT_SECRET = 'isolated-security-request-test-secret';
process.env.NODE_ENV = 'test';

const makeApp = () => {
  const app = express();
  app.use(cookieParser());
  app.use(csrfProtection);
  app.get('/csrf', (req, res) => res.json({ token: req.csrfToken() }));
  app.post('/mutation', (req, res) => res.sendStatus(204));
  app.use('/settings', settingsRoutes);
  return app;
};

describe('security middleware via HTTP requests', () => {
  test('anonymous settings access is denied by the real route', async () => {
    expect((await request(makeApp()).get('/settings')).status).toBe(401);
  });

  test('missing CSRF proof cannot invoke a mutation', async () => {
    expect((await request(makeApp()).post('/mutation')).status).toBe(403);
  });

  test('matching but attacker-generated cookie/header is rejected', async () => {
    const res = await request(makeApp()).post('/mutation')
      .set('Cookie', 'csrf_token=forged.signature').set('x-csrf-token', 'forged.signature');
    expect(res.status).toBe(403);
  });

  test('server-issued proof permits a request and mismatches are rejected', async () => {
    const agent = request.agent(makeApp());
    const proof = await agent.get('/csrf');
    expect(proof.headers['set-cookie'][0]).toContain('HttpOnly');
    expect((await agent.post('/mutation').set('x-csrf-token', proof.body.token)).status).toBe(204);
    expect((await agent.post('/mutation').set('x-csrf-token', proof.body.token + 'x')).status).toBe(403);
    expect((await agent.post('/mutation')).status).toBe(403);
  });
});
