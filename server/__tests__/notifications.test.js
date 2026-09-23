jest.mock('../models/Notification', () => ({
  updateOne: jest.fn(() => Promise.resolve({ acknowledged: true })),
  updateMany: jest.fn(() => Promise.resolve({ acknowledged: true }))
}));
jest.mock('../models/User', () => ({ find: jest.fn() }));
jest.mock('../models/Product', () => ({ find: jest.fn() }));

const Notification = require('../models/Notification');
const User = require('../models/User');
const Product = require('../models/Product');
const {
  backfillExistingNotifications,
  createForAuthorizedUsers,
  hasPermission
} = require('../utils/notifications');

const findUsers = (users) => {
  User.find.mockReturnValue({
    select: () => ({ lean: async () => users })
  });
};

describe('persistent notification service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('uses permissions instead of hard-coded role names', () => {
    expect(hasPermission({ role: 'owner' }, 'userManagement')).toBe(true);
    expect(hasPermission({ role: 'employee', permissions: { inventoryStatus: true } }, 'inventoryStatus')).toBe(true);
    expect(hasPermission({ role: 'employee', permissions: { inventoryStatus: false } }, 'inventoryStatus')).toBe(false);
    expect(hasPermission({ role: 'employee', permissions: { settingsBranding: true } }, 'settings')).toBe(true);
  });

  test('creates one recipient-specific upsert for each authorized user', async () => {
    findUsers([
      { _id: 'owner-1', role: 'owner', permissions: {} },
      { _id: 'staff-1', role: 'employee', permissions: { transactions: true } },
      { _id: 'staff-2', role: 'employee', permissions: { transactions: false } }
    ]);

    await createForAuthorizedUsers({
      ownerId: 'owner-1',
      permissionKey: 'transactions',
      category: 'sales',
      eventType: 'sale_completed',
      relatedModule: 'Transactions',
      title: 'Cash Sale Completed',
      dedupeKey: 'sale-completed:sale-1'
    });

    expect(Notification.updateOne).toHaveBeenCalledTimes(2);
    expect(Notification.updateOne).toHaveBeenCalledWith(
      { $or: [
        { dedupeRecipientKey: 'owner-1:sale-completed:sale-1' },
        { recipientId: 'owner-1', dedupeKey: 'sale-completed:sale-1', resolvedAt: null }
      ] },
      expect.objectContaining({
        $set: { dedupeRecipientKey: 'owner-1:sale-completed:sale-1' },
        $setOnInsert: expect.objectContaining({
          ownerId: 'owner-1',
          recipientId: 'owner-1',
          eventType: 'sale_completed'
        })
      }),
      { upsert: true }
    );
    for (const [, update] of Notification.updateOne.mock.calls) {
      expect(update.$setOnInsert).not.toHaveProperty('dedupeRecipientKey');
    }
  });

  test('backfills only real current inventory alerts with specific content', async () => {
    Product.find.mockReturnValue({
      sort: () => ({
        limit: () => ({
          lean: async () => [{
            _id: 'product-1',
            name: 'Portland Cement (40kg)',
            sku: 'CEM-40',
            stock: 5,
            reorderLevel: 5,
            status: 'Low Stock',
            updatedAt: new Date('2026-09-05T01:00:00Z')
          }]
        })
      })
    });

    await backfillExistingNotifications({
      ownerId: 'owner-backfill',
      user: { _id: 'staff-backfill', role: 'employee', permissions: { inventoryStatus: true } }
    });

    const inserted = Notification.updateOne.mock.calls[0][1].$setOnInsert;
    expect(inserted.eventType).toBe('inventory_low_stock');
    expect(inserted.title).toBe('Low Stock Alert');
    expect(inserted.description).toContain('Portland Cement (40kg)');
    expect(inserted.description).toContain('5 units remaining');
    expect(inserted.description).not.toContain('A relevant system update was recorded');
    expect(inserted.route).toContain('inventory-status');
  });
});
