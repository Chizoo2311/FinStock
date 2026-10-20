import { passwordPolicyError } from '../../utils/passwordPolicy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
import { ProcessingButton } from '../../components/SystemState';
import { authAPI } from '../../services/api';
import { getErrorMessage } from '../../utils/errorMessages';
import AuthShowcase from './AuthShowcase';
import OtpCodeInput from './OtpCodeInput';
import '../../styles/pages/ForgotPassword.css';
import { useErrorToast } from '../../hooks/useErrorToast';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MAX_LENGTH = 64;
const PASSWORD_MAX_LENGTH = 64;
const RESEND_COOLDOWN_SECONDS = 60;
const RECOVERY_STORAGE_KEY = 'finstock-password-recovery';

const readRecoveryState = () => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(RECOVERY_STORAGE_KEY) || 'null');
    if (!stored?.email || !['verify', 'password'].includes(stored.stage)) return null;
    if (stored.stage === 'verify' && Number(stored.expiresAt) <= Date.now()) return null;
    return stored;
  } catch {
    return null;
  }
};

const formatTime = (totalSeconds) => {
  const safeSeconds = Math.max(0, totalSeconds);
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
};

const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email).split('@');
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
};

export default function ForgotPassword() {
  const navigate = useNavigate();
  const initialRecovery = useMemo(readRecoveryState, []);
  const [stage, setStage] = useState(initialRecovery?.stage || 'email');
  const [email, setEmail] = useState(initialRecovery?.email || '');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingAction, setPendingAction] = useState('');
  const [expiresAt, setExpiresAt] = useState(Number(initialRecovery?.expiresAt) || 0);
  const [resendAvailableAt, setResendAvailableAt] = useState(Number(initialRecovery?.resendAvailableAt) || 0);
  const [now, setNow] = useState(Date.now());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useErrorToast(stage === 'delivery_error' ? '' : error);
  const requestInFlightRef = useRef(false);

  const loading = Boolean(pendingAction);
  const expirySeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const resendSeconds = Math.max(0, Math.ceil((resendAvailableAt - now) / 1000));
  const passwordChecks = {
    minLength: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[^A-Za-z0-9]/.test(newPassword)
  };
  const passwordIsStrong = Object.values(passwordChecks).every(Boolean);

  useEffect(() => {
    if (stage !== 'verify') return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (!['verify', 'password'].includes(stage)) return;
    sessionStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify({ stage, email, expiresAt, resendAvailableAt }));
  }, [email, expiresAt, resendAvailableAt, stage]);

  useEffect(() => {
    if (stage === 'verify' && expiresAt && now >= expiresAt && !error) {
      setError('This verification code has expired. Please request a new code.');
    }
  }, [error, expiresAt, now, stage]);

  const startRequest = (action) => {
    if (requestInFlightRef.current) return false;
    requestInFlightRef.current = true;
    setPendingAction(action);
    setError('');
    setMessage('');
    return true;
  };

  const finishRequest = () => {
    requestInFlightRef.current = false;
    setPendingAction('');
  };

  const applyDeliveryTiming = (response) => {
    setExpiresAt(Date.parse(response?.expiresAt) || Date.now() + 5 * 60 * 1000);
    setResendAvailableAt(Date.parse(response?.resendAvailableAt) || Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    setNow(Date.now());
  };

  const requestCode = async ({ resend = false } = {}) => {
    if (!startRequest(resend ? 'resend' : 'send')) return;
    try {
      const response = await authAPI.forgotPassword(email.trim().toLowerCase());
      applyDeliveryTiming(response);
      setOtp('');
      setStage('verify');
      setMessage(resend ? 'A new verification code was sent.' : 'Verification code sent.');
    } catch (requestError) {
      const retryAt = Date.parse(requestError?.response?.data?.resendAvailableAt);
      if (retryAt) setResendAvailableAt(retryAt);
      const failureMessage = getErrorMessage(requestError,
        'We were unable to send a verification code to your email address. Please try again in a moment.');
      setError(failureMessage);
      if (!resend && Number(requestError?.response?.status) >= 500) setStage('delivery_error');
    } finally {
      finishRequest();
    }
  };

  const handleRequestCode = async (event) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return setError('Please enter your email address.');
    if (!EMAIL_REGEX.test(normalizedEmail)) return setError('Please enter a valid email address.');
    if (normalizedEmail.length > EMAIL_MAX_LENGTH) return setError(`Email must be ${EMAIL_MAX_LENGTH} characters or less.`);
    setEmail(normalizedEmail);
    await requestCode();
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    if (otp.length !== 6) return setError('Enter the complete 6-digit verification code.');
    if (expirySeconds <= 0) return setError('This verification code has expired. Please request a new code.');
    if (!startRequest('verify')) return;
    try {
      await authAPI.verifyPasswordResetOtp({ email, otp });
      setOtp('');
      setStage('password');
    } catch (verifyError) {
      const serverMessage = String(verifyError?.response?.data?.message || '').toLowerCase();
      const failureMessage = serverMessage.includes('expired')
        ? 'This verification code has expired. Please request a new code.'
        : 'Invalid verification code. Please check the code and try again.';
      setError(failureMessage);
    } finally {
      finishRequest();
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setError('');
    if (!newPassword || !confirmPassword) return setError('Please complete both password fields.');
    if (/\s/.test(newPassword) || /\s/.test(confirmPassword)) return setError('Passwords must not contain whitespace.');
    if (passwordPolicyError(newPassword)) return setError(passwordPolicyError(newPassword));
    if (newPassword !== confirmPassword) return setError('Passwords do not match.');
    if (!startRequest('reset')) return;
    try {
      await authAPI.resetPassword({ email, newPassword });
      sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
      setNewPassword('');
      setConfirmPassword('');
      setStage('success');
    } catch (resetError) {
      const status = Number(resetError?.response?.status || 0);
      const serverMessage = resetError?.response?.data?.message || '';
      if (/not used recently/i.test(serverMessage)) {
        setError(serverMessage);
        return;
      }
      if (status === 400 || status === 403) {
        sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
        setStage('email');
        setError('Your password reset authorization expired. Request a new verification code.');
      } else {
        setError(getErrorMessage(resetError, 'The password could not be reset. Your entries were preserved; please try again.'));
      }
    } finally {
      finishRequest();
    }
  };

  const handleChangeEmail = () => {
    sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
    setStage('email');
    setOtp('');
    setExpiresAt(0);
    setResendAvailableAt(0);
    setMessage('');
    setError('');
  };

  const headings = {
    email: ['Forgot Password?', 'Enter your email address and we will send you a one-time verification code.'],
    delivery_error: ["We couldn't send the code", 'We were unable to send a verification code to your email address. Please try again in a moment.'],
    verify: ['Verify Your Account', <>We sent a 6-digit verification code to <strong>{maskEmail(email)}</strong>.</>],
    password: ['Create a New Password', 'Create a secure new password for your FinStock account.'],
    success: ['Password Reset Successful', 'Your password has been updated. You can now log in using your new password.']
  };
  const [heading, description] = headings[stage];

  return (
    <div className="auth-page forgot-page">
      <AuthShowcase />
      <main className={`auth-form-panel forgot-right-panel${stage !== 'email' ? ' forgot-right-panel-expanded' : ''}`}>
        <section className="auth-card forgot-card" aria-labelledby="forgot-heading">
          <div className="auth-card-heading forgot-header">
            <span className="auth-heading-rule" aria-hidden="true" />
            <div className="auth-card-mark" aria-hidden="true"><KeyRound /><span className="auth-card-mark-gold" /></div>
            {stage === 'success' && <CheckCircle2 className="forgot-success-icon" aria-hidden="true" />}
            <h1 id="forgot-heading">{heading}</h1>
            <p>{description}</p>
          </div>

          {message && <div className="forgot-alert success" role="status">{message}</div>}

          {stage === 'email' && (
            <form className="forgot-form" onSubmit={handleRequestCode}>
              <label className="forgot-label" htmlFor="forgot-email">Email Address</label>
              <div className="forgot-input-shell"><Mail size={18} />
                <input id="forgot-email" type="email" className="forgot-input-field" placeholder="you@example.com"
                  value={email} onChange={(event) => setEmail(event.target.value.replace(/\s+/g, ''))}
                  maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required />
              </div>
              <ProcessingButton className="forgot-primary" type="submit" processing={pendingAction === 'send'}
                processingLabel="Sending code...">Send Verification Code</ProcessingButton>
            </form>
          )}

          {stage === 'delivery_error' && (
            <div className="forgot-state-actions" role="alert">
              <ProcessingButton className="forgot-primary" processing={pendingAction === 'send'}
                processingLabel="Sending code..." onClick={() => requestCode()}>Try Again</ProcessingButton>
              <button type="button" className="forgot-text-action" onClick={handleChangeEmail}>Change email</button>
            </div>
          )}

          {stage === 'verify' && (
            <form className="forgot-form" onSubmit={handleVerifyCode}>
              <label className="forgot-label" htmlFor="forgot-otp-1">Verification Code</label>
              <OtpCodeInput value={otp} onChange={(value) => { setOtp(value); setError(''); }} idPrefix="forgot-otp" />
              <div className="forgot-otp-meta">
                <span><button type="button" className="forgot-otp-resend-button" onClick={() => requestCode({ resend: true })}
                  disabled={loading || resendSeconds > 0}>Resend Code</button>
                  {resendSeconds > 0 && <span className="forgot-otp-timer"> ({formatTime(resendSeconds)})</span>}
                </span>
              </div>
              <ProcessingButton className="forgot-primary" type="submit" processing={pendingAction === 'verify'}
                processingLabel="Verifying..." disabled={otp.length !== 6 || expirySeconds <= 0}>Verify Code</ProcessingButton>
              <button type="button" className="forgot-text-action" onClick={handleChangeEmail} disabled={loading}>Change email</button>
            </form>
          )}

          {stage === 'password' && (
            <form className="forgot-form" onSubmit={handleResetPassword}>
              <label className="forgot-label" htmlFor="forgot-new-password">New Password</label>
              <div className="forgot-password-row"><Lock size={18} className="forgot-lock-icon" />
                <input id="forgot-new-password" type={showPassword ? 'text' : 'password'} className="forgot-input-field"
                  placeholder="Min 8 chars with upper, lower, number, and symbol" value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH} autoComplete="new-password" required />
                <button type="button" className="forgot-eye" onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide new password' : 'Show new password'}>
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {newPassword && !passwordIsStrong && <p className="forgot-field-hint">Use 8+ characters with uppercase, lowercase, number, and symbol.</p>}

              <label className="forgot-label" htmlFor="forgot-confirm-password">Confirm Password</label>
              <div className="forgot-password-row"><Lock size={18} className="forgot-lock-icon" />
                <input id="forgot-confirm-password" type={showConfirm ? 'text' : 'password'} className="forgot-input-field"
                  placeholder="Re-enter your new password" value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH} autoComplete="new-password" required />
                <button type="button" className="forgot-eye" onClick={() => setShowConfirm((current) => !current)}
                  aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}>
                  {showConfirm ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && <p className="forgot-field-hint forgot-field-hint--error">Passwords do not match.</p>}
              <ProcessingButton className="forgot-primary" type="submit" processing={pendingAction === 'reset'}
                processingLabel="Resetting password...">Reset Password</ProcessingButton>
            </form>
          )}

          {stage === 'success' && <button type="button" className="forgot-primary" onClick={() => navigate('/login')}>Back to Login</button>}
          {stage === 'email' && <div className="forgot-footer">Remembered your password? <Link to="/login">Back to login</Link></div>}
        </section>
      </main>
    </div>
  );
}
