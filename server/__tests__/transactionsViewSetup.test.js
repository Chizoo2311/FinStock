const { ensureTransactionsView, pipeline } = require('../utils/transactionsView');

const fakeDb = ({ existing, collMod }) => {
  const db = {
    dropped: 0, created: [],
    listCollections: () => ({ next: async () => existing }),
    command: jest.fn(collMod),
    collection: () => ({ drop: async () => { db.dropped += 1; } }),
    createCollection: jest.fn(async (name, options) => { db.created.push({ name, ...options }); })
  };
  return db;
};
const outdated = { type: 'view', options: { viewOn: 'sales', pipeline: [{ $match: { old: true } }] } };

test('rebuilds the view when the database user may not change it in place', async () => {
  const denied = Object.assign(new Error('user is not allowed to do action [collMod] on [finstock.transactions]'), { code: 8000 });
  const db = fakeDb({ existing: outdated, collMod: async () => { throw denied; } });
  await ensureTransactionsView(db);
  expect(db.dropped).toBe(1);
  expect(db.created).toEqual([{ name: 'transactions', viewOn: 'sales', pipeline }]);
});

test('updates in place when that is allowed, and does nothing when the view is current', async () => {
  const allowed = fakeDb({ existing: outdated, collMod: async () => ({ ok: 1 }) });
  await ensureTransactionsView(allowed);
  expect(allowed.dropped).toBe(0);
  expect(allowed.createCollection).not.toHaveBeenCalled();

  const current = fakeDb({ existing: { type: 'view', options: { viewOn: 'sales', pipeline: JSON.parse(JSON.stringify(pipeline)) } }, collMod: async () => ({ ok: 1 }) });
  await ensureTransactionsView(current);
  expect(current.command).not.toHaveBeenCalled();
});

test('never drops a real collection, an unrelated view, or after an unexpected error', async () => {
  const real = fakeDb({ existing: { type: 'collection', options: {} }, collMod: async () => ({ ok: 1 }) });
  await expect(ensureTransactionsView(real)).rejects.toThrow(/not the expected view/);
  const other = fakeDb({ existing: { type: 'view', options: { viewOn: 'products', pipeline: [] } }, collMod: async () => ({ ok: 1 }) });
  await expect(ensureTransactionsView(other)).rejects.toThrow(/not the expected view/);
  const broken = fakeDb({ existing: outdated, collMod: async () => { throw Object.assign(new Error('network timeout'), { code: 89 }); } });
  await expect(ensureTransactionsView(broken)).rejects.toThrow(/network timeout/);
  expect(real.dropped + other.dropped + broken.dropped).toBe(0);
});
