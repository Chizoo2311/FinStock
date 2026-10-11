jest.mock('../models/User', () => ({ findById: jest.fn(), find: jest.fn() }));
jest.mock('../utils/auditLog', () => ({ safeAuditLog: jest.fn().mockResolvedValue(null) }));
jest.mock('../utils/mailer', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));
jest.mock('../utils/backupService', () => ({
  runBackup: jest.fn(), cleanupExpired: jest.fn(), restoreToCopy: jest.fn(), removeCopy: jest.fn(),
  listBackups: jest.fn(), missingConfig: jest.fn(() => []), retentionDays: jest.fn(() => 30)
}));

const User = require('../models/User');
const backups = require('../utils/backupService');
const { safeAuditLog } = require('../utils/auditLog');
const { sendEmail } = require('../utils/mailer');
const controller = require('../controllers/backupController');

const response = () => {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  return res;
};
const withPassword = (matches) => User.findById.mockReturnValue({
  select: jest.fn().mockResolvedValue({ comparePassword: jest.fn().mockResolvedValue(matches) })
});
const saved = { ...process.env };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  process.env.BACKUP_ADMIN_EMAILS = 'Owner@Example.com, second@example.com';
  process.env.CRON_SECRET = 'a-long-random-cron-secret';
  User.find.mockReturnValue({ select: () => ({ lean: async () => [{ _id: 'owner-1' }] }) });
});
afterEach(() => { process.env = { ...saved }; jest.restoreAllMocks(); });

describe('who may manage backups', () => {
  test.each([
    [{ email: 'owner@example.com' }, true],
    [{ ownerEmailAddress: 'SECOND@example.com' }, true],
    [{ email: 'other-owner@example.com' }, false],
    [{}, false]
  ])('%o', (user, allowed) => {
    const res = response();
    const next = jest.fn();
    controller.requireBackupAdmin({ user }, res, next);
    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
    if (!allowed) expect(res.status).toHaveBeenCalledWith(403);
  });

  test('nobody is allowed when no administrator is configured', () => {
    delete process.env.BACKUP_ADMIN_EMAILS;
    const res = response();
    const next = jest.fn();
    controller.requireBackupAdmin({ user: { email: 'owner@example.com' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});

describe('restore and copy removal need the current password', () => {
  const req = () => ({ user: { id: 'u1', fullName: 'Store Owner' }, params: { id: '64a000000000000000000001' },
    body: { currentPassword: 'x', requestKey: 'restore-12345', database: 'finstock_rst_261011093012' } });

  test('a wrong password changes nothing', async () => {
    withPassword(false);
    const res = response();
    await controller.restoreCopy(req(), res);
    await controller.removeCopy(req(), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(backups.restoreToCopy).not.toHaveBeenCalled();
    expect(backups.removeCopy).not.toHaveBeenCalled();
    expect(safeAuditLog).not.toHaveBeenCalled();
  });

  test('a correct password restores to a copy and records it once', async () => {
    withPassword(true);
    backups.restoreToCopy.mockResolvedValue({ record: { file: 'a.fsbk' }, database: 'finstock_rst_261011093012', documents: 10, duplicate: false });
    const res = response();
    await controller.restoreCopy(req(), res);
    expect(backups.restoreToCopy).toHaveBeenCalledWith({ id: '64a000000000000000000001', restoredBy: 'Store Owner', requestKey: 'restore-12345' });
    expect(safeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ entity: 'Backup', action: 'Restore' }));

    safeAuditLog.mockClear();
    backups.restoreToCopy.mockResolvedValue({ record: { file: 'a.fsbk' }, database: 'finstock_rst_261011093012', documents: 10, duplicate: true });
    await controller.restoreCopy(req(), response());
    expect(safeAuditLog).not.toHaveBeenCalled();
  });

  test('a failure reports the safe message from the service', async () => {
    withPassword(true);
    backups.restoreToCopy.mockRejectedValue(Object.assign(new Error('No copy was kept and live data was not changed.'), { status: 502 }));
    const res = response();
    await controller.restoreCopy(req(), res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith({ message: 'No copy was kept and live data was not changed.' });
  });
});

describe('scheduled backup endpoint', () => {
  const call = async (authorization) => {
    const res = response();
    await controller.scheduled({ headers: authorization ? { authorization } : {} }, res);
    return res;
  };

  test('refuses a missing or wrong secret without running anything', async () => {
    expect((await call()).status).toHaveBeenCalledWith(401);
    expect((await call('Bearer wrong')).status).toHaveBeenCalledWith(401);
    expect(backups.runBackup).not.toHaveBeenCalled();
    expect(backups.cleanupExpired).not.toHaveBeenCalled();
  });

  test('is switched off when no secret is configured', async () => {
    delete process.env.CRON_SECRET;
    expect((await call('Bearer anything')).status).toHaveBeenCalledWith(503);
    expect(backups.runBackup).not.toHaveBeenCalled();
  });

  test('runs the backup, then the cleanup, and writes the audit entry', async () => {
    backups.runBackup.mockResolvedValue({ record: { status: 'Completed', file: 'a.fsbk', sizeBytes: 100, documents: 5 } });
    backups.cleanupExpired.mockResolvedValue({ removed: 2, failed: 0 });
    const res = await call('Bearer a-long-random-cron-secret');
    expect(backups.runBackup).toHaveBeenCalledWith({ trigger: 'Scheduled', requestedBy: 'Daily schedule' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ backup: { status: 'Completed', file: 'a.fsbk', sizeBytes: 100, documents: 5 }, cleanup: { removed: 2, failed: 0 } });
    expect(safeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'owner-1', entity: 'Backup', action: 'Create' }));
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('a failed backup is reported as a failure and old backups are still cleaned up', async () => {
    backups.runBackup.mockRejectedValue(Object.assign(new Error('The backup could not be completed. No backup file was kept. Try again.'), { status: 502 }));
    backups.cleanupExpired.mockResolvedValue({ removed: 0, failed: 0 });
    const res = await call('Bearer a-long-random-cron-secret');
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json.mock.calls[0][0].backup.status).toBe('Failed');
    expect(backups.cleanupExpired).toHaveBeenCalled();
    // Every backup administrator is told, with the reason and no secret.
    expect(sendEmail.mock.calls.map(([mail]) => mail.to)).toEqual(['owner@example.com', 'second@example.com']);
    expect(sendEmail.mock.calls[0][0].text).toMatch(/did not complete[\s\S]*No backup file was kept/);
    expect(res.json.mock.calls[0][0].alertSent).toBe(true);
  });

  test('a backup that is already running sends no alert', async () => {
    backups.runBackup.mockRejectedValue(Object.assign(new Error('A backup is already running.'), { status: 409 }));
    backups.cleanupExpired.mockResolvedValue({ removed: 0, failed: 0 });
    const res = await call('Bearer a-long-random-cron-secret');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('a failed email does not hide the backup result', async () => {
    backups.runBackup.mockRejectedValue(Object.assign(new Error('The backup could not be completed.'), { status: 502 }));
    backups.cleanupExpired.mockResolvedValue({ removed: 0, failed: 0 });
    sendEmail.mockRejectedValue(new Error('mail server down'));
    const res = await call('Bearer a-long-random-cron-secret');
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json.mock.calls[0][0].alertSent).toBe(false);
  });
});
