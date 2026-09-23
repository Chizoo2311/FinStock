export const loadAllReplacements = async (list) => {
  const records = new Map();
  for (let page = 1; page <= 10000; page += 1) {
    const result = await list({ page, limit: 100 });
    if (!Array.isArray(result?.replacements) || !Number.isSafeInteger(result.total) || result.total < 0) {
      throw new Error('Replacement report response was incomplete. Retry the report.');
    }
    const before = records.size;
    result.replacements.forEach((record) => records.set(String(record._id), record));
    if (records.size >= result.total) return [...records.values()];
    if (records.size === before) throw new Error('Replacement records changed while loading. Retry the report.');
  }
  throw new Error('Replacement report is too large to load completely.');
};
