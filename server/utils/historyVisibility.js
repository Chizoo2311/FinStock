// Explicit user-requested display exclusions, not accounting exclusions.
// Do not broaden this to a long-ID pattern: normal PO history must remain visible.
const hiddenPoReferences = Object.freeze([
  'PO-2026-6EB41E8DBFB54F0EBA1AB9379D9B457D',
  'PO-2026-A8E1EF6DE98D43D3B462FDF49AA4A156'
]);
const isHiddenLedgerRow = row => row.type === 'Purchase Order' && hiddenPoReferences.includes(row.reference);
const visibleCashLedger = rows => rows.filter(row => !isHiddenLedgerRow(row));
module.exports = { hiddenPoReferences, isHiddenLedgerRow, visibleCashLedger };
