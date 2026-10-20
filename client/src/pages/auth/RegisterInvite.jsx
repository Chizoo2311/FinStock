import { passwordPolicyError } from '../../utils/passwordPolicy';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Box, CheckCircle2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authAPI } from '../../services/api';
import { notify } from '../../services/notify';
import '../../styles/pages/RegisterInvite.css';
import logo from "../../assets/david.svg";
import { useErrorToast } from '../../hooks/useErrorToast';

const PHONE_MAX_LENGTH = 11;
const FULL_NAME_REGEX = /^[A-Za-z\s]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterInvite() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const registrationInFlight = useRef(false);
  const [error, setError] = useState('');
  const [inviteStatus, setInviteStatus] = useState('checking');
  useErrorToast(inviteStatus === 'valid' ? error : '');
  const inviteToken = String(searchParams.get('invite') || '').trim();
  const [formData, setFormData] = useState({
    // Step 1 - Business Information
    businessName: '',
    businessType: '',
    businessAddress: '',
    contactNumber: '',
    businessEmail: '',
    
    // Step 2 - Business Owner Information
    fullName: '',
    ownerContactNumber: '',
    ownerEmailAddress: '',
    
    // Step 3 - Account Setup
    password: '',
    confirmPassword: ''
  });

  useEffect(() => {
    let mounted = true;

    const validateInvite = async () => {
      if (!inviteToken) {
        if (!mounted) return;
        setInviteStatus('invalid');
        setError('A valid registration invite is required to access this page.');
        return;
      }

      try {
        await authAPI.validateRegistrationInvite(inviteToken);
        if (!mounted) return;
        setInviteStatus('valid');
        setError('');
      } catch (err) {
        if (!mounted) return;
        setInviteStatus('invalid');
        setError(err.response?.data?.message || 'Invalid or expired registration invite.');
      }
    };

    validateInvite();
    return () => { mounted = false; };
  }, [inviteToken]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let nextValue = value;

    if (name === 'contactNumber' || name === 'ownerContactNumber') {
      nextValue = value.replace(/\D+/g, '').slice(0, PHONE_MAX_LENGTH);
    } else if (name === 'fullName') {
      nextValue = value.replace(/[^A-Za-z\s]/g, '');
    } else if (name === 'businessEmail' || name === 'ownerEmailAddress') {
      nextValue = value.replace(/\s+/g, '');
    }

    setFormData(prev => ({
      ...prev,
      [name]: nextValue
    }));
    setError(''); // Clear error on input change
  };

  const validateStep = () => {
    switch (currentStep) {
      case 0:
        if (!formData.businessName || !formData.businessType || 
            !formData.businessAddress || !formData.contactNumber || 
            !formData.businessEmail) {
          setError('Please fill in all business information fields');
          return false;
        }
        if (!/^\d{1,11}$/.test(formData.contactNumber)) {
          setError('Business contact number must contain digits only and be 15 characters or less');
          return false;
        }
        if (!EMAIL_REGEX.test(formData.businessEmail)) {
          setError('Please enter a valid business email');
          return false;
        }
        break;
      case 1:
        if (!formData.fullName || !formData.ownerContactNumber || 
            !formData.ownerEmailAddress) {
          setError('Please fill in all owner information fields');
          return false;
        }
        if (!FULL_NAME_REGEX.test(formData.fullName.trim())) {
          setError('Full name must contain letters and spaces only');
          return false;
        }
        if (!/^\d{1,11}$/.test(formData.ownerContactNumber)) {
          setError('Contact number must contain digits only and be 15 characters or less');
          return false;
        }
        if (!EMAIL_REGEX.test(formData.ownerEmailAddress)) {
          setError('Please enter a valid email address');
          return false;
        }
        break;
      case 2:
        if (!formData.password || !formData.confirmPassword) {
          setError('Please fill in all password fields');
          return false;
        }
        if (passwordPolicyError(formData.password)) {
          setError(passwordPolicyError(formData.password));
          return false;
        }
        if (formData.password !== formData.confirmPassword) {
          setError('Passwords do not match');
          return false;
        }
        break;
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateStep()) {
      return;
    }

    if (currentStep < 2) {
      setCurrentStep(currentStep + 1);
    } else {
      // Final step - submit form
      if (inviteStatus !== 'valid') {
        setError('A valid registration invite is required to create an account.');
        return;
      }
      if (registrationInFlight.current) return;
      registrationInFlight.current = true;
      setLoading(true);
      setError('');

      try {
        const response = await authAPI.register({
          ...formData,
          inviteToken
        });
        
        notify.success(response.message);
        navigate('/login');
      } catch (err) {
        console.error('Registration error:', err);
        setError(err.response?.data?.message || 'Registration failed. Please try again.');
      } finally {
        registrationInFlight.current = false;
        setLoading(false);
      }
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
      setError('');
    }
  };

  const handleBack = () => {
    navigate('/');
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <>
            <h2 className="form-title">Let's get started</h2>
            <p className="form-subtitle">Business Information</p>
            
            <div className="form-group">
              <label htmlFor="businessName">Business Name</label>
              <input
                type="text"
                id="businessName"
                name="businessName"
                value={formData.businessName}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Enter your business name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="businessType">Business Type/Industry</label>
              <input
                type="text"
                id="businessType"
                name="businessType"
                value={formData.businessType}
                onChange={handleInputChange}
                className="form-input"
                placeholder="e.g., Retail, Restaurant, Services"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="businessAddress">Business Address</label>
              <input
                type="text"
                id="businessAddress"
                name="businessAddress"
                value={formData.businessAddress}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Enter your business address"
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group half">
                <label htmlFor="contactNumber">Business Contact Number</label>
                <input
                  type="tel"
                  id="contactNumber"
                  name="contactNumber"
                  value={formData.contactNumber}
                  onChange={handleInputChange}
                  className="form-input"
                  placeholder="(123) 456-7890"
                  inputMode="numeric"
                  maxLength={PHONE_MAX_LENGTH}
                  required
                />
              </div>

              <div className="form-group half">
                <label htmlFor="businessEmail">Business Email</label>
                <input
                  type="email"
                  id="businessEmail"
                  name="businessEmail"
                  value={formData.businessEmail}
                  onChange={handleInputChange}
                  className="form-input"
                  placeholder="business@example.com"
                  maxLength={254}
                  required
                />
              </div>
            </div>
          </>
        );
      
      case 1:
        return (
          <>
            <h2 className="form-title">Let's get started</h2>
            <p className="form-subtitle">Business Owner Information</p>
            
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                type="text"
                id="fullName"
                name="fullName"
                value={formData.fullName}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Enter your full name"
                maxLength={100}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group half">
                <label htmlFor="ownerContactNumber">Contact Number</label>
                <input
                  type="tel"
                  id="ownerContactNumber"
                  name="ownerContactNumber"
                  value={formData.ownerContactNumber}
                  onChange={handleInputChange}
                  className="form-input"
                  placeholder="(123) 456-7890"
                  inputMode="numeric"
                  maxLength={PHONE_MAX_LENGTH}
                  required
                />
              </div>

              <div className="form-group half">
                <label htmlFor="ownerEmailAddress">Email Address</label>
                <input
                  type="email"
                  id="ownerEmailAddress"
                  name="ownerEmailAddress"
                  value={formData.ownerEmailAddress}
                  onChange={handleInputChange}
                  className="form-input"
                  placeholder="you@example.com"
                  maxLength={254}
                  required
                />
              </div>
            </div>
          </>
        );
      
      case 2:
        return (
          <>
            <h2 className="form-title">Let's get started</h2>
            <p className="form-subtitle">Account Setup</p>
            
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Create a strong password (8+ characters)"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Confirm your password"
                required
              />
            </div>
          </>
        );
      
      default:
        return null;
    }
  };

  return (
    <div className="get-started-container">
      <div className="left-panel">
        <div className="left-shell">
          <div className="left-content">
            <div className="signup-brand-row">
              <div className="logo-section">
                <img src={logo} alt="David Home Finishing Center logo" className="main-logo" />
              </div>
              <div>
                <p className="signup-brand-name">David Home Finishing Center</p>
                <p className="signup-brand-system">Inventory &amp; Sales System</p>
              </div>
            </div>

            <div className="signup-system-pill">
              <span className="signup-pill-dot" />
              <span>Inventory &amp; Sales System</span>
            </div>
            
            <h1 className="main-heading">
              <span>Your </span>
              <span className="main-heading-blue">Inventory</span>
              <span> &amp; </span>
              <span className="main-heading-gold">Sales</span>
              <span className="main-heading-line">Dashboard</span>
            </h1>
            
            <p className="sub-heading">
              Create your account to monitor stock, track sales, and keep David
              Home Finishing Center running smoothly.
            </p>

            <div className="signup-feature-list">
              <div className="signup-feature-item">
                <span className="signup-feature-icon"><Box size={19} /></span>
                <span>Live inventory tracking</span>
              </div>
              <div className="signup-feature-item">
                <span className="signup-feature-icon"><BarChart3 size={19} /></span>
                <span>Real-time sales reports</span>
              </div>
              <div className="signup-feature-item">
                <span className="signup-feature-icon"><CheckCircle2 size={19} /></span>
                <span>Admin &amp; employee access</span>
              </div>
            </div>

            <p className="left-copy">© 2026 David Home Finishing Center. All rights reserved.</p>
          </div>
        </div>
      </div>

      {/* Right Panel - Form Section */}
      <div className="right-panel">
        <div className="login-form-topbar">
          <button className="login-back-button" onClick={handleBack}>
            <ArrowLeft size={20} />
            <span>Back to Home</span>
          </button>
        </div>

        <div className="form-container">
          <form className="signup-form" onSubmit={(e) => e.preventDefault()}>
            {inviteStatus === 'checking' ? (
              <>
                <h2 className="form-title">Checking Invite</h2>
                <p className="form-subtitle">Please wait while your registration link is verified.</p>
              </>
            ) : (
              renderStepContent()
            )}

            {error && inviteStatus === 'invalid' && (
              <div className="form-error-box">
                {error}
              </div>
            )}

            {inviteStatus === 'valid' ? (
              <>
                <div className="step-indicator">
                  <span className={`dot ${currentStep === 0 ? 'active' : ''}`}></span>
                  <span className={`dot ${currentStep === 1 ? 'active' : ''}`}></span>
                  <span className={`dot ${currentStep === 2 ? 'active' : ''}`}></span>
                </div>

                {currentStep === 0 ? (
                  <button 
                    type="button" 
                    className="next-button" 
                    onClick={handleNext}
                    disabled={loading}
                  >
                    Next
                  </button>
                ) : (
                  <div className="button-group">
                    <button 
                      type="button" 
                      className="back-step-button" 
                      onClick={handlePrevious}
                      disabled={loading}
                    >
                      Back
                    </button>
                    <button 
                      type="button" 
                      className={currentStep === 2 ? 'create-account-button' : 'next-button'} 
                      onClick={handleNext}
                      disabled={loading}
                    >
                      {loading ? 'Processing...' : (currentStep === 2 ? 'Create Account' : 'Next')}
                    </button>
                  </div>
                )}
              </>
            ) : (
                <button 
                  type="button" 
                  className="next-button"
                  onClick={handleBack}
                >
                  Back to Home
                </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
