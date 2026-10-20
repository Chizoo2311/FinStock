const router = require('../routes/products');
const { hideCostForSalesStaff } = router._test;

const run = (user, body) => {
  let sent;
  const res = { json: (value) => { sent = value; return res; } };
  hideCostForSalesStaff({ user }, res, () => {});
  res.json(body);
  return sent;
};
const body = { products: [{ name: 'Tile', price: 20, cost: 12, stock: 5, suppliers: [{ name: 'Alpha', cost: 11 }] }] };

test('sales-only staff see prices and stock but not cost', () => {
  const shown = run({ role: 'employee', accountType: 'staff', permissions: { pointOfSale: true, transactions: true } }, body);
  expect(shown.products[0]).toEqual({ name: 'Tile', price: 20, stock: 5, suppliers: [{ name: 'Alpha' }] });
  expect(run({ role: 'employee', accountType: 'staff', permissions: { pointOfSale: true } }, { product: body.products[0] }).product.cost).toBeUndefined();
});

test('the owner and inventory or purchasing staff still see cost', () => {
  expect(run({ id: 'o', role: 'admin', accountType: 'owner' }, body).products[0].cost).toBe(12);
  for (const key of ['productCatalog', 'stockManagement', 'inventoryStatus', 'inventoryReports', 'supplyProcurement']) {
    expect(run({ role: 'employee', accountType: 'staff', permissions: { pointOfSale: true, [key]: true } }, body).products[0].cost).toBe(12);
  }
});
