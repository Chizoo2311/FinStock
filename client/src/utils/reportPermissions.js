import reports from '../../../shared/reportPermissions.json';

export { reports };
export function reportSections(permissions, report) {
  const explicit = permissions?.reportAccess?.[report];
  return Object.fromEntries(Object.keys(reports[report].sections).map(key => [key,
    permissions?.[report] === true && (explicit ? explicit[key] === true : true)
  ]));
}
export function withReportSections(permissions, report, sections) {
  const enabled = Object.keys(reports[report].sections).some(key => key !== 'export' && sections[key] === true);
  return { ...permissions, [report]: enabled, reportAccess: { ...permissions.reportAccess,
    [report]: Object.fromEntries(Object.keys(reports[report].sections).map(key => [key, enabled && sections[key] === true]))
  } };
}
export function currentReportAccess(report) {
  let user;
  try { user = JSON.parse(localStorage.getItem('user') || '{}'); } catch { user = {}; }
  const id = String(user.id || user._id || '');
  const owner = ['admin', 'owner'].includes(user.role) && user.accountType !== 'staff'
    && (!user.ownerId || String(user.ownerId) === id);
  return owner ? Object.fromEntries(Object.keys(reports[report].sections).map(key => [key, true]))
    : reportSections(user.permissions, report);
}
