const UNSAFE_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META']);

export const sanitizePrintableHtml = (html) => {
  const template = document.createElement('template');
  template.innerHTML = String(html || '');

  template.content.querySelectorAll('*').forEach((node) => {
    if (UNSAFE_TAGS.has(node.tagName)) {
      node.remove();
      return;
    }

    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = String(attribute.value || '').trim().toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'src') && value.startsWith('javascript:'))) {
        node.removeAttribute(attribute.name);
      }
    });
  });

  return template.innerHTML;
};

// Where a receipt may be printed on the 58mm page, in millimetres from the left edge of the page.
// Thermal printers do not print the whole paper width and each model starts at a different place, so the
// area is measured once per computer with the alignment test (Settings > Branding) and kept on that computer.
// The default fits the printer the first receipts were checked on.
const RECEIPT_AREA_KEY = 'finstock.receiptPrintArea';
export const RECEIPT_PAGE_MM = 58;
export const DEFAULT_RECEIPT_AREA = { left: 5.5, width: 43 };

const validArea = (area) => {
  const left = Number(area?.left);
  const width = Number(area?.width);
  return Number.isFinite(left) && Number.isFinite(width) && left >= 0 && width >= 30 && left + width <= RECEIPT_PAGE_MM
    ? { left, width } : null;
};

export const getReceiptArea = () => {
  try { return validArea(JSON.parse(localStorage.getItem(RECEIPT_AREA_KEY))) || DEFAULT_RECEIPT_AREA; }
  catch { return DEFAULT_RECEIPT_AREA; }
};

// first and last are the lowest and highest numbers that printed completely on the alignment test.
// Half a millimetre is kept clear on each side. Returns the saved area, or null when the numbers cannot be right.
export const saveReceiptAreaFromTest = (first, last) => {
  const area = validArea({ left: Number(first) + 0.5, width: Number(last) - Number(first) - 1 });
  if (!area) return null;
  try { localStorage.setItem(RECEIPT_AREA_KEY, JSON.stringify(area)); } catch { return null; }
  return area;
};

export const resetReceiptArea = () => {
  try { localStorage.removeItem(RECEIPT_AREA_KEY); } catch { /* Nothing was saved. */ }
  return DEFAULT_RECEIPT_AREA;
};

// CSS for the body of a receipt print: placed and sized to the measured area.
export const receiptBodyBox = () => {
  const { left, width } = getReceiptArea();
  return `width:${width}mm;margin:0 0 0 ${left}mm;padding:2mm 0 10mm;`;
};

// Prints a ruler across the full page: a tick every millimetre and a number every 2mm, on two rows so the
// numbers do not touch. Whatever the printer cannot reach is simply missing from the paper.
export const printReceiptAlignmentTest = () => {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const marks = [];
  for (let mm = 0; mm <= RECEIPT_PAGE_MM; mm += 1) {
    const labelled = mm % 2 === 0;
    marks.push(`<i style="left:${mm}mm;height:${labelled ? 3.5 : 2}mm"></i>`);
    if (labelled) marks.push(`<b style="left:${mm}mm;top:${mm % 4 === 0 ? 4 : 7.5}mm">${mm}</b>`);
  }
  const strip = `<div class="strip">${marks.join('')}</div>`;
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Receipt alignment test</title><style>
    @page{size:${RECEIPT_PAGE_MM}mm auto;margin:0}
    *{margin:0;padding:0;box-sizing:border-box}
    html,body{width:${RECEIPT_PAGE_MM}mm;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}
    .strip{position:relative;width:${RECEIPT_PAGE_MM}mm;height:13mm;margin-top:4mm}
    .strip i{position:absolute;top:0;width:0;border-left:.25mm solid #000}
    .strip b{position:absolute;transform:translateX(-50%);font-size:6.5px;line-height:1;font-weight:700}
    .end{height:10mm}
  </style></head><body>${strip}${strip}<div class="end"></div></body></html>`);
  doc.close();
  const remove = () => window.setTimeout(() => frame.remove(), 500);
  frame.contentWindow.addEventListener('afterprint', remove, { once: true });
  window.setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    window.setTimeout(remove, 60000);
  }, 100);
};
