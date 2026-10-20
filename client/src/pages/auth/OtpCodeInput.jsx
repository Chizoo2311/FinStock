import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import './OtpCodeInput.css';

const OTP_LENGTH = 6;

export default function OtpCodeInput({
  value,
  onChange,
  disabled = false,
  invalid = false,
  idPrefix = 'otp'
}) {
  const inputsRef = useRef([]);
  const previousValueRef = useRef(String(value || ''));

  const digits = useMemo(() => {
    const cleaned = String(value || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    return Array.from({ length: OTP_LENGTH }, (_, index) => cleaned[index] || '');
  }, [value]);

  const focusBox = useCallback((index) => {
    const bounded = Math.min(Math.max(index, 0), OTP_LENGTH - 1);
    const box = inputsRef.current[bounded];
    box?.focus();
    box?.select();
  }, []);

  useEffect(() => {
    if (!disabled) focusBox(0);
  }, [disabled, focusBox]);

  useEffect(() => {
    const currentValue = String(value || '');
    if (previousValueRef.current && !currentValue && !disabled) focusBox(0);
    previousValueRef.current = currentValue;
  }, [disabled, focusBox, value]);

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
      if (index + offset < OTP_LENGTH) next[index + offset] = digit;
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

  return (
    <div className="auth-otp-inputs" role="group" aria-label="6-digit verification code">
      {digits.map((digit, index) => (
        <input
          id={`${idPrefix}-${index + 1}`}
          key={`${idPrefix}-${index}`}
          ref={(node) => { inputsRef.current[index] = node; }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          className={`auth-otp-digit${invalid ? ' is-invalid' : ''}`}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          aria-invalid={invalid || undefined}
          value={digit}
          disabled={disabled}
          onChange={(event) => handleDigitChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
}
