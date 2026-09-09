import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck, Lock } from 'lucide-react';
import { authAPI } from '../../services/api';
import { notify } from '../../services/notify';
import { getErrorMessage } from '../../utils/errorMessages';
import AuthShowcase from './AuthShowcase';
import './ForgotPassword.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MAX_LENGTH = 64;
const PASSWORD_MAX_LENGTH = 64;

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const requestInFlightRef = useRef(false);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setResendCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const validatePassword = (pw = '') => {
    return {
      minLength: pw.length >= 8,
      upper: /[A-Z]/.test(pw),
      lower: /[a-z]/.test(pw),
      number: /[0-9]/.test(pw),
      special: /[^A-Za-z0-9]/.test(pw)
    };
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (requestInFlightRef.current) return;
    setError('');
    setMessage('');

    if (!email) {
      setError('Please enter your email address.');
      notify.warning('Please enter your email address.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim().toLowerCase())) {
      setError('Please enter a valid email address.');
      notify.warning('Please enter a valid email address.');
      return;
    }
    if (email.trim().length > EMAIL_MAX_LENGTH) {
      setError(`Email must be ${EMAIL_MAX_LENGTH} characters or less.`);
      notify.warning(`Email must be ${EMAIL_MAX_LENGTH} characters or less.`);
      return;
    }

    requestInFlightRef.current = true;
    setLoading(true);
    setPendingAction('send');
    try {
      const response = await authAPI.forgotPassword(email.trim().toLowerCase());
      setMessage(response?.message || 'OTP sent to your email.');
      notify.success(response?.message || 'OTP sent to your email.');
      setStep(2);
      setResendCooldown(30);
    } catch (err) {
      const failureMessage = getErrorMessage(err, 'The verification code could not be sent. Check the email and try again.');
      setError(failureMessage);
      notify.error(failureMessage);
    } finally {
      requestInFlightRef.current = false;
      setLoading(false);
      setPendingAction('');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (requestInFlightRef.current) return;
    setError('');
    setMessage('');

    if (!otp || !newPassword || !confirmPassword) {
      setError('Please complete all fields.');
      notify.warning('Please complete all fields.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      notify.error('Passwords do not match.');
      return;
    }

    // Disallow any whitespace characters in the new password
    if (/\s/.test(newPassword) || /\s/.test(confirmPassword)) {
      setError('Passwords must not contain whitespace.');
      notify.error('Passwords must not contain whitespace.');
      return;
    }

    // Check specific password requirements and show first unmet requirement
    const checks = validatePassword(newPassword);
    const requirements = [
      { ok: checks.minLength, msg: 'Password must be at least 8 characters.' },
      { ok: checks.upper, msg: 'Password must contain an uppercase letter.' },
      { ok: checks.lower, msg: 'Password must contain a lowercase letter.' },
      { ok: checks.number, msg: 'Password must contain a number.' },
      { ok: checks.special, msg: 'Password must contain a special character.' }
    ];
    const firstUnmet = requirements.find(r => !r.ok);
    if (firstUnmet) {
      setError(firstUnmet.msg);
      notify.error(firstUnmet.msg);
      return;
    }
    requestInFlightRef.current = true;
    setLoading(true);
    setPendingAction('reset');
    try {
      const response = await authAPI.resetPassword({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        newPassword
      });
      setMessage(response?.message || 'Password reset successful.');
      notify.success(response?.message || 'Password reset successful.');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      const failureMessage = getErrorMessage(err, 'The password could not be reset. Check the code and try again.');
      setError(failureMessage);
      notify.error(failureMessage);
    } finally {
      requestInFlightRef.current = false;
      setLoading(false);
      setPendingAction('');
    }
  };

  const handleResend = async () => {
    if (requestInFlightRef.current || resendCooldown > 0) return;
    setError('');
    setMessage('');
    requestInFlightRef.current = true;
    setLoading(true);
    setPendingAction('resend');
    try {
      const response = await authAPI.forgotPassword(email.trim().toLowerCase());
      setMessage(response?.message || 'OTP resent to your email.');
      notify.info(response?.message || 'OTP resent to your email.');
      setResendCooldown(30);
    } catch (err) {
      const failureMessage = getErrorMessage(err, 'The verification code could not be resent. Try again in a moment.');
      setError(failureMessage);
      notify.error(failureMessage);
    } finally {
      requestInFlightRef.current = false;
      setLoading(false);
      setPendingAction('');
    }
  };

  return (
    <div className="auth-page forgot-page">
      <AuthShowcase />

      <main className={`auth-form-panel forgot-right-panel${step === 2 ? ' forgot-right-panel-expanded' : ''}`}>
        <section className="auth-card forgot-card" aria-labelledby="forgot-heading">
          <div className="auth-card-heading forgot-header">
            <span className="auth-heading-rule" aria-hidden="true" />
            <div className="auth-card-mark" aria-hidden="true">
              <KeyRound />
              <span className="auth-card-mark-gold" />
            </div>
            <h1 id="forgot-heading">{step === 1 ? 'Forgot Password?' : 'Create a new password'}</h1>
            <p>
              {step === 1
                ? 'Enter your email address and we will send you a one-time verification code.'
                : 'Enter the code from your email, then choose a secure new password.'}
            </p>
          </div>

          {error && <div className="forgot-alert error">{error}</div>}
          {message && <div className="forgot-alert success">{message}</div>}

          {step === 1 ? (
            <form className="forgot-form" onSubmit={handleRequestOtp}>
              <label className="forgot-label" htmlFor="forgot-email">Email Address</label>
              <div className="forgot-input-shell">
                <Mail size={18} />
                <input
                  id="forgot-email"
                  type="email"
                  className="forgot-input-field"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))}
                  maxLength={EMAIL_MAX_LENGTH}
                  autoComplete="email"
                  required
                />
              </div>
              <button className="forgot-primary" type="submit" disabled={loading}>
                {pendingAction === 'send' ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form className="forgot-form" onSubmit={handleResetPassword}>
              <label className="forgot-label" htmlFor="forgot-email">Email Address</label>
              <div className="forgot-input-shell">
                <Mail size={18} />
                <input
                  id="forgot-email"
                  type="email"
                  className="forgot-input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))}
                  maxLength={EMAIL_MAX_LENGTH}
                  autoComplete="email"
                  required
                />
              </div>

              <label className="forgot-label" htmlFor="forgot-otp">OTP Code</label>
              <div className="forgot-input-shell">
                <ShieldCheck size={18} />
                <input
                  id="forgot-otp"
                  type="text"
                  className="forgot-input-field"
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                />
              </div>

              <label className="forgot-label" htmlFor="forgot-new-password">New Password</label>
              <div className="forgot-password-row">
                <Lock size={18} className="forgot-lock-icon" />
                <input
                  id="forgot-new-password"
                  type={showPassword ? 'text' : 'password'}
                  className="forgot-input-field"
                  placeholder="Min 8 chars with upper, lower, number, and symbol"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="forgot-eye"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                >
                  {showPassword ? <EyeOff size={20} color="#6b7280" /> : <Eye size={20} color="#6b7280" />}
                </button>
              </div>

              {/* Password requirements checklist removed (show errors only on submit) */}

              <label className="forgot-label" htmlFor="forgot-confirm-password">Confirm Password</label>
              <div className="forgot-password-row">
                <Lock size={18} className="forgot-lock-icon" />
                <input
                  id="forgot-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  className="forgot-input-field"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="forgot-eye"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
                >
                  {showConfirm ? <EyeOff size={20} color="#6b7280" /> : <Eye size={20} color="#6b7280" />}
                </button>
              </div>

              <div className="forgot-actions">
                <button
                  type="button"
                  className="forgot-secondary"
                  onClick={handleResend}
                  disabled={loading || resendCooldown > 0}
                >
                  {pendingAction === 'resend' ? 'Resending...' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
                <button className="forgot-primary" type="submit" disabled={loading}>
                  {pendingAction === 'reset' ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          )}

          <div className="forgot-footer">
            Remembered your password? <Link to="/login">Back to login</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
