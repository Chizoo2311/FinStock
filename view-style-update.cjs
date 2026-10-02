const fs = require('node:fs');
const path = require('node:path');
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!file.endsWith('.jsx') || entry.name === 'PointOfSale.jsx') continue;
    const original = fs.readFileSync(file, 'utf8');
    let updated = original.replace(/<Eye\b[^>]*?\/>/g, match => {
      if (entry.name === 'SettingsHub.jsx' && !match.includes('size={18}')) return match;
      return '<Eye className="finstock-view-icon" size={16} aria-hidden="true" />';
    });
    if (entry.name === 'AuditLog.jsx') {
      updated = updated.replace('Calendar, ChevronRight,', 'Calendar, Eye,')
        .replace('className="audit-view-btn" onClick', 'className="audit-view-btn" type="button" title="View activity details" aria-label="View activity details" onClick')
        .replace('View <ChevronRight size={16} />', '<Eye className="finstock-view-icon" size={16} aria-hidden="true" />');
    }
    if (updated !== original) { fs.writeFileSync(file, updated); console.log(file); }
  }
}
walk('client/src/pages/owner');
