import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import OtpCodeInput from './OtpCodeInput';

// Login and email-verification codes expire after five minutes on the server.
// Keep resend availability on that same window so the active code is not
// replaced while it can still be used.
const RESEND_COOLDOWN_SECONDS = 5 * 60;
const EXPIRED_MESSAGE = 'This code has expired. Request a new code.';

const formatCooldown = (totalSeconds) => {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = String(Math.floor(safeSeconds / 60)).padStart(2, '0');
  const seconds = String(safeSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
};

const getSecondsRemaining = (expiresAt) => {
  if (!expiresAt) return null;
  const expiryMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expiryMs)) return null;
  return Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000));
};

export default function OtpVerifyPanel({
  title,
  description,
  value,
  onChange,
  onResend,
  expiresAt,
  message,
  messageTone = 'info'
}) {
  const resendLockRef = useRef(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => getSecondsRemaining(expiresAt));

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    setSecondsLeft(getSecondsRemaining(expiresAt));
    if (!expiresAt) return undefined;

    const timer = window.setInterval(() => {
      setSecondsLeft(getSecondsRemaining(expiresAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const expired = secondsLeft === 0;

  const handleResend = async () => {
    if (cooldown > 0 || resending || resendLockRef.current) return;
    resendLockRef.current = true;
    setResending(true);
    try {
      const sent = await onResend();
      if (sent === false) return;
      onChange('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } finally {
      resendLockRef.current = false;
      setResending(false);
    }
  };

  return (
    <div className="login-otp-panel">
      <div className="login-otp-head">
        <span className="login-otp-badge" aria-hidden="true">
          <ShieldCheck size={18} />
        </span>
        <div>
          <h2 className="login-otp-title">{title}</h2>
          <p className="login-otp-subtitle">{description}</p>
        </div>
      </div>

      <OtpCodeInput
        value={value}
        onChange={onChange}
        disabled={expired}
        invalid={expired}
        idPrefix="login-otp"
      />

      <p className="login-otp-resend">
        Didn&apos;t receive the code?{' '}
        <button
          type="button"
          className="login-otp-resend-button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
        >
          {resending ? 'Sending...' : 'Resend Code'}
        </button>
        {cooldown > 0 && !resending && (
          <span className="login-otp-timer"> ({formatCooldown(cooldown)})</span>
        )}
      </p>

      {expired ? (
        <p className="login-otp-message is-error" role="alert">
          {EXPIRED_MESSAGE}
        </p>
      ) : message ? (
        <p className={`login-otp-message${messageTone === 'error' ? ' is-error' : ''}`}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
