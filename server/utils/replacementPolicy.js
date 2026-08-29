const STANDARD_REPLACEMENT_DAYS = 7;
const TILE_CATEGORY_KEYWORD = 'tile';

const REPLACEMENT_REASON_OPTIONS = [
  'Defective Item',
  'Damaged Item',
  'Broken Item',
  'Incorrect Item Issued',
  'Incorrect Variant / Specification',
  'Incorrect Quantity',
  'Visible Damage Upon Delivery',
  'Concealed / Later-Discovered Damage',
  'Other Authorized Reason'
];

const ITEM_CONDITION_OPTIONS = [
  'Defective',
  'Damaged',
  'Broken',
  'Incorrect Item',
  'Incorrect Specification',
  'Unused / Good Condition',
  'Other'
];

const PROOF_OF_PURCHASE_METHODS = {
  receiptPresented: 'Original Receipt Presented',
  systemTransaction: 'System Transaction Record'
};

const VISIBLE_TILE_REASONS = new Set([
  'damaged item',
  'broken item',
  'incorrect item issued',
  'incorrect quantity',
  'visible damage upon delivery'
]);

const normalizeText = (value) => String(value || '').trim();
const normalizeLower = (value) => normalizeText(value).toLowerCase();

const normalizeReplacementReason = (value, otherRemarks = '') => {
  const raw = normalizeText(value);
  if (!raw) return '';
  if (normalizeLower(raw) === 'other') {
    return normalizeText(otherRemarks) || 'Other Authorized Reason';
  }
  const matched = REPLACEMENT_REASON_OPTIONS.find((option) => normalizeLower(option) === normalizeLower(raw));
  if (matched) return matched;

  const aliases = new Map([
    ['defective', 'Defective Item'],
    ['defective item', 'Defective Item'],
    ['damaged', 'Damaged Item'],
    ['damaged item', 'Damaged Item'],
    ['broken', 'Broken Item'],
    ['broken item', 'Broken Item'],
    ['wrong-item', 'Incorrect Item Issued'],
    ['incorrect item issued', 'Incorrect Item Issued'],
    ['wrong-quantity', 'Incorrect Quantity'],
    ['incorrect quantity', 'Incorrect Quantity'],
    ['wrong variant', 'Incorrect Variant / Specification'],
    ['incorrect variant / specification', 'Incorrect Variant / Specification'],
    ['visible damage', 'Visible Damage Upon Delivery'],
    ['visible damage upon delivery', 'Visible Damage Upon Delivery'],
    ['concealed damage', 'Concealed / Later-Discovered Damage'],
    ['concealed / later-discovered damage', 'Concealed / Later-Discovered Damage'],
    ['other authorized replacement reason', 'Other Authorized Reason']
  ]);

  return aliases.get(normalizeLower(raw)) || raw;
};

const normalizeVerificationMethod = (value) => {
  const normalized = normalizeLower(value);
  if (!normalized) return '';
  if (normalized === 'original receipt presented' || normalized === 'receipt_presented' || normalized === 'receipt presented') {
    return PROOF_OF_PURCHASE_METHODS.receiptPresented;
  }
  if (normalized === 'system transaction record' || normalized === 'system_transaction' || normalized === 'system transaction') {
    return PROOF_OF_PURCHASE_METHODS.systemTransaction;
  }
  return '';
};

const normalizeItemCondition = (value) => {
  const raw = normalizeText(value);
  if (!raw) return '';
  const matched = ITEM_CONDITION_OPTIONS.find((option) => normalizeLower(option) === normalizeLower(raw));
  if (matched) return matched;
  return raw;
};

const isTilesCategory = (category) => normalizeLower(category).includes(TILE_CATEGORY_KEYWORD);

const isVisibleTileReason = (reason) => VISIBLE_TILE_REASONS.has(normalizeLower(reason));

const toDate = (value) => {
  if (!value) return null;
  const parsed = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toStartOfDay = (value) => {
  const date = toDate(value);
  if (!date) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};

const getReplacementStartDate = (sale) => (
  toDate(sale?.deliveryDate)
  || toDate(sale?.deliveredAt)
  || toDate(sale?.createdAt)
  || null
);

const calculateDaysElapsed = (startDate, requestDate = new Date()) => {
  const start = toStartOfDay(startDate);
  const request = toStartOfDay(requestDate);
  if (!start || !request) return null;
  return Math.max(0, Math.floor((request.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
};

const buildReplacementPolicySnapshot = ({
  sale,
  requestDate = new Date(),
  reason,
  customerRemarks,
  selectedItems = []
}) => {
  const startDate = getReplacementStartDate(sale);
  const daysElapsed = calculateDaysElapsed(startDate, requestDate);
  const normalizedReason = normalizeReplacementReason(reason, customerRemarks);
  const tileSameDayRuleApplicable = selectedItems.some((item) => (
    isTilesCategory(item?.category || item?.originalCategory || item?.productCategory)
    && isVisibleTileReason(normalizedReason)
  ));
  const withinReplacementPeriod = daysElapsed !== null && daysElapsed <= STANDARD_REPLACEMENT_DAYS;
  const lateTileDamageReport = tileSameDayRuleApplicable && daysElapsed !== null && daysElapsed > 0 && daysElapsed <= STANDARD_REPLACEMENT_DAYS;
  const outsideStandardReplacementPeriod = daysElapsed !== null && daysElapsed > STANDARD_REPLACEMENT_DAYS;
  const requiresAdditionalTileJustification = lateTileDamageReport && !normalizeText(customerRemarks);

  return {
    replacementWindowDays: STANDARD_REPLACEMENT_DAYS,
    replacementStartDate: startDate,
    daysElapsed,
    withinReplacementPeriod,
    tileSameDayRuleApplicable,
    lateTileDamageReport,
    outsideStandardReplacementPeriod,
    applicableReplacementRule: tileSameDayRuleApplicable
      ? 'Tiles visible-delivery issue: same-day reporting expected, still reviewable within 7 days with justification'
      : 'Standard 7-calendar-day replacement period',
    requiresAdditionalTileJustification,
    normalizedReason
  };
};

module.exports = {
  STANDARD_REPLACEMENT_DAYS,
  REPLACEMENT_REASON_OPTIONS,
  ITEM_CONDITION_OPTIONS,
  PROOF_OF_PURCHASE_METHODS,
  normalizeReplacementReason,
  normalizeVerificationMethod,
  normalizeItemCondition,
  isTilesCategory,
  isVisibleTileReason,
  getReplacementStartDate,
  calculateDaysElapsed,
  buildReplacementPolicySnapshot
};
