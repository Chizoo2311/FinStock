import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor, LogOut } from 'lucide-react';
import { authAPI } from '../services/api';
import { queryClient } from '../services/queryCache';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { getErrorMessage } from '../utils/errorMessages';
import SystemState, { InlineLoader, ProcessingButton } from './SystemState';
import './ActiveSessions.css';
import { notify } from '../services/notify';

export default function ActiveSessions() {
  const [sessions, setSessions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const generation = useRef(0);
  const action = useAsyncAction();
  const reload = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setError('');
    try {
      const result = await authAPI.getActiveSessions();
      if (!Array.isArray(result.sessions) || result.sessions.some(row => !row.id || !Number.isFinite(Date.parse(row.lastActiveAt)))) throw new Error('Incomplete session list');
      if (generation.current === current) setSessions(result.sessions);
    } catch (failure) {
      if (generation.current === current) {
        if ([401, 403].includes(failure.response?.status)) setSessions(null);
        setError(getErrorMessage(failure, 'Sessions could not be loaded. Refresh and retry.'));
      }
    } finally { if (generation.current === current) setLoading(false); }
  }, []);
  useEffect(() => { reload(); return () => { generation.current += 1; }; }, [reload]);
  const revoke = id => action.run(async () => {
    setPending(id); setError(''); setSuccess('');
    try {
      const result = await authAPI.signOutSession(id);
      if (result.id !== id) throw new Error('Incomplete sign-out response');
      if (result.signedOutCurrent) {
        localStorage.removeItem('user'); sessionStorage.removeItem('user'); queryClient.clear();
        window.location.assign('/login'); return;
      }
      setSessions(rows => rows?.filter(row => row.id !== id));
      setConfirm(null); setSuccess('The selected session has been signed out.');
    } catch (failure) {
      if ([401, 403].includes(failure.response?.status)) setSessions(null);
      notify.error(getErrorMessage(failure, 'Sign-out could not be confirmed. Refresh the list before retrying.'));
    } finally { setPending(null); }
  });
  return <section className="settings-hub-panel active-sessions" aria-labelledby="active-sessions-heading">
    <div className="active-sessions-header"><div><h3 id="active-sessions-heading">Active Sessions</h3>
      <p>Review your signed-in browsers and sign out any you do not recognize.</p></div>
      <button type="button" className="session-signout" disabled={loading || action.processing || !sessions?.length} onClick={() => setConfirm('all')}><LogOut size={15} />Sign out all sessions</button></div>
    <p className="session-help">Sessions appear after signing in or using the app. Location is not tracked. Trusted devices are managed separately below.</p>
    <ProcessingButton className="settings-hub-secondary-btn" processing={loading} processingLabel="Refreshing…" disabled={action.processing} onClick={reload}>Refresh sessions</ProcessingButton>
    {success && <SystemState compact state="success" title="Session signed out" message={success} />}
    {error && <SystemState compact state="error" title="Check active sessions" message={error} actionLabel={!loading && !action.processing ? 'Refresh and retry' : undefined} onAction={reload} />}
    {loading && sessions === null && <InlineLoader label="Loading active sessions" />}
    {!loading && !error && sessions?.length === 0 && <SystemState compact state="empty" title="No active sessions found" message="Refresh to check for recently active browsers." actionLabel="Refresh sessions" onAction={reload} />}
    {confirm && <div className="session-confirm" role="alert">
      <p>{confirm === 'all' ? 'Sign out every session, including this browser? Trusted devices will remain trusted.' : 'Sign out this session? If it is this browser, you will return to login.'}</p>
      <ProcessingButton className="session-signout" processing={pending === confirm} processingLabel="Signing out…" disabled={action.processing} onClick={() => revoke(confirm)}>Confirm sign out</ProcessingButton>
      <button type="button" className="settings-hub-secondary-btn" disabled={action.processing} onClick={() => setConfirm(null)}>Cancel</button>
    </div>}
    <div className="active-session-list">{sessions?.map(row => <article className="active-session-card" key={row.id}>
      <div className="active-session-title"><strong><Monitor size={18} />{row.label || 'Browser session'}</strong>{row.current && <span className="current-session-badge">Current session</span>}</div>
      <dl><div><dt>Device details</dt><dd>{row.deviceDetails || row.label || 'Not available'}</dd></div>
        <div><dt>IP address</dt><dd>{row.ipAddress || 'Unknown'}</dd></div>
        <div><dt>Last activity</dt><dd>{new Date(row.lastActiveAt).toLocaleString()}</dd></div>
        <div><dt>Location</dt><dd>{row.location || 'Unknown'}</dd></div></dl>
      <button type="button" className="session-signout" disabled={loading || action.processing} onClick={() => setConfirm(row.id)}>Sign out{row.current ? ' this session' : ''}</button>
    </article>)}</div>
  </section>;
}
