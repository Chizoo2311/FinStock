const reports = require('../../shared/reportPermissions.json');
const isStaffAccount = user => user?.accountType === 'staff' || ['employee', 'staff'].includes(user?.role)
  || Boolean(user?.ownerId && String(user.ownerId) !== String(user.id || user._id));

function canReport(user, report, section) {
  if (!isStaffAccount(user) && ['admin', 'owner'].includes(user?.role)) return true;
  const permissions = user?.permissions || {};
  if (permissions[report] !== true || !reports[report]?.sections[section]) return false;
  const explicit = permissions.reportAccess?.[report];
  return explicit ? explicit[section] === true : true;
}
function validateReportPermissions(permissions) {
  if (!permissions || typeof permissions !== 'object' || Array.isArray(permissions)) throw new Error('Permissions must be an object');
  for (const [key, value] of Object.entries(permissions)) {
    if (key !== 'reportAccess' && typeof value !== 'boolean') throw new Error('Permission values must be true or false');
  }
  if (permissions.reportAccess === undefined) return true;
  if (!permissions.reportAccess || typeof permissions.reportAccess !== 'object' || Array.isArray(permissions.reportAccess)) throw new Error('Invalid report permissions');
  for (const [report, sections] of Object.entries(permissions.reportAccess)) {
    if (!reports[report] || !sections || typeof sections !== 'object' || Array.isArray(sections)) throw new Error('Unknown report permissions');
    for (const [key, value] of Object.entries(sections)) {
      if (!reports[report].sections[key] || typeof value !== 'boolean') throw new Error('Invalid report section');
    }
  }
  return true;
}
function normalizeReportPermissions(permissions = {}) {
  validateReportPermissions(permissions);
  const result = { ...permissions };
  if (permissions.reportAccess) {
    result.reportAccess = {};
    for (const [report, sections] of Object.entries(permissions.reportAccess)) {
      const enabled = permissions[report] === true && Object.keys(reports[report].sections).some(key => key !== 'export' && sections[key] === true);
      result[report] = enabled;
      result.reportAccess[report] = Object.fromEntries(Object.keys(reports[report].sections).map(key => [key, enabled && sections[key] === true]));
    }
  }
  return result;
}
const requireReportSection = (report, section) => (req, res, next) => canReport(req.user, report, section)
  ? next() : res.status(403).json({ message: 'You do not have access to this report section.' });
const requireReportSource = (report, sections, alternatives = []) => (req, res, next) => {
  if (sections.some(section => canReport(req.user, report, section)) || alternatives.some(key => req.user?.permissions?.[key] === true)) return next();
  return res.status(403).json({ message: 'You do not have access to this report data.' });
};
module.exports = { reports, canReport, validateReportPermissions, normalizeReportPermissions, requireReportSection, requireReportSource };
