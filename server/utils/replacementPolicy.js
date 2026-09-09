const { getBusinessDateKey } = require('./businessTime');
const STANDARD_REPLACEMENT_DAYS = 7;
const REPLACEMENT_REASON_OPTIONS = ['Defective Item', 'Damaged Item', 'Broken Item', 'Incorrect Item Issued', 'Incorrect Variant / Specification', 'Quantity Shortage', 'Visible Damage Upon Delivery', 'Concealed / Later-Discovered Damage', 'Other'];
const PROOF_OF_PURCHASE_METHODS = { receiptPresented: 'Original Receipt Presented', systemTransaction: 'Verified Through System Record' };
const normalizeReplacementReason = value => ({ 'Incorrect Quantity': 'Quantity Shortage', 'Visible Delivery Damage': 'Visible Damage Upon Delivery', 'Other Authorized Reason': 'Other' }[value] || String(value || '').trim());
const normalizeVerificationMethod = value => ['System Transaction Record', 'Verified Through System Transaction Record'].includes(value) ? PROOF_OF_PURCHASE_METHODS.systemTransaction : Object.values(PROOF_OF_PURCHASE_METHODS).includes(value) ? value : '';
const isTilesCategory = value => /\btiles?\b/i.test(String(value || ''));
const isVisibleTileReason = value => ['Damaged Item', 'Broken Item', 'Incorrect Item Issued', 'Incorrect Variant / Specification', 'Quantity Shortage', 'Visible Damage Upon Delivery'].includes(normalizeReplacementReason(value));
const getReplacementStartDate = sale => sale?.deliveryDate || sale?.deliveredAt || sale?.createdAt || null;
const dateKey = value => {
  if (!value || Number.isNaN(new Date(value).getTime())) return null;
  return getBusinessDateKey(new Date(value));
};
const calculateDaysElapsed = (start, end = new Date()) => {
  const a = dateKey(start), b = dateKey(end);
  return a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : null;
};
// Every product category now shares the standard 7-calendar-day window. Tiles
// used to carry an extra same-day reporting requirement; the keys below are
// retained as constant false values so existing records and report counters
// keep reading a defined shape.
const buildReplacementPolicySnapshot = ({ sale, requestDate = new Date() }) => {
  const replacementStartDate = getReplacementStartDate(sale);
  const daysElapsed = calculateDaysElapsed(replacementStartDate, requestDate);
  const delivery = sale?.deliveryDate || sale?.deliveredAt;
  const withinReplacementPeriod = daysElapsed !== null && daysElapsed >= 0 && daysElapsed <= STANDARD_REPLACEMENT_DAYS;
  return { replacementWindowDays: STANDARD_REPLACEMENT_DAYS, replacementStartDate, basedOn: delivery ? 'Delivery Date' : 'Original Transaction Date', daysElapsed, withinReplacementPeriod, tileSameDayRuleApplicable: false, lateTileDamageReport: false, outsideStandardReplacementPeriod: daysElapsed > STANDARD_REPLACEMENT_DAYS, eligible: withinReplacementPeriod,
    status: daysElapsed === null ? 'Transaction date is missing' : daysElapsed < 0 ? 'Issue Reported Date cannot precede the original sale or delivery' : daysElapsed > STANDARD_REPLACEMENT_DAYS ? 'Outside 7-Day Replacement Period' : 'Eligible for Replacement',
    applicableReplacementRule: 'Standard 7-calendar-day replacement period' };
};
module.exports = { STANDARD_REPLACEMENT_DAYS, REPLACEMENT_REASON_OPTIONS, PROOF_OF_PURCHASE_METHODS, normalizeReplacementReason, normalizeVerificationMethod, normalizeItemCondition: value => String(value || '').trim(), isTilesCategory, isVisibleTileReason, getReplacementStartDate, calculateDaysElapsed, buildReplacementPolicySnapshot };
