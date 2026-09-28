// Standalone Vercel entry; local development continues to use server.js.
const express = require('express');
const { app, connectToDatabase } = require('./server');

const handler = express();
handler.disable('x-powered-by');
let connection;
handler.use(async (req, res, next) => {
  if (!connection) {
    connection = Promise.resolve().then(connectToDatabase).catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  try {
    await connection;
    return app(req, res, next);
  } catch {
    console.error('FinStock database initialization failed. Check backend environment and database access.');
    return res.status(503).set('Cache-Control', 'no-store').json({ message: 'Service temporarily unavailable. Please try again.' });
  }
});

module.exports = handler;
