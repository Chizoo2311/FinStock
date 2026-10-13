import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { authAPI } from '../services/api';
import { useAsyncAction } from '../hooks/useAsyncAction';
import SystemState from './SystemState';
import { getErrorMessage } from '../utils/errorMessages';
import { idleState, idleLimit, WARNING_SECONDS } from '../utils/idleSession.mjs';
import './IdleSessionGuard.css';

// Pages a signed-out visitor may read. An expired session is ended quietly
// here instead of locking the page and sending the visitor to the login form.
const PUBLIC_PATHS = ['/', '/features', '/forgot-password', '/DoctorX', '/get-started'];

export default function IdleSessionGuard() {
  const { pathname } = useLocation();
  let user = null;
  try { user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || 'null'); } catch { /* Signed out */ }
  const id = user?._id || user?.id;
  const role = user?.role;
  const active = Boolean(id) && pathname !== '/login';
  const isPublic = PUBLIC_PATHS.includes(pathname);
  const dialog = useRef(null);
  const controls = useRef({});
  const [view, setView] = useState(null);
  const [, setSignedOut] = useState(0);
  const { run, processing, error } = useAsyncAction();

  useEffect(() => {
    if (!active) return;
    const key = `finstock-idle:${id}`;
    let locked = false;
    let attempted = false;
    let stopped = false;
    // Stays quiet on public pages unless sign out fails and needs a retry.
    let quiet = isPublic;
    let memory = Date.now();
    const read = () => { try { return Number(localStorage.getItem(key)) || memory; } catch { return memory; } };
    const write = value => { memory = value; try { localStorage.setItem(key, String(value)); } catch { /* Local timer still works. */ } };
    if (!localStorage.getItem(key)) write(memory);
    const finish = () => {
      localStorage.removeItem('user');
      sessionStorage.removeItem('user');
      localStorage.removeItem(key);
      if (isPublic) {
        setView(null);
        setSignedOut(count => count + 1);
        return;
      }
      window.location.replace('/login');
    };
    const end = async () => {
      locked = true;
      attempted = true;
      write(Date.now() - idleLimit(role) - WARNING_SECONDS * 1000);
      if (!quiet) setView({ expired: true, seconds: 0 });
      try {
        await run(async () => {
          try { await authAPI.logout(); }
          catch (failure) { if (failure.response?.status !== 401) throw failure; }
          finish();
        });
      } catch {
        // Keep the screen locked with a recovery action.
        quiet = false;
        setView({ expired: true, seconds: 0 });
      }
    };
    const tick = () => {
      if (stopped) return;
      const state = idleState(read(), role);
      if (state.expired || locked) {
        locked = true;
        if (!quiet) setView({ expired: true, seconds: 0 });
        if (!attempted) void end();
      } else setView(state.warning ? state : null);
    };
    const activity = event => {
      if (!event.isTrusted || document.visibilityState !== 'visible' || locked) return;
      const previous = read();
      const state = idleState(previous, role);
      if (state.warning) { tick(); return; }
      if (Date.now() - previous > 1000) write(Date.now());
    };
    const resume = () => {
      if (locked || idleState(read(), role).expired) { tick(); return; }
      write(Date.now());
      setView(null);
    };
    const storage = event => {
      if (event.key === 'user' && !event.newValue) {
        if (isPublic) setSignedOut(count => count + 1);
        else window.location.replace('/login');
        return;
      }
      if (event.key === key) tick();
    };
    const online = () => { if (locked) void end(); else tick(); };
    controls.current = { end, resume };
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
    events.forEach(name => window.addEventListener(name, activity, { passive: true, capture: true }));
    window.addEventListener('storage', storage);
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', tick);
    const timer = setInterval(tick, 1000);
    // Evaluate the persisted deadline without resetting it on navigation/reload.
    queueMicrotask(tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      events.forEach(name => window.removeEventListener(name, activity, true));
      window.removeEventListener('storage', storage);
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, id, isPublic, role, run]);

  useEffect(() => {
    if (active && view && !dialog.current?.open) dialog.current?.showModal();
    else if ((!active || !view) && dialog.current?.open) dialog.current.close();
  }, [active, view]);

  return <dialog ref={dialog} className="idle-session-dialog" aria-labelledby="idle-session-title" onCancel={event => event.preventDefault()}>
    <h2 id="idle-session-title">{view?.expired ? 'Session locked' : 'Are you still there?'}</h2>
    <p>{view?.expired ? 'Access is locked due to inactivity. Sign out must complete before you can use FinStock again.' : `Your session will end in ${view?.seconds ?? WARNING_SECONDS} seconds due to inactivity.`}</p>
    {!view?.expired && <p>Continue your session to keep working. Unsaved changes may be lost when you sign out.</p>}
    {error && <SystemState compact state="error" title="Sign out could not be confirmed" message={getErrorMessage(error, 'Reconnect and retry. This screen will stay locked until sign out completes.')} />}
    <div className="idle-session-actions">
      <button disabled={processing} onClick={() => controls.current.end?.()}>{processing ? 'Ending session…' : view?.expired ? 'Retry Sign Out' : 'End Session'}</button>
      {!view?.expired && <button className="idle-session-continue" onClick={() => controls.current.resume?.()}>Continue Session</button>}
    </div>
  </dialog>;
}
