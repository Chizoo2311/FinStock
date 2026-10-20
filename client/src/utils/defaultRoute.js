// The first screen a person may open: the dashboard for the owner, otherwise the first module their
// permissions allow, in sidebar order. Used after sign-in and when a page is not available.
export const getDefaultOwnerRoute = (user) => {
  const normalizedRole = String(user?.role || '').toLowerCase();
  if (normalizedRole === 'admin' || normalizedRole === 'owner') {
    return '/dashboard';
  }

  const permissions = user?.permissions || {};
  const orderedRoutes = [
    ['dashboard', '/dashboard'],
    ['productCatalog', '/inventory/product-catalog'],
    ['stockManagement', '/inventory/stock-management'],
    ['inventoryStatus', '/inventory/inventory-status'],
    ['supplyProcurement', '/inventory/supply-procurement'],
    ['inventoryReports', '/inventory/inventory-reports'],
    ['pointOfSale', '/sales/point-of-sale'],
    ['transactions', '/sales/transactions'],
    ['returnsRefunds', '/sales/returns-refunds'],
    ['paymentsCash', '/sales/payments-cash'],
    ['salesReports', '/sales/sales-reports'],
    ['userManagement', '/user-management'],
    ['settingsAccountsSecurity', '/settings?tab=account'],
    ['settings', '/settings']
  ];

  const match = orderedRoutes.find(([permissionKey]) => Boolean(permissions[permissionKey]));
  return match?.[1] || '/settings?tab=account';
};
