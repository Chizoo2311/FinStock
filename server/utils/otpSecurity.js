const crypto = require('crypto');

const MAX_OTP_ATTEMPTS = 5;
const generateOtp = () => String(crypto.randomInt(100000, 1000000));

// Reserve a guess before comparing: parallel requests cannot exceed the budget.
const reserveOtpAttempt = (Model, record) => Model.findOneAndUpdate({
  _id: record._id,
  used: false,
  expiresAt: { $gt: new Date() },
  attempts: { $lt: MAX_OTP_ATTEMPTS }
}, { $inc: { attempts: 1 } }, { new: true });

const consumeOtp = (Model, record) => Model.findOneAndUpdate({
  _id: record._id, used: false, expiresAt: { $gt: new Date() }
}, { $set: { used: true } }, { new: true });

module.exports = { generateOtp, reserveOtpAttempt, consumeOtp, MAX_OTP_ATTEMPTS };
