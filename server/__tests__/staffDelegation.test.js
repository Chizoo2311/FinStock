const { _test: { delegationProblem } } = require('../controllers/userController');

const ownerReq = { user: { id: 'o1', role: 'admin', accountType: 'owner', permissions: {} } };
const clerkReq = { user: { id: 's1', role: 'employee', accountType: 'staff', ownerId: 'o1', permissions: { userManagement: true, pointOfSale: true } } };

test('the owner may give any access and any role name', () => {
  expect(delegationProblem(ownerReq, { paymentsCash: true, settings: true }, 'Manager')).toBeNull();
});

test('a staff member may give only access they hold', () => {
  expect(delegationProblem(clerkReq, { pointOfSale: true, settingsAccountsSecurity: true }, 'Cashier')).toBeNull();
  expect(delegationProblem(clerkReq, { pointOfSale: true, paymentsCash: true, settings: true }, 'Cashier'))
    .toMatch(/Not allowed: paymentsCash, settings/);
});

test('access the account already had is not a new grant', () => {
  const existing = { permissions: { paymentsCash: true }, customRoleName: 'Cashier' };
  expect(delegationProblem(clerkReq, { pointOfSale: true, paymentsCash: true }, undefined, existing)).toBeNull();
});

test('only the owner can name someone Manager or Supervisor, which allows approving replacements', () => {
  expect(delegationProblem(clerkReq, { pointOfSale: true }, ' manager ')).toMatch(/Only the owner/);
  expect(delegationProblem(clerkReq, { pointOfSale: true }, 'Supervisor')).toMatch(/Only the owner/);
  // Keeping a name the owner already gave is allowed.
  expect(delegationProblem(clerkReq, { pointOfSale: true }, 'Manager', { permissions: {}, customRoleName: 'Manager' })).toBeNull();
});

test('report sections the staff member cannot see cannot be handed out', () => {
  const reportsClerk = { user: { ...clerkReq.user, permissions: { ...clerkReq.user.permissions, salesReports: true, reportAccess: { salesReports: { summary: true } } } } };
  const problem = delegationProblem(reportsClerk, { salesReports: true, reportAccess: { salesReports: { summary: true, insights: true } } }, 'Clerk');
  expect(problem).toMatch(/salesReports\.insights/);
});
