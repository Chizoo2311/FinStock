// Single source of truth for OTP lifetimes.
//
// The login MFA code and the email-verification code that gate the login screen
// both live for OTP_EXPIRATION_SECONDS. Password reset and the settings step-up
// OTP are separate recovery/step-up flows and keep their own longer lifetime.
const DEFAULT_OTP_EXPIRATION_SECONDS = 5 * 60;

const readSeconds = (rawValue, fallback) => {
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

// Login MFA + email verification: 5 minutes.
const OTP_EXPIRATION_SECONDS = readSeconds(
  process.env.OTP_EXPIRATION_SECONDS,
  DEFAULT_OTP_EXPIRATION_SECONDS
);
const OTP_EXPIRATION_MS = OTP_EXPIRATION_SECONDS * 1000;

// Unchanged legacy lifetimes, named so the difference is deliberate and visible.
const PASSWORD_RESET_EXPIRATION_SECONDS = 10 * 60;
const SETTINGS_OTP_EXPIRATION_SECONDS = 10 * 60;

// Expiry is always computed from the server clock in UTC (Date is epoch-based),
// so the lifetime is exactly OTP_EXPIRATION_SECONDS regardless of client timezone.
const getOtpExpiryDate = (expirationSeconds = OTP_EXPIRATION_SECONDS, from = Date.now()) =>
  new Date(from + expirationSeconds * 1000);

const isExpired = (expiresAt, now = new Date()) => !expiresAt || new Date(expiresAt) < now;

const formatOtpExpiryPhrase = (expirationSeconds = OTP_EXPIRATION_SECONDS) => {
  if (expirationSeconds % 60 === 0) {
    const minutes = expirationSeconds / 60;
    return minutes === 1 ? '1 minute' : `${minutes} minutes`;
  }
  return expirationSeconds === 1 ? '1 second' : `${expirationSeconds} seconds`;
};

const EXPIRED_OTP_MESSAGE = 'This code has expired. Request a new code.';

module.exports = {
  OTP_EXPIRATION_SECONDS,
  OTP_EXPIRATION_MS,
  PASSWORD_RESET_EXPIRATION_SECONDS,
  SETTINGS_OTP_EXPIRATION_SECONDS,
  EXPIRED_OTP_MESSAGE,
  getOtpExpiryDate,
  isExpired,
  formatOtpExpiryPhrase
};
