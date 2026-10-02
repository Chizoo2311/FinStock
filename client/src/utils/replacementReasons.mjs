const aliases = {
  defective: 'Defective', 'defective item': 'Defective',
  damaged: 'Damaged', 'damaged item': 'Damaged',
  'wrong item': 'Incorrect Item', 'incorrect item': 'Incorrect Item',
  'wrong quantity': 'Wrong Quantity',
  'concealed later damage': 'Concealed/Later Damage',
  'visible delivery issues': 'Visible Delivery Issues',
};

export function summarizeReplacementReasons(records) {
  const counts = new Map();
  for (const record of records) {
    const values = (record.requestedItems || []).map(item => item.reason).filter(value => String(value || '').trim());
    if (!values.length) values.push(record.reason || 'Not specified');
    const reasons = new Map(values.map(value => {
      const label = String(value).trim();
      const key = label.toLowerCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ');
      const reason = aliases[key] || label;
      return [reason.toLowerCase(), reason];
    }));
    for (const [key, reason] of reasons) {
      const entry = counts.get(key) || { reason, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).map(entry => ({
    ...entry, percentage: records.length ? entry.count / records.length * 100 : 0,
  }));
}
