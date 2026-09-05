export const NOTIFICATION_SYNC_EVENT = 'finstock:notifications-changed';
export const NOTIFICATION_SYNC_STORAGE_KEY = 'finstock:notifications-changed-at';

export const emitNotificationSync = () => {
  if (typeof window === 'undefined') return;
  const changedAt = String(Date.now());
  window.dispatchEvent(new CustomEvent(NOTIFICATION_SYNC_EVENT, { detail: { changedAt } }));
  try {
    window.localStorage.setItem(NOTIFICATION_SYNC_STORAGE_KEY, changedAt);
  } catch {
    // Same-tab updates still work when browser storage is unavailable.
  }
};
