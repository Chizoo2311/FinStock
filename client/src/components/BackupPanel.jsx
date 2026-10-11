import { useRef } from 'react';
import Swal from 'sweetalert2';
import { AlertTriangle, CheckCircle2, Database, DatabaseBackup, Lock, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { backupAPI } from '../services/api';
import { notify } from '../services/notify';
import SystemState, { InlineLoader, LoadingSkeleton } from './SystemState';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useCachedQuery } from '../hooks/useCachedQuery';
import { createRequestKey, getErrorMessage } from '../utils/errorMessages';
import './BackupPanel.css';

const EMPTY = { backups: [], missingSettings: [], scheduleEnabled: false, retentionDays: 30 };

const formatSize = (bytes) => {
  const value = Number(bytes || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

const formatDate = (value) => (value
  ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : 'Not recorded');

// Asks for the account password before a restore or a copy removal. Resolves to '' when cancelled.
const askPassword = async ({ title, text, confirmText }) => {
  const result = await Swal.fire({
    title, text, icon: 'warning', input: 'password', inputPlaceholder: 'Your account password',
    inputAttributes: { autocomplete: 'current-password', maxlength: '128' },
    showCancelButton: true, confirmButtonText: confirmText, cancelButtonText: 'Cancel', reverseButtons: true,
    inputValidator: (value) => (value ? undefined : 'Enter your password to continue.')
  });
  return result.isConfirmed ? result.value : '';
};

const BackupPanel = ({ enabled = true }) => {
  const read = useCachedQuery('backups', {}, backupAPI.list, { enabled, fallback: EMPTY, errorMessage: 'Backups could not be loaded. Try again.' });
  const action = useAsyncAction();
  // One key per attempt: a retry after a lost reply returns the first result instead of repeating the work.
  const keys = useRef({});
  const keyFor = (name) => (keys.current[name] ||= createRequestKey(name));
  const { backups, missingSettings, scheduleEnabled, retentionDays } = { ...EMPTY, ...read.data };

  const forbidden = read.failure?.response?.status === 403;
  const ready = missingSettings.length === 0;
  const newest = backups.find((item) => item.status === 'Completed');
  const stale = ready && newest && Date.now() - new Date(newest.completedAt).getTime() > 48 * 60 * 60 * 1000;
  const copies = backups.flatMap((item) => item.copies.map((copy) => ({ ...copy, file: item.file, backupId: item.id })));

  const perform = async (name, work, fallback) => {
    try {
      await action.run(async () => {
        if (!navigator.onLine) throw new Error('Offline');
        await work(keyFor(name));
        delete keys.current[name];
      });
    } catch (error) {
      notify.error(getErrorMessage(error, fallback));
      // The password was wrong, so nothing ran; other failures may have changed the list.
      if (error.response?.status !== 401) read.reload();
    }
  };

  const backUpNow = () => perform('backup', async (requestKey) => {
    const result = await backupAPI.create({ requestKey });
    notify.success(`Backup completed: ${result.record.file} (${formatSize(result.record.sizeBytes)}).`);
    await read.reload();
  }, 'The backup could not be completed. No backup file was kept. Check your connection and try again.');

  const restore = async (item) => {
    const currentPassword = await askPassword({
      title: 'Restore this backup to a copy?',
      text: `The backup from ${formatDate(item.completedAt)} will be restored into a separate database. Your live data is not changed. Enter your password to continue.`,
      confirmText: 'Restore to a copy'
    });
    if (!currentPassword) return;
    await perform(`restore-${item.id}`, async (requestKey) => {
      const result = await backupAPI.restoreCopy(item.id, { currentPassword, requestKey });
      notify.success(`Restored ${result.documents.toLocaleString()} records into ${result.database}. Live data was not changed.`);
      await read.reload();
    }, 'The backup could not be restored to a copy. Live data was not changed. Try again.');
  };

  const removeCopy = async (copy) => {
    const currentPassword = await askPassword({
      title: 'Remove this restored copy?',
      text: `${copy.database} will be deleted. The backup file and your live data are kept. Enter your password to continue.`,
      confirmText: 'Remove copy'
    });
    if (!currentPassword) return;
    await perform(`remove-${copy.database}`, async () => {
      await backupAPI.removeCopy({ database: copy.database, currentPassword });
      notify.success(`${copy.database} was removed.`);
      await read.reload();
    }, 'The copy could not be removed. Refresh the list to see its current state.');
  };

  if (forbidden) {
    return <SystemState state="restricted" compact icon={Lock} title="Backups are managed by the system administrator"
      message={read.failure?.response?.data?.message || 'Only the owner account named as backup administrator on the server can view, create and restore backups.'} />;
  }

  return (
    <>
      {action.processing && <InlineLoader label="Working on the backup. Keep this page open…" />}

      {!read.loading && !read.error && !ready && (
        <SystemState state="error" compact icon={AlertTriangle} title="Backups are not set up yet"
          message={`Add these settings on the server, then redeploy: ${missingSettings.join(', ')}. No backup can be created until then.`} />
      )}
      {!read.loading && !read.error && ready && !scheduleEnabled && (
        <SystemState state="error" compact icon={AlertTriangle} title="The daily backup is switched off"
          message="Add CRON_SECRET on the server to turn on the automatic daily backup. Back up now still works." />
      )}
      {stale && (
        <SystemState state="error" compact icon={AlertTriangle} title="No backup in the last two days"
          message={`The newest backup is from ${formatDate(newest.completedAt)}. Check the failed entries below, or use Back up now.`} />
      )}

      <section className="settings-table-panel backup-panel">
        <div className="backup-toolbar">
          <div className="backup-toolbar-copy">
            <h3>Backup history</h3>
            <p>Encrypted copies of the whole database, kept for {retentionDays} days. The newest backup is always kept.</p>
          </div>
          <div className="backup-toolbar-actions">
            <button type="button" className="settings-hub-secondary-btn" onClick={() => read.reload()} disabled={read.loading || read.refreshing || action.processing}>
              <RefreshCw size={16} /> Refresh
            </button>
            <button type="button" className="settings-hub-primary-btn" onClick={backUpNow} disabled={!ready || action.processing || read.loading} aria-busy={action.processing}>
              <DatabaseBackup size={16} /> {action.processing ? 'Working…' : 'Back up now'}
            </button>
          </div>
        </div>

        {read.error && <SystemState state="error" compact title="Backups could not be loaded" message={read.error} actionLabel="Retry" onAction={() => read.reload()} />}
        {read.loading ? (
          <LoadingSkeleton rows={4} compact label="Loading backups" />
        ) : read.error && backups.length === 0 ? null : backups.length === 0 ? (
          <SystemState state="empty" compact icon={Database} title="No backups yet"
            message={ready ? 'The first backup is created by the daily schedule, or you can create one now.' : 'Finish the server settings above to create the first backup.'}
            actionLabel={ready ? 'Back up now' : undefined} onAction={ready ? backUpNow : undefined} actionIcon={DatabaseBackup} />
        ) : (
          <div className="settings-table-scroll">
            <table className="settings-hub-table backup-table">
              <thead><tr><th>Date</th><th>Source</th><th>Status</th><th>Records</th><th>Size</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {backups.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{formatDate(item.completedAt || item.startedAt)}</strong>
                      {item.file && <small className="backup-file">{item.file}</small>}
                      {item.error && <small className="backup-error">{item.error}</small>}
                    </td>
                    <td>{item.trigger === 'Scheduled' ? 'Daily schedule' : (item.requestedBy || 'Manual')}</td>
                    <td><span className={`backup-status ${item.status.toLowerCase()}`}>
                      {item.status === 'Completed' && <CheckCircle2 size={14} />}{item.status === 'Expired' ? 'Removed after retention' : item.status}
                    </span></td>
                    <td>{item.status === 'Completed' || item.status === 'Expired' ? item.documents.toLocaleString() : '—'}</td>
                    <td>{item.sizeBytes ? formatSize(item.sizeBytes) : '—'}</td>
                    <td className="backup-actions">
                      {item.status === 'Completed' && (
                        <button type="button" className="settings-hub-secondary-btn" onClick={() => restore(item)} disabled={action.processing || item.restoring}>
                          <RotateCcw size={15} /> {item.restoring ? 'Restoring…' : 'Restore to a copy'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {copies.length > 0 && (
        <section className="settings-table-panel backup-panel">
          <div className="backup-toolbar">
            <div className="backup-toolbar-copy">
              <h3>Restored copies</h3>
              <p>Separate databases to check a backup. They take database storage, so remove a copy when you are done with it.</p>
            </div>
          </div>
          <div className="settings-table-scroll">
            <table className="settings-hub-table backup-table">
              <thead><tr><th>Copy database</th><th>From backup</th><th>Restored</th><th>Records</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {copies.map((copy) => (
                  <tr key={copy.database}>
                    <td><strong>{copy.database}</strong>{copy.warnings.map((warning) => <small key={warning} className="backup-file">{warning}</small>)}</td>
                    <td>{copy.file}</td>
                    <td>{formatDate(copy.restoredAt)}<small className="backup-file">{copy.restoredBy}</small></td>
                    <td>{Number(copy.documents || 0).toLocaleString()}</td>
                    <td className="backup-actions">
                      <button type="button" className="settings-hub-danger-btn" onClick={() => removeCopy(copy)} disabled={action.processing}>
                        <Trash2 size={15} /> Remove copy
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
};

export default BackupPanel;
