import { notify } from '../services/notify';

// One layout for every export in FinStock, written as an Excel workbook:
//   business name, report title, when and by whom it was exported, the filters or period,
//   optional key figures, then a table with a frozen, filterable header, typed columns
//   (money and counts are real numbers, so they can be summed), a totals row and a record count.
// A column is { header, type, total, width }. type: 'text' (default), 'number', 'money', 'percent', 'auto'.
// A cell may also be { value, type } to format one cell differently from its column.

const NAVY = 'FF0F2F5E';
const BORDER = { style: 'thin', color: { argb: 'FFD5DEEA' } };
const FORMATS = { money: '#,##0.00', number: '#,##0.##', percent: '0.0"%"' };
const MAX_WIDTH = 48;

const businessName = () => {
  const title = document.querySelector('.sidebar .logo-title')?.textContent?.trim();
  const subtitle = document.querySelector('.sidebar .logo-subtitle')?.textContent?.trim();
  return [title, subtitle].filter(Boolean).join(' ') || 'FinStock';
};

const exportedBy = () => {
  try { return String(JSON.parse(localStorage.getItem('user') || '{}').fullName || '').trim(); }
  catch { return ''; }
};

const stamp = () => new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const fileDate = () => new Date().toLocaleDateString('en-CA');

// "₱1,234.50", "1,234" and 1234.5 all become the number 1234.5. Anything that is not a number stays as text,
// so a cell such as "Unavailable" is kept as written and never becomes a misleading zero.
const toNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).replace(/[₱,\s]|PHP/gi, '');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
};

const resolveCell = (raw, column) => {
  const cell = raw && typeof raw === 'object' && !(raw instanceof Date) && 'value' in raw ? raw : { value: raw };
  const type = cell.type || column.type || 'text';
  if (type === 'money' || type === 'number' || type === 'percent') {
    const number = toNumber(cell.value);
    return number === null ? { value: cell.value ?? '', type: 'text' } : { value: number, type };
  }
  if (type === 'auto') {
    return typeof cell.value === 'number' && Number.isFinite(cell.value)
      ? { value: cell.value, type: 'number' } : { value: cell.value ?? '', type: 'text' };
  }
  return { value: cell.value === null || cell.value === undefined ? '' : String(cell.value), type: 'text' };
};

const displayLength = (cell) => {
  if (cell.type === 'money') return cell.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).length + 1;
  return String(cell.value).split('\n').reduce((longest, line) => Math.max(longest, line.length), 0);
};

const writeSheet = (workbook, sheet, context) => {
  const columns = sheet.columns;
  const span = Math.max(columns.length, 2);
  const ws = workbook.addWorksheet(String(sheet.name || context.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), {
    pageSetup: { orientation: columns.length > 6 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  });
  const widths = columns.map((column) => Math.max(8, String(column.header).length + 2));
  const widen = (index, length) => { widths[index] = Math.min(MAX_WIDTH, Math.max(widths[index], length + 2)); };

  const heading = (text, font) => {
    const row = ws.addRow([text]);
    ws.mergeCells(row.number, 1, row.number, span);
    row.getCell(1).font = font;
    row.getCell(1).alignment = { vertical: 'middle' };
    return row;
  };
  heading(context.business, { bold: true, size: 14, color: { argb: NAVY } }).height = 22;
  heading(sheet.title || context.title, { bold: true, size: 12 }).height = 19;
  heading(`Exported ${context.stamp}${context.by ? ` by ${context.by}` : ''}`, { italic: true, size: 9, color: { argb: 'FF64748B' } });

  // Filters or period, then key figures: label in the first column, value beside it.
  const pairs = [...(sheet.details || context.details || []).map(([label, value]) => [label, { value, type: 'auto' }]),
    ...(sheet.summary || []).map(([label, value, type]) => [label, { value, type: type || 'auto' }])];
  if (pairs.length) ws.addRow([]);
  for (const [label, raw] of pairs) {
    const cell = resolveCell(raw, {});
    const row = ws.addRow([label, cell.value]);
    row.getCell(1).font = { bold: true, color: { argb: 'FF334155' } };
    row.getCell(2).alignment = { horizontal: 'left' };
    if (FORMATS[cell.type]) row.getCell(2).numFmt = FORMATS[cell.type];
    widen(0, String(label).length);
    if (columns.length > 1) widen(1, Math.min(displayLength(cell), 28));
  }
  ws.addRow([]);

  const header = ws.addRow(columns.map((column) => column.header));
  header.height = 22;
  header.eachCell((cell, index) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    cell.alignment = { vertical: 'middle', wrapText: true, horizontal: ['money', 'number', 'percent'].includes(columns[index - 1].type) ? 'right' : 'left' };
    cell.border = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
  });
  ws.views = [{ state: 'frozen', ySplit: header.number }];
  ws.pageSetup.printTitlesRow = `${header.number}:${header.number}`;

  const totals = columns.map(() => 0);
  sheet.rows.forEach((values, rowIndex) => {
    const cells = columns.map((column, index) => resolveCell(values[index], column));
    const row = ws.addRow(cells.map((cell) => cell.value));
    row.eachCell({ includeEmpty: true }, (cell, index) => {
      if (index > columns.length) return;
      const resolved = cells[index - 1];
      const numeric = resolved.type !== 'text';
      if (FORMATS[resolved.type]) cell.numFmt = FORMATS[resolved.type];
      cell.alignment = { vertical: 'top', wrapText: !numeric, horizontal: numeric ? 'right' : 'left' };
      cell.border = { bottom: BORDER };
      if (rowIndex % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F9FC' } };
      if (numeric && columns[index - 1].total) totals[index - 1] += resolved.value;
      widen(index - 1, displayLength(resolved));
    });
  });
  if (sheet.rows.length) ws.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number, column: columns.length } };

  if (sheet.rows.length && columns.some((column) => column.total)) {
    const row = ws.addRow(columns.map((column, index) => (column.total ? totals[index] : index === 0 ? 'Total' : '')));
    row.eachCell({ includeEmpty: true }, (cell, index) => {
      if (index > columns.length) return;
      const column = columns[index - 1];
      cell.font = { bold: true };
      cell.border = { top: { style: 'medium', color: { argb: NAVY } } };
      if (column.total) {
        cell.numFmt = FORMATS[column.type] || FORMATS.number;
        cell.alignment = { horizontal: 'right' };
        widen(index - 1, displayLength({ value: totals[index - 1], type: column.type }));
      }
    });
  }
  ws.addRow([]);
  const count = ws.addRow([`${sheet.rows.length.toLocaleString()} ${sheet.rows.length === 1 ? 'record' : 'records'}${sheet.note ? ` · ${sheet.note}` : ''}`]);
  ws.mergeCells(count.number, 1, count.number, span);
  count.getCell(1).font = { italic: true, size: 9, color: { argb: 'FF64748B' } };

  columns.forEach((column, index) => { ws.getColumn(index + 1).width = column.width || widths[index]; });
  if (columns.length < 2) ws.getColumn(2).width = 24;
};

// Builds and downloads the workbook. Give either `sheets`, or `columns` and `rows` for a single table.
export const exportReport = async ({ filename, title, details, summary, columns, rows, note, sheets }) => {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinStock';
  workbook.created = new Date();
  const context = { title, details, business: businessName(), by: exportedBy(), stamp: stamp() };
  const list = sheets || [{ name: title, columns, rows, summary, note }];
  list.forEach((sheet) => writeSheet(workbook, sheet, context));

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}-${fileDate()}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Export with the usual messages: what was exported on success, a safe message and nothing saved on failure.
export const exportReportWithNotice = async (config, successMessage) => {
  try {
    await exportReport(config);
    notify.success(successMessage || `${config.title} exported.`);
    return true;
  } catch (error) {
    console.error('Export failed', error);
    notify.error('The file could not be created, so nothing was downloaded. Check your connection and try again.');
    return false;
  }
};

// A two-column sheet for label and value lists, such as one product's insight.
export const FIELD_COLUMNS = [{ header: 'Field', width: 30 }, { header: 'Value', type: 'auto', width: 60 }];
