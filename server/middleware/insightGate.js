const { randomUUID } = require('crypto');
const InsightGate = require('../models/InsightGate');

module.exports = async (req, res, next) => {
  const userId = req.user?.id || req.user?._id;
  if (!userId) return res.status(401).json({ message: 'Please sign in to generate insights.' });
  const now = new Date();
  const token = randomUUID();
  try {
    await InsightGate.findOneAndUpdate(
      { _id: String(userId), expiresAt: { $lte: now } },
      { $set: { token, expiresAt: new Date(now.getTime() + 180000) } },
      { upsert: true, new: true }
    );
  } catch (error) {
    if (error?.code === 11000) {
      res.set('Retry-After', '30');
      return res.status(429).json({
        message: 'An insights request is running or cooling down. Wait 30 seconds before trying again.',
        retryAfterSeconds: 30
      });
    }
    return res.status(503).json({ message: 'Insights are temporarily unavailable. No inventory or sales records were changed. Please try again.' });
  }
  // The route awaits this before sending its response; no background work is required.
  req.releaseInsightGate = () => InsightGate.updateOne(
    { _id: String(userId), token },
    { $set: { expiresAt: new Date(Date.now() + 30000) } }
  );
  next();
};
