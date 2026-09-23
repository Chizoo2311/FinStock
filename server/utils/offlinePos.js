const jwt = require('jsonwebtoken');
const { createHmac } = require('crypto');
const signingKey = () => createHmac('sha256', process.env.JWT_SECRET).update('finstock-offline-catalog-v1').digest('hex');

const WINDOW_MS = 24 * 60 * 60 * 1000;
const actorId = (user) => String(user.id || user._id || user.email);

// The catalog authorizes a BUSINESS to sell offline at signed prices, not one
// cashier. Binding it to whoever downloaded it meant a device prepared by the
// owner was useless to the cashier who took the next shift, so any account
// other than the preparer could not sell offline at all. `issuedTo` is kept for
// traceability; the enforced claim is `owner`, which still stops another
// company - or a tampered token - from being used here.
const issueCatalog = (products, user, now = Date.now()) => {
  const validUntil = now + WINDOW_MS;
  const token = jwt.sign({
    purpose: 'offline-pos', owner: String(user.effectiveUserId), issuedTo: actorId(user),
    issuedAt: now, validUntil,
    prices: Object.fromEntries(products.map((p) => [String(p._id), Number(p.price)]))
  }, signingKey(), { algorithm: 'HS256' });
  return { products, token, businessId: String(user.effectiveUserId), issuedAt: now, validUntil };
};

// Validate sale time against the signed authorization window, not sync time:
// already paid sales must remain recoverable after the window expires.
const verifyOfflineSale = (payload, user, now = Date.now()) => {
  const catalog = jwt.verify(payload.offlineCatalog, signingKey(), { algorithms: ['HS256'] });
  const occurredAt = new Date(payload.offlineOccurredAt).getTime();
  if (catalog.purpose !== 'offline-pos' || catalog.owner !== String(user.effectiveUserId)
    || !Number.isFinite(occurredAt)
    || occurredAt < catalog.issuedAt || occurredAt > catalog.validUntil || occurredAt > now + 60000
    || payload.paymentMethod !== 'Cash' || Number(payload.discountValue || 0) !== 0
    || payload.discountEvents?.length || Number(payload.taxRate) !== 0.12 || !payload.clientRequestId) {
    throw new Error('Offline authorization is invalid');
  }
  for (const item of payload.items) {
    const price = catalog.prices[item.productId];
    if (!Number.isFinite(price) || price < 0) throw new Error('Product is not in the authorized catalog');
  }
  return catalog.prices;
};

module.exports = { issueCatalog, verifyOfflineSale };
