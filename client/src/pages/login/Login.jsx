import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, BarChart3, Box, CheckCircle2, Eye, EyeOff, Mail, Lock, ShieldCheck, X } from 'lucide-react';
import { authAPI } from '../../services/api';
import { notify } from '../../services/notify';
import './Login.css';
import logo from "../../assets/david.svg";

const getDefaultOwnerRoute = (user) => {
  const normalizedRole = String(user?.role || '').toLowerCase();
  if (normalizedRole === 'admin' || normalizedRole === 'owner') {
    return '/owner/dashboard';
  }

  const permissions = user?.permissions || {};
  const orderedRoutes = [
    ['dashboard', '/owner/dashboard'],
    ['productCatalog', '/owner/inventory/product-catalog'],
    ['stockManagement', '/owner/inventory/stock-management'],
    ['inventoryStatus', '/owner/inventory/inventory-status'],
    ['supplyProcurement', '/owner/inventory/supply-procurement'],
    ['inventoryReports', '/owner/inventory/inventory-reports'],
    ['pointOfSale', '/owner/sales/point-of-sale'],
    ['transactions', '/owner/sales/transactions'],
    ['returnsRefunds', '/owner/sales/returns-refunds'],
    ['paymentsCash', '/owner/sales/payments-cash'],
    ['salesReports', '/owner/sales/sales-reports'],
    ['userManagement', '/owner/user-management'],
    ['settings', '/owner/settings']
  ];

  const match = orderedRoutes.find(([permissionKey]) => Boolean(permissions[permissionKey]));
  return match?.[1] || '/login';
};

const policyContent = {
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Please read these terms before using the inventory and sales system.',
    sections: [
      {
        heading: 'Authorized Access',
        body: 'This system is intended for authorized David Home Finishing Center users only. You are responsible for keeping your account credentials private and for all activity made under your account.'
      },
      {
        heading: 'Proper System Use',
        body: 'Use the system only for legitimate inventory, sales, reporting, purchasing, and administrative tasks. Do not misuse, disrupt, reverse engineer, or attempt unauthorized access to any account, data, or feature.'
      },
      {
        heading: 'Data Accuracy',
        body: 'Users should enter complete and accurate product, stock, sales, customer, supplier, and payment information. Incorrect entries should be reported or corrected as soon as possible.'
      },
      {
        heading: 'Account Security',
        body: 'Notify an administrator immediately if you suspect unauthorized access, credential exposure, or unusual system activity. Administrators may suspend access to protect business records and system integrity.'
      },
      {
        heading: 'Changes to Terms',
        body: 'David Home Finishing Center may update these terms as business processes, security requirements, or system features change. Continued use of the system means you accept the updated terms.'
      }
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Learn how system information is handled while you use this application.',
    sections: [
      {
        heading: 'Information We Use',
        body: 'The system may store user account details, role permissions, login activity, inventory records, sales transactions, supplier records, customer-related entries, and operational reports needed to run the business.'
      },
      {
        heading: 'How Information Is Used',
        body: 'Information is used to manage stock, process sales, generate reports, support accountability, protect accounts, and improve business operations for David Home Finishing Center.'
      },
      {
        heading: 'Access Controls',
        body: 'Access to information depends on each user role and assigned permissions. Users should only view, edit, export, or share information required for their work responsibilities.'
      },
      {
        heading: 'Data Protection',
        body: 'Reasonable security measures are used to protect system information. Users must also help protect data by signing out on shared devices and avoiding unauthorized disclosure.'
      },
      {
        heading: 'Questions or Requests',
        body: 'For privacy questions, account updates, or access concerns, contact a system administrator or authorized business representative.'
      }
    ]
  }
};

export default function LoginPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requiresVerification, setRequiresVerification] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [requiresMfa, setRequiresMfa] = useState(false);
  const [mfaEmail, setMfaEmail] = useState('');
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [mfaMessage, setMfaMessage] = useState('');
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const [activePolicy, setActivePolicy] = useState(null);
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setVerificationMessage('');
    setMfaMessage('');

    if (!acceptedPolicies) {
      setError('Please read and accept the Terms & Conditions and Privacy Policy before logging in.');
      notify.warning('Please read and accept the Terms & Conditions and Privacy Policy before logging in.');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setError('Please enter both email and password');
      notify.warning('Please enter both email and password');
      return;
    }

    setLoading(true);

    try {
      const response = await authAPI.login({
        email: normalizedEmail,
        password
      });

      if (response?.requiresMfa) {
        setRequiresMfa(true);
        setRequiresVerification(false);
        setMfaEmail(response.email || normalizedEmail);
        setMfaMessage(response.message || 'MFA required. Enter the OTP sent to your email.');
        return;
      }

      if (!response?.user) {
        setError('Login response is incomplete. Please try again.');
        notify.error('Login response is incomplete. Please try again.');
        return;
      }

      localStorage.setItem('user', JSON.stringify(response.user));
      notify.success('Login successful');

      navigate(getDefaultOwnerRoute(response.user));
    } catch (err) {
      console.error('Login error:', err);
      const data = err.response?.data;
      const status = err.response?.status;
      if (data?.requiresEmailVerification) {
        setRequiresVerification(true);
        setRequiresMfa(false);
        setVerificationEmail(data.email || normalizedEmail);
        setVerificationMessage(data.message || 'Email not verified. OTP sent to your email.');
        return;
      }
      if (status === 429) {
        setError(data?.message || 'Too many login attempts. Please wait a few minutes before trying again.');
        notify.error(data?.message || 'Too many login attempts. Please wait a few minutes before trying again.');
        return;
      }
      setError(data?.message || 'Login failed. Please check your credentials.');
      notify.error(data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async () => {
    setVerificationMessage('');
    if (!otpCode || otpCode.length !== 6) {
      setVerificationMessage('Enter the 6-digit code sent to your email.');
      notify.warning('Enter the 6-digit code sent to your email.');
      return;
    }
    setVerifying(true);
    try {
      const result = await authAPI.verifyEmailOtp({
        email: (verificationEmail || email).trim().toLowerCase(),
        otp: otpCode
      });
      setVerificationMessage(result.message || 'Email verified. You can now log in.');
      notify.success(result.message || 'Email verified. You can now log in.');
      setRequiresVerification(false);
      setOtpCode('');
    } catch (err) {
      setVerificationMessage(err.response?.data?.message || 'Failed to verify code.');
      notify.error(err.response?.data?.message || 'Failed to verify code.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    setVerificationMessage('');
    try {
      const result = await authAPI.requestEmailOtp(verificationEmail || email);
      setVerificationMessage(result.message || 'OTP sent.');
      notify.info(result.message || 'OTP sent.');
    } catch (err) {
      setVerificationMessage(err.response?.data?.message || 'Failed to send OTP.');
      notify.error(err.response?.data?.message || 'Failed to send OTP.');
    }
  };

  const handleBack = () => {
    navigate('/');
  };

  const handleVerifyLoginOtp = async () => {
    setMfaMessage('');
    if (!loginOtpCode || loginOtpCode.length !== 6) {
      setMfaMessage('Enter the 6-digit login code sent to your email.');
      notify.warning('Enter the 6-digit login code sent to your email.');
      return;
    }
    setVerifyingMfa(true);
    try {
      const result = await authAPI.verifyLoginOtp({
        email: (mfaEmail || email).trim().toLowerCase(),
        otp: loginOtpCode,
      });

      if (!result?.user) {
        setMfaMessage('Verification succeeded but login data is missing. Please try again.');
        notify.error('Verification succeeded but login data is missing. Please try again.');
        return;
      }

      localStorage.setItem('user', JSON.stringify(result.user));
      setRequiresMfa(false);
      setLoginOtpCode('');
      notify.success('Login verification successful');

      navigate(getDefaultOwnerRoute(result.user));
    } catch (err) {
      setMfaMessage(err.response?.data?.message || 'Failed to verify login code.');
      notify.error(err.response?.data?.message || 'Failed to verify login code.');
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleResendLoginOtp = async () => {
    setMfaMessage('');
    try {
      const result = await authAPI.requestLoginOtp(mfaEmail || email);
      setMfaMessage(result.message || 'Login OTP sent.');
      notify.info(result.message || 'Login OTP sent.');
    } catch (err) {
      setMfaMessage(err.response?.data?.message || 'Failed to send login OTP.');
      notify.error(err.response?.data?.message || 'Failed to send login OTP.');
    }
  };

  const openPolicy = (policyKey) => {
    setActivePolicy(policyKey);
  };

  const closePolicy = () => {
    setActivePolicy(null);
  };

  const currentPolicy = activePolicy ? policyContent[activePolicy] : null;

  useEffect(() => {
    if (!activePolicy) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePolicy();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePolicy]);

  return (
    <div className="login-page-wrapper">
      <div className="login-welcome-section">
        <div className="login-welcome-shell">
          <div className="login-welcome-content">
            <div className="login-brand-row">
              <div className="login-logo-section">
                <img src={logo} alt="David Home Finishing Center logo" className="login-main-logo" />
              </div>
              <div>
                <p className="login-brand-name">David Home Finishing Center</p>
                <p className="login-brand-system">Inventory &amp; Sales System</p>
              </div>
            </div>

            <div className="login-system-pill">
              <span className="login-pill-dot" />
              <span>Inventory &amp; Sales System</span>
            </div>

            <h1 className="login-welcome-title">
              <span>Your </span>
              <span className="login-title-blue">Inventory</span>
              <span> &amp; </span>
              <span className="login-title-gold">Sales</span>
              <span className="login-title-line">Dashboard</span>
            </h1>

            <p className="login-welcome-subtitle">
              Sign in to monitor stock, track sales, and keep David
              Home Finishing Center running smoothly.
            </p>

            <div className="login-feature-list">
              <div className="login-feature-item">
                <span className="login-feature-icon"><Box size={19} /></span>
                <span>Live inventory tracking</span>
              </div>
              <div className="login-feature-item">
                <span className="login-feature-icon"><BarChart3 size={19} /></span>
                <span>Real-time sales reports</span>
              </div>
              <div className="login-feature-item">
                <span className="login-feature-icon"><CheckCircle2 size={19} /></span>
                <span>Admin &amp; employee access</span>
              </div>
            </div>

            <p className="login-welcome-copy">© 2026 David Home Finishing Center. All rights reserved.</p>
          </div>
        </div>
      </div>

      <div className="login-form-section">
        <div className="login-form-topbar">
          <button className="login-back-button" onClick={handleBack}>
            <ArrowLeft size={18} />
            <span>Back to Home</span>
          </button>
        </div>

        <div className="login-form-card">
          <div className="login-form-header">
            <h2 className="login-form-title">Log in to David Home Finishing Center</h2>
            <p className="login-form-subtitle">Enter your credentials to continue</p>
          </div>

          <form className="login-form-container" onSubmit={handleSubmit}>
            <div className="login-form-group">
              <label className="login-label">Email Address</label>
              <div className="login-input-shell">
                <Mail size={20} />
                <input
                  type="email"
                  placeholder="your@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="login-input"
                  required
                />
              </div>
            </div>

            <div className="login-form-group">
              <label className="login-label">Password</label>
              <div className="login-password-wrapper">
                <Lock size={20} className="login-lock-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="login-input"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="login-eye-button"
                >
                  {showPassword ? <EyeOff size={20} color="#6b7280" /> : <Eye size={20} color="#6b7280" />}
                </button>
              </div>
              <Link to="/forgot-password" className="login-forgot-link">
                Forgot Password?
              </Link>
            </div>

            {error && (
              <div className="login-error-box">
                {error}
              </div>
            )}

            {requiresVerification && (
              <div className="login-verify-box">
                <div>{verificationMessage || 'Email verification required.'}</div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="login-input"
                />
                <div className="login-inline-actions">
                  <button
                    type="button"
                    className="login-button"
                    onClick={handleVerifyEmail}
                    disabled={verifying}
                  >
                    {verifying ? 'Verifying...' : 'Verify Email'}
                  </button>
                  <button
                    type="button"
                    className="login-social-button"
                    onClick={handleResendOtp}
                  >
                    Resend Code
                  </button>
                </div>
              </div>
            )}

            {requiresMfa && (
              <div className="login-verify-box">
                <div>{mfaMessage || 'MFA required. Enter your login OTP.'}</div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit login code"
                  value={loginOtpCode}
                  onChange={(e) => setLoginOtpCode(e.target.value)}
                  className="login-input"
                />
                <div className="login-inline-actions">
                  <button
                    type="button"
                    className="login-button"
                    onClick={handleVerifyLoginOtp}
                    disabled={verifyingMfa}
                  >
                    {verifyingMfa ? 'Verifying...' : 'Verify Login Code'}
                  </button>
                  <button
                    type="button"
                    className="login-social-button"
                    onClick={handleResendLoginOtp}
                  >
                    Resend Login Code
                  </button>
                </div>
              </div>
            )}

            <button 
              type="submit" 
              className="login-button"
              disabled={loading || !acceptedPolicies}
            >
              {loading ? 'Logging in...' : 'Log In'}
            </button>

            <label className="login-policy-check">
              <input
                type="checkbox"
                checked={acceptedPolicies}
                onChange={(e) => setAcceptedPolicies(e.target.checked)}
              />
              <span className="login-policy-checkmark" />
              <span className="login-terms-text">
                I have read and agree to the{' '}
                <button
                  type="button"
                  className="login-terms-link"
                  onClick={() => openPolicy('terms')}
                >
                  Terms &amp; Conditions
                </button>
                {' '}and{' '}
                <button
                  type="button"
                  className="login-terms-link"
                  onClick={() => openPolicy('privacy')}
                >
                  Privacy Policy
                </button>
              </span>
            </label>
          </form>
        </div>
      </div>

      {currentPolicy && (
        <div
          className="login-policy-overlay"
          role="presentation"
          onClick={closePolicy}
        >
          <section
            className="login-policy-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-policy-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="login-policy-header">
              <div className="login-policy-title-row">
                <span className="login-policy-icon"><ShieldCheck size={20} /></span>
                <div>
                  <h2 id="login-policy-title">{currentPolicy.title}</h2>
                  <p>{currentPolicy.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                className="login-policy-close"
                onClick={closePolicy}
                aria-label="Close pop-up"
              >
                <X size={20} />
              </button>
            </div>

            <div className="login-policy-content">
              {currentPolicy.sections.map((section) => (
                <article className="login-policy-section" key={section.heading}>
                  <h3>{section.heading}</h3>
                  <p>{section.body}</p>
                </article>
              ))}
            </div>

            <div className="login-policy-footer">
              <button type="button" className="login-button" onClick={closePolicy}>
                I have read this
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
