const crypto = require('crypto');

// A new staff account gets a random temporary password by email. It expires after this many hours and only lets
// the person choose their own password; it never opens a session on its own.
const TEMPORARY_PASSWORD_HOURS = 7 * 24;
const TEMPORARY_PASSWORD_VALIDITY = '7 days';

// Letters and digits that are easy to tell apart when typed from an email (no I, l, O, 0, 1), plus symbols that
// need no escaping in HTML.
const generateTemporaryPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%';
  const all = `${upper}${lower}${digits}${symbols}`;
  const pick = (set) => set[crypto.randomInt(set.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

const temporaryPasswordExpiry = (from = Date.now()) => new Date(from + TEMPORARY_PASSWORD_HOURS * 60 * 60 * 1000);

const temporaryPasswordExpired = (user, now = Date.now()) => {
  const expiresAt = user?.temporaryPasswordExpiresAt ? new Date(user.temporaryPasswordExpiresAt).getTime() : 0;
  return !expiresAt || expiresAt <= now;
};

module.exports = { TEMPORARY_PASSWORD_HOURS, TEMPORARY_PASSWORD_VALIDITY, generateTemporaryPassword, temporaryPasswordExpiry, temporaryPasswordExpired };
