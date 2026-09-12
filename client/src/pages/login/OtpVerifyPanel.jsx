import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const OTP_LENGTH = 6;
// Resend cooldown is a rate-limit guard and is deliberately separate from the
// server-side OTP lifetime, which the panel reads from `expiresAt`.
const RESEND_COOLDOWN_SECONDS = 45;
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
  const inputsRef = useRef([]);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => getSecondsRemaining(expiresAt));

  const digits = useMemo(() => {
    const cleaned = String(value || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    return Array.from({ length: OTP_LENGTH }, (_, index) => cleaned[index] || '');
  }, [value]);

  const focusFirstBox = useCallback(() => {
    inputsRef.current[0]?.focus();
  }, []);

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

  useEffect(() => {
    if (!expired) focusFirstBox();
  }, [expired, focusFirstBox]);

  const focusBox = useCallback((index) => {
    const bounded = Math.min(Math.max(index, 0), OTP_LENGTH - 1);
    const box = inputsRef.current[bounded];
    box?.focus();
    box?.select();
  }, []);

  const handleDigitChange = (index, rawValue) => {
    const typed = String(rawValue).replace(/\D/g, '');
    if (!typed) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    const next = [...digits];
    typed.split('').forEach((digit, offset) => {
      if (index + offset < OTP_LENGTH) {
        next[index + offset] = digit;
      }
    });
    onChange(next.join(''));
    focusBox(index + typed.length);
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      onChange(next.join(''));
      focusBox(index - 1);
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusBox(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index, event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    handleDigitChange(index, pasted);
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      const sent = await onResend();
      if (sent === false) return;
      onChange('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } finally {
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
          {secondsLeft !== null && (
            <p className={`login-otp-countdown${expired ? ' is-expired' : ''}`} aria-live="polite">
              {expired ? 'Code expired' : `Code expires in ${formatCooldown(secondsLeft)}`}
            </p>
          )}
        </div>
      </div>

      <div className="login-otp-inputs">
        {digits.map((digit, index) => (
          <input
            key={`otp-box-${index}`}
            ref={(node) => { inputsRef.current[index] = node; }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            className={`login-otp-digit${expired ? ' is-expired' : ''}`}
            aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
            aria-invalid={expired || undefined}
            value={digit}
            disabled={expired}
            onChange={(event) => handleDigitChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            onFocus={(event) => event.target.select()}
          />
        ))}
      </div>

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
