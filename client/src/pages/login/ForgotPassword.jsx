import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, Box, CheckCircle2, Eye, EyeOff, Mail, ShieldCheck, Lock } from 'lucide-react';
import { authAPI } from '../../services/api';
import { notify } from '../../services/notify';
import './ForgotPassword.css';
import logo from '../../assets/david.svg';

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
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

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

    setLoading(true);
    try {
      const response = await authAPI.forgotPassword(email.trim().toLowerCase());
      setMessage(response?.message || 'OTP sent to your email.');
      notify.success(response?.message || 'OTP sent to your email.');
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP. Try again.');
      notify.error(err.response?.data?.message || 'Failed to send OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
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
    setLoading(true);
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
      setError(err.response?.data?.message || 'Failed to reset password.');
      notify.error(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (loading) return;
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const response = await authAPI.forgotPassword(email.trim().toLowerCase());
      setMessage(response?.message || 'OTP resent to your email.');
      notify.info(response?.message || 'OTP resent to your email.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend OTP.');
      notify.error(err.response?.data?.message || 'Failed to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-page">
      <div className="forgot-left-panel">
        <div className="forgot-left-shell">
          <div className="forgot-left-content">
            <div className="forgot-brand-row">
              <div className="forgot-logo-wrap">
                <img src={logo} alt="David Home Finishing Center logo" className="forgot-logo" />
              </div>
              <div>
                <p className="forgot-brand-name">David Home Finishing Center</p>
                <p className="forgot-brand-system">Inventory &amp; Sales System</p>
              </div>
            </div>

            <div className="forgot-system-pill">
              <span className="forgot-pill-dot" />
              <span>Inventory &amp; Sales System</span>
            </div>

            <h1 className="forgot-left-title">
              <span>Your </span>
              <span className="forgot-title-blue">Inventory</span>
              <span> &amp; </span>
              <span className="forgot-title-gold">Sales</span>
              <span className="forgot-title-line">Dashboard</span>
            </h1>

            <p className="forgot-left-subtitle">
              Reset your password and get back to monitoring stock, tracking sales,
              and keeping David Home Finishing Center running smoothly.
            </p>

            <div className="forgot-feature-list">
              <div className="forgot-feature-item">
                <span className="forgot-feature-icon"><Box size={19} /></span>
                <span>Live inventory tracking</span>
              </div>
              <div className="forgot-feature-item">
                <span className="forgot-feature-icon"><BarChart3 size={19} /></span>
                <span>Real-time sales reports</span>
              </div>
              <div className="forgot-feature-item">
                <span className="forgot-feature-icon"><CheckCircle2 size={19} /></span>
                <span>Admin &amp; employee access</span>
              </div>
            </div>

            <p className="forgot-left-copy">© 2026 David Home Finishing Center. All rights reserved.</p>
          </div>
        </div>
      </div>

      <div className="forgot-right-panel">
        <div className="forgot-topbar">
          <button className="forgot-back" onClick={() => navigate('/login')}>
            <ArrowLeft size={18} />
            Back to Login
          </button>
        </div>

        <div className="forgot-card">
          <div className="forgot-header">
            <div className="forgot-icon">
              {step === 1 ? <Mail size={20} /> : <ShieldCheck size={20} />}
            </div>
            <h1>{step === 1 ? 'Forgot Password' : 'Verify OTP'}</h1>
            <p>
              {step === 1
                ? 'Enter your email to receive a one-time code.'
                : 'Enter the OTP sent to your email and set a new password.'}
            </p>
          </div>

          {error && <div className="forgot-alert error">{error}</div>}
          {message && <div className="forgot-alert success">{message}</div>}

          {step === 1 ? (
            <form className="forgot-form" onSubmit={handleRequestOtp}>
              <label className="forgot-label">Email Address</label>
              <div className="forgot-input-shell">
                <Mail size={18} />
                <input
                  type="email"
                  className="forgot-input-field"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))}
                  maxLength={EMAIL_MAX_LENGTH}
                  required
                />
              </div>
              <button className="forgot-primary" type="submit" disabled={loading}>
                {loading ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form className="forgot-form" onSubmit={handleResetPassword}>
              <label className="forgot-label">Email Address</label>
              <div className="forgot-input-shell">
                <Mail size={18} />
                <input
                  type="email"
                  className="forgot-input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))}
                  maxLength={EMAIL_MAX_LENGTH}
                  required
                />
              </div>

              <label className="forgot-label">OTP Code</label>
              <div className="forgot-input-shell">
                <ShieldCheck size={18} />
                <input
                  type="text"
                  className="forgot-input-field"
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  inputMode="numeric"
                  maxLength={6}
                  required
                />
              </div>

              <label className="forgot-label">New Password</label>
              <div className="forgot-password-row">
                <Lock size={18} className="forgot-lock-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="forgot-input-field"
                  placeholder="Min 8 chars with upper, lower, number, and symbol"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH}
                  required
                />
                <button
                  type="button"
                  className="forgot-eye"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={20} color="#6b7280" /> : <Eye size={20} color="#6b7280" />}
                </button>
              </div>

              {/* Password requirements checklist removed (show errors only on submit) */}

              <label className="forgot-label">Confirm Password</label>
              <div className="forgot-password-row">
                <Lock size={18} className="forgot-lock-icon" />
                <input
                  type={showConfirm ? 'text' : 'password'}
                  className="forgot-input-field"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value.replace(/\s+/g, '').slice(0, PASSWORD_MAX_LENGTH))}
                  maxLength={PASSWORD_MAX_LENGTH}
                  required
                />
                <button
                  type="button"
                  className="forgot-eye"
                  onClick={() => setShowConfirm((prev) => !prev)}
                >
                  {showConfirm ? <EyeOff size={20} color="#6b7280" /> : <Eye size={20} color="#6b7280" />}
                </button>
              </div>

              <div className="forgot-actions">
                <button
                  type="button"
                  className="forgot-secondary"
                  onClick={handleResend}
                  disabled={loading}
                >
                  Resend OTP
                </button>
                <button className="forgot-primary" type="submit" disabled={loading}>
                  {loading ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          )}

          <div className="forgot-footer">
            Remembered your password? <Link to="/login">Back to login</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
