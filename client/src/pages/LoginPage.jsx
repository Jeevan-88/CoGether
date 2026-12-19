import React, { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { API_URL, parseApiResponse, formatNetworkError } from '../config/api.js';
import { useAuth } from '../core/AuthContext.jsx';
import { analytics } from '../core/analytics.js';
import './AuthStyles.css';
import { setAccessToken, setRefreshToken } from '../core/tokenStore.js';

const REMEMBERED_EMAIL_KEY = 'cogether_remembered_email';

export default function LoginPage({ onNavigate, onLoginSuccess }) {
  const { restoreSession } = useAuth();
  // Email persistence is opt-in only ("Remember me" below): the email is
  // stored solely when the user previously ticked the box, and removed
  // when they sign in without it. Passwords are never persisted/prefilled.
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem(REMEMBERED_EMAIL_KEY) || ''; } catch { return ''; }
  });
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try { return Boolean(localStorage.getItem(REMEMBERED_EMAIL_KEY)); } catch { return false; }
  });
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const navigateTo = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const errors = {};
    if (!email.trim()) errors.email = 'Please enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email address, like you@example.com.';
    if (!password) errors.password = 'Please enter your password.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      document.getElementById(errors.email ? 'login-email' : 'login-password')?.focus();
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          rememberMe,
          directLogin: true
        })
      });

      const data = await parseApiResponse(response);

      if (!response.ok || !data.success) {
        if (response.status === 429 || data.error?.code === 'ACCOUNT_LOCKED') {
          setErrorMessage(
            data.error?.message || 'Account temporarily locked due to excessive failed attempts. Please wait 15 minutes.'
          );
        } else {
          setErrorMessage(data.error?.message || data.message || 'Invalid email or password.');
        }
        return;
      }

      if (data.mfaRequired) {
        setErrorMessage('Two-factor authentication is enabled on this account. Complete sign-in from the CoGether sign-in panel to enter your authenticator code.');
        return;
      }
      try {
        if (rememberMe) localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
        else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      } catch { /* storage unavailable */ }
      if (data.accessToken) {
        setAccessToken(data.accessToken);
      }
      if (data.refreshToken) {
        setRefreshToken(data.refreshToken);
      }

      analytics.trackEvent('login_completed', { method: 'password' });
      await restoreSession?.().catch(() => {});

      setSuccessMessage('Logged in successfully! Redirecting...');

      if (onLoginSuccess) {
        onLoginSuccess(data.user);
      }

      setTimeout(() => {
        navigateTo('/dashboard');
      }, 600);
    } catch (err) {
      setErrorMessage(formatNetworkError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-container">
        <div className="auth-header">
          <a href="/" onClick={(e) => { e.preventDefault(); navigateTo('/'); }} className="auth-brand-logo">
            Co<span>Gether</span>
          </a>
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-subtitle">Sign in to your CoGether account to jump into rooms and live spaces.</p>
        </div>

        {errorMessage && (
          <div className="auth-alert-error" role="alert" style={{ marginBottom: '20px' }}>
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="auth-alert-success" role="alert" style={{ marginBottom: '20px' }}>
            <CheckCircle2 size={18} />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="auth-field-group">
            <label className="auth-label" htmlFor="login-email">Email Address</label>
            <div className="auth-input-wrapper">
              <Mail size={18} className="auth-input-icon" />
              <input
                id="login-email"
                type="email"
                className="auth-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFieldErrors((f) => ({ ...f, email: undefined })); }}
                required
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              />
            </div>
            {fieldErrors.email && <p id="login-email-error" className="auth-field-error" role="alert">{fieldErrors.email}</p>}
          </div>

          <div className="auth-field-group">
            <label className="auth-label" htmlFor="login-password">Password</label>
            <div className="auth-input-wrapper">
              <Lock size={18} className="auth-input-icon" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="auth-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setFieldErrors((f) => ({ ...f, password: undefined })); }}
                required
                autoComplete="current-password"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              />
              <button
                type="button"
                className="auth-toggle-pwd"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fieldErrors.password && <p id="login-password-error" className="auth-field-error" role="alert">{fieldErrors.password}</p>}
          </div>

          <div className="auth-row-options">
            <label className="auth-checkbox-label">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              Remember me
            </label>
            <a
              href="/forgot-password"
              onClick={(e) => { e.preventDefault(); navigateTo('/forgot-password'); }}
              className="auth-forgot-link"
            >
              Forgot password?
            </a>
          </div>

          <button
            type="submit"
            className="auth-submit-btn"
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
            {!loading && <ArrowRight size={18} />}
          </button>
          <p className="auth-alt-methods">
            Prefer Google, an email passcode, or exploring as a guest?{' '}
            <a href="/" onClick={(e) => { e.preventDefault(); navigateTo('/'); }}>
              Open the sign-in panel
            </a>
          </p>
        </form>

        <div className="auth-footer">
          Don't have an account?{' '}
          <a href="/signup" onClick={(e) => { e.preventDefault(); navigateTo('/signup'); }}>
            Create one
          </a>
        </div>
      </div>
    </div>
  );
}
