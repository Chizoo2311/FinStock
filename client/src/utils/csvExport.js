const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const csvCell = (value) => {
  const text = String(value ?? '');
  const neutralized = FORMULA_PREFIX.test(text) ? `'${text}` : text;
  return `"${neutralized.replaceAll('"', '""')}"`;
};

export const csvRows = (rows) => rows.map((row) => row.map(csvCell).join(',')).join('\n');

export const downloadCsv = (filename, rows) => {
  const blob = new Blob([csvRows(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
