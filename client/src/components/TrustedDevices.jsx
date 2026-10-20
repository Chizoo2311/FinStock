import { useCallback, useEffect, useRef, useState } from 'react';
import { authAPI } from '../services/api';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { getErrorMessage } from '../utils/errorMessages';
import SystemState, { InlineLoader, ProcessingButton } from './SystemState';
import './TrustedDevices.css';
import { notify } from '../services/notify';

export default function TrustedDevices() {
  const [devices, setDevices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [removing, setRemoving] = useState(null);
  const action = useAsyncAction();
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const result = await authAPI.getTrustedDevices();
      if (!Array.isArray(result?.devices) || result.devices.some((item) => !item?.id || !item?.label || !Number.isFinite(Date.parse(item.expiresAt)))) {
        throw new Error('Incomplete device list');
      }
      if (generation.current === current) setDevices(result.devices);
    } catch (failure) {
      if (generation.current !== current) return;
      if ([401, 403].includes(failure.response?.status)) setDevices(null);
      setError(getErrorMessage(failure, 'Trusted devices could not be loaded. Retry to refresh the list.'));
    } finally {
      if (generation.current === current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    return () => { generation.current += 1; };
  }, [reload]);

  const remove = (device) => action.run(async () => {
    setRemoving(device.id);
    setSuccess('');
    setError('');
    try {
      const result = await authAPI.removeTrustedDevice(device.id);
      if (result?.id !== device.id) throw new Error('Incomplete removal response');
      setDevices((items) => items?.filter((item) => item.id !== device.id) ?? null);
      setSuccess(`${device.label} removed. Its next login will require verification.`);
    } catch (failure) {
      if ([401, 403].includes(failure.response?.status)) setDevices(null);
      notify.error(getErrorMessage(failure, 'Device removal could not be confirmed. Refresh the list and retry if it is still shown.'));
    } finally { setRemoving(null); }
  });

  return (
    <section className="settings-hub-panel trusted-devices" aria-labelledby="trusted-devices-heading">
      <h3 id="trusted-devices-heading">Trusted devices</h3>
      <p>These browsers can skip login verification for 30 days after verification. Your password is still required. Removing trust applies to the next login; it does not sign out an existing session.</p>
      <ProcessingButton processing={loading} processingLabel="Loading trusted devices…" disabled={action.processing}
        className="settings-hub-secondary-btn" onClick={reload}>Refresh devices</ProcessingButton>
      {success && <SystemState compact state="success" title="Device trust removed" message={success} />}
      {error && <SystemState compact state="error" title="Check trusted devices" message={error}
        actionLabel={!loading && !action.processing ? 'Refresh and retry' : undefined} onAction={reload} />}
      {loading && devices === null && <InlineLoader label="Loading your trusted devices" />}
      {!loading && !error && devices?.length === 0 && <SystemState compact state="empty" title="No trusted devices"
        message="On your next login, select ‘Trust this device for 30 days’ when entering your verification code." />}
      {devices?.length > 0 && <ul>
        {devices.map((device) => (
          <li key={device.id}>
            <div><strong>{device.label}{device.current ? ' (this browser)' : ''}</strong>
              <span>Trust expires {new Date(device.expiresAt).toLocaleString()}</span></div>
            <ProcessingButton className="settings-hub-secondary-btn" processing={removing === device.id}
              processingLabel="Removing…" disabled={loading || action.processing} onClick={() => remove(device)}>Remove trust</ProcessingButton>
          </li>
        ))}
      </ul>}
    </section>
  );
}
