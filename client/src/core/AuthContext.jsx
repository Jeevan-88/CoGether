import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_URL, parseApiResponse, formatNetworkError } from '../config/api.js';
import { getAccessToken, getRefreshToken, storeSession, clearSession } from './tokenStore.js';

const AuthContext = createContext(null);

const API_BASE = API_URL;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [entitlement, setEntitlement] = useState({ tier: 'free' });
  const [accessToken, setAccessToken] = useState(() => getAccessToken() || null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [guestRemainingSeconds, setGuestRemainingSeconds] = useState(null);
  const [isGuestExpired, setIsGuestExpired] = useState(false);

  // Restore authenticated session on mount
  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    // Local guest preview (server unreachable): clearly labelled, no
    // account/token, 5-minute sessionStorage expiry. Restored only when
    // there is no real stored session.
    try {
      const rawPreview = sessionStorage.getItem('cogether_local_guest_preview');
      if (rawPreview && !getAccessToken()) {
        const preview = JSON.parse(rawPreview);
        if (preview.expiresAt && new Date(preview.expiresAt).getTime() > Date.now()) {
          setUser({
            id: 'local-guest-preview',
            displayName: 'Guest (offline preview)',
            isGuest: true,
            isLocalPreview: true,
            guestExpiresAt: preview.expiresAt
          });
          setProfile({ username: 'guest', displayName: 'Guest (offline preview)', avatarConfig: null });
          setGuestRemainingSeconds(Math.max(0, Math.floor((new Date(preview.expiresAt).getTime() - Date.now()) / 1000)));
          setIsLoading(false);
          return;
        }
        sessionStorage.removeItem('cogether_local_guest_preview');
      }
    } catch (_e) {}
    const storedToken = getAccessToken();
    const storedRefreshToken = getRefreshToken();

    // No early return when storage is empty: a session may exist only in
    // the HttpOnly refresh cookie (e.g. returning from Google OAuth, which
    // deliberately never puts tokens in the URL or localStorage). The
    // refresh attempt below sends credentials:'include' and the server
    // accepts the cookie alone; anonymous visitors just get a 401.

    if (storedToken) {
      try {
        const res = await fetch(`${API_BASE}/api/v1/me`, {
          headers: { Authorization: `Bearer ${storedToken}` }
        });

        if (res.ok) {
          const data = await parseApiResponse(res);
          const isGuestUser = Boolean(data.isGuest);
          const guestExp = data.guestExpiresAt || null;

          if (isGuestUser && guestExp) {
            const remaining = Math.max(0, Math.floor((new Date(guestExp).getTime() - Date.now()) / 1000));
            if (remaining <= 0) {
              setIsGuestExpired(true);
              clearSession();
              setAccessToken(null);
              setUser(null);
              setProfile(null);
              setIsLoading(false);
              return;
            }
            setGuestRemainingSeconds(remaining);
          }

          setUser({
            id: data.id,
            name: data.name || data.profile?.displayName || null,
            email: data.primaryEmail,
            status: data.status,
            mfaEnabled: Boolean(data.mfaEnabled),
            emailVerified: Boolean(data.emailVerified || data.isVerified),
            isVerified: Boolean(data.emailVerified || data.isVerified),
            hasPassword: Boolean(data.hasPassword),
            onboardingCompleted: Boolean(data.onboardingCompleted),
            createdAt: data.createdAt || null,
            isGuest: isGuestUser,
            guestExpiresAt: guestExp,
            displayName: data.profile?.displayName || (isGuestUser ? 'Guest' : null)
          });
          setProfile(data.profile);
          setPreferences(data.preferences);
          setEntitlement(data.entitlement || { tier: 'free' });
          setAccessToken(storedToken);
          setIsLoading(false);
          return;
        }
      } catch (err) {
        console.warn('Session verification error:', err);
      }
    }

    // Attempt refresh token rotation via cookie AND/OR stored refresh token body
    try {
      const refreshRes = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        // x-cogether-client: custom header a cross-site simple request
        // cannot set; server origin-checks cookie-sourced refresh/logout
        // (CSRF defence for the HttpOnly cookie session).
        headers: { 'Content-Type': 'application/json', 'x-cogether-client': 'web' },
        credentials: 'include',
        // Cookie-only mode: getRefreshToken() is null, so no token is
        // sent in the body and the HttpOnly cookie alone restores us.
        body: JSON.stringify({ refreshToken: storedRefreshToken || undefined })
      });

      if (refreshRes.ok) {
        const refreshData = await parseApiResponse(refreshRes);
        storeSession({ accessToken: refreshData.accessToken, refreshToken: refreshData.refreshToken });
        setAccessToken(refreshData.accessToken);
        setUser(refreshData.user);
        setProfile(refreshData.profile);
        setPreferences(refreshData.preferences);
        setEntitlement(refreshData.entitlement || { tier: 'free' });
      } else if (refreshRes.status === 401 || refreshRes.status === 400 || refreshRes.status === 404) {
        // Session invalid or expired on server
        clearSession();
        setAccessToken(null);
        setUser(null);
        setProfile(null);
      }
    } catch (err) {
      console.warn('Session refresh network error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  // Server-authoritative AND anonymous browser 5-minute guest countdown across platform hubs
  useEffect(() => {
    if (isLoading) return undefined;

    if (user && !user.isGuest) {
      try {
        sessionStorage.removeItem('cogether_anon_preview_expires_at');
      } catch (_e) {}
      setGuestRemainingSeconds(null);
      setIsGuestExpired(false);
      return undefined;
    }

    const updateCountdown = () => {
      const path = typeof window !== 'undefined' ? window.location.pathname : '/';
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const inServiceModule =
        /\/(cowatch|watch|cinema|coplay|games|play|coshop|shop|costudy|study|room)/.test(path) ||
        /tab=(cinemaHub|gamesHub|coshop|studyHub)/.test(search);

      let expiresAt = null;
      if (user?.isGuest && user?.guestExpiresAt) {
        expiresAt = new Date(user.guestExpiresAt).getTime();
      } else if (!user && inServiceModule) {
        try {
          const saved = sessionStorage.getItem('cogether_anon_preview_expires_at');
          if (saved && Number(saved) > 0) {
            expiresAt = Number(saved);
          } else {
            expiresAt = Date.now() + 300 * 1000;
            sessionStorage.setItem('cogether_anon_preview_expires_at', String(expiresAt));
          }
        } catch (_e) {
          expiresAt = Date.now() + 300 * 1000;
        }
      }

      if (!expiresAt) {
        setGuestRemainingSeconds(null);
        return;
      }

      const diff = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setGuestRemainingSeconds(diff);

      if (diff <= 0) {
        setIsGuestExpired(true);
        if (user?.isGuest) {
          clearSession();
          setAccessToken(null);
          setUser(null);
          setProfile(null);
        }
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [user, isLoading]);

  // Start 5-minute Guest Exploration Session
  const startGuestSession = async (displayName = 'Guest') => {
    setAuthError(null);
    setIsGuestExpired(false);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName })
      });
      const data = await parseApiResponse(res);
      if (!res.ok || !data.token) {
        // Server unreachable (dead API host / 502-504 / HTML error page):
        // fall back to a clearly-labelled LOCAL guest preview. No fake
        // account, no token — rooms that need the server will say so.
        if (res.status >= 500 || ['API_UNAVAILABLE', 'BACKEND_UNAVAILABLE', 'BACKEND_ROUTE_UNAVAILABLE', 'INVALID_SERVER_RESPONSE'].includes(data.error)) {
          return startLocalGuestPreview(displayName);
        }
        setAuthError(data.message || data.error?.message || 'Failed to start guest session');
        return { success: false, ...data };
      }

      storeSession({ accessToken: data.token, clearRefreshToken: true });
      setAccessToken(data.token);
      setUser({
        id: data.user.id,
        displayName: data.user.displayName,
        isGuest: true,
        guestExpiresAt: data.expiresAt,
        durationSeconds: data.durationSeconds || 300
      });
      setProfile({
        username: data.user.displayName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'guest',
        displayName: data.user.displayName,
        avatarConfig: null
      });
      setPreferences({
        primaryInterest: 'all',
        interests: [],
        timezone: 'UTC',
        language: 'en'
      });
      setEntitlement({ tier: 'free' });
      setGuestRemainingSeconds(data.durationSeconds || 300);
      return { success: true, ...data };
    } catch (err) {
      return startLocalGuestPreview(displayName);
    }
  };

  const startLocalGuestPreview = (displayName = 'Guest') => {
    const expiresAt = new Date(Date.now() + 300 * 1000).toISOString();
    try {
      sessionStorage.setItem('cogether_local_guest_preview', JSON.stringify({ expiresAt }));
    } catch (_e) {}
    setAccessToken(null);
    setUser({
      id: 'local-guest-preview',
      displayName: 'Guest (offline preview)',
      isGuest: true,
      isLocalPreview: true,
      guestExpiresAt: expiresAt
    });
    setProfile({ username: 'guest', displayName: 'Guest (offline preview)', avatarConfig: null });
    setPreferences({ primaryInterest: 'all', interests: [], timezone: 'UTC', language: 'en' });
    setEntitlement({ tier: 'free' });
    setGuestRemainingSeconds(300);
    setIsGuestExpired(false);
    return {
      success: true,
      localPreview: true,
      token: null,
      message: 'Sign-in service unreachable — started a local guest preview (no account created).'
    };
  };

  // Direct registration with Email, Password (Argon2id), Handle & Profile Setup
  const registerWithPassword = async ({
    email,
    password,
    username,
    displayName,
    firstName,
    lastName,
    avatarUrl,
    avatarConfig,
    preferences: regPreferences
  }) => {
    setAuthError(null);
    try {
      const preferencesToSave = regPreferences || preferences || {
        primaryInterest: 'all',
        interests: [],
        timezone: 'UTC',
        language: 'en'
      };

      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          password,
          username,
          displayName,
          firstName,
          lastName,
          avatarUrl,
          avatarConfig,
          preferences: preferencesToSave
        })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || data.error?.message || 'Registration failed');
        return { success: false, ...data };
      }

      if (data.mfaRequired) {
        return { success: true, mfaRequired: true, mfaTicket: data.mfaTicket };
      }
      storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      setAccessToken(data.accessToken);
      setUser(data.user);
      setProfile(data.profile);
      setPreferences(data.preferences);
      setEntitlement(data.entitlement || { tier: 'free' });
      setIsGuestExpired(false);
      setGuestRemainingSeconds(null);

      return { success: true, ...data };
    } catch (err) {
      const msg = formatNetworkError(err, 'Unable to reach the sign-up service.');
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Request passwordless 6-digit OTP
  const requestOtp = async (email, purpose = 'signup', loginChallenge = null) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/email/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose, ...(loginChallenge ? { loginChallenge } : {}) })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || data.error?.message || 'Failed to request verification passcode');
        return { success: false, ...data };
      }

      return { success: true, ...data };
    } catch (err) {
      const msg = formatNetworkError(err, 'Unable to reach the sign-in service.');
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Verify OTP and mint real session
  const verifyOtp = async (email, otp, userDetails = {}) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/email/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, otp, ...userDetails })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || data.error?.message || 'Invalid verification passcode');
        return { success: false, ...data };
      }

      if (data.mfaRequired) {
        return { success: true, mfaRequired: true, mfaTicket: data.mfaTicket };
      }
      storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      setAccessToken(data.accessToken);
      setUser(data.user);
      setProfile(data.profile);
      setPreferences(data.preferences);
      setEntitlement(data.entitlement || { tier: 'free' });

      return { success: true, ...data };
    } catch (err) {
      const msg = formatNetworkError(err, 'Unable to reach the sign-in service.');
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Email & Password Login
  const loginWithPassword = async (email, password, rememberMe = false, options = {}) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(
          options.requireOtpChallenge
            ? { email, password, rememberMe, requireOtpChallenge: true }
            : { email, password, rememberMe, directLogin: true }
        )
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || 'Invalid email or password');
        return { success: false, ...data };
      }

      if (data.mfaRequired) {
        return { success: true, mfaRequired: true, mfaTicket: data.mfaTicket };
      }

      if (data.otpRequired) {
        return {
          success: true,
          otpRequired: true,
          loginChallenge: data.loginChallenge,
          email: data.email,
          expiresInSeconds: data.expiresInSeconds
        };
      }

      storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      setAccessToken(data.accessToken);
      setUser(data.user);
      setProfile(data.profile);
      setPreferences(data.preferences);
      setEntitlement(data.entitlement || { tier: 'free' });

      return { success: true, ...data };
    } catch (err) {
      const msg = formatNetworkError(err, 'Unable to reach login service.');
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Verify MFA Login Challenge (TOTP code or recovery code)
  const verifyMfaLogin = async (mfaTicket, { code, recoveryCode }) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/mfa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mfaTicket, code, recoveryCode })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || 'MFA verification failed');
        return { success: false, ...data };
      }

      if (data.mfaRequired) {
        return { success: true, mfaRequired: true, mfaTicket: data.mfaTicket };
      }
      storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      setAccessToken(data.accessToken);
      setUser(data.user);
      setProfile(data.profile);
      setPreferences(data.preferences);
      setEntitlement(data.entitlement || { tier: 'free' });

      return { success: true, ...data };
    } catch (err) {
      const msg = formatNetworkError(err, 'Unable to reach the sign-in service.');
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Request password reset passcode
  const requestPasswordReset = async (email) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/password/forgot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await parseApiResponse(res);
      return data;
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: 'Network error requesting password reset' };
    }
  };

  // Reset password with verified OTP
  const resetPassword = async (email, otp, newPassword) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/password/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, newPassword })
      });
      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || 'Failed to reset password');
        return { success: false, ...data };
      }
      return { success: true, ...data };
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: 'Network error resetting password' };
    }
  };

  // Set or update password for authenticated user
  const setPassword = async (newPassword, currentPassword = null) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/password/set`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ newPassword, currentPassword })
      });
      const data = await parseApiResponse(res);
      if (res.ok && data.success) {
        setUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
      }
      return data;
    } catch (err) {
      return { success: false, error: 'SET_PASSWORD_FAILED', message: err.message };
    }
  };

  // MFA Management APIs
  const getMfaStatus = async () => {
    const token = accessToken || getAccessToken();
    if (!token) return { enabled: false };
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/mfa/status`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return await parseApiResponse(res);
    } catch (e) {
      return { enabled: false };
    }
  };

  const enrollMfa = async () => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/mfa/enroll`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      return await parseApiResponse(res);
    } catch (err) {
      return { success: false, error: 'ENROLL_FAILED', message: err.message };
    }
  };

  const confirmMfa = async (code) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/mfa/confirm`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ code })
      });
      return await parseApiResponse(res);
    } catch (err) {
      return { success: false, error: 'CONFIRM_FAILED', message: err.message };
    }
  };

  const disableMfa = async (passwordOrCode) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/mfa/disable`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password: passwordOrCode, code: passwordOrCode })
      });
      return await parseApiResponse(res);
    } catch (err) {
      return { success: false, error: 'DISABLE_FAILED', message: err.message };
    }
  };

  // Verify Google OAuth token
  const loginWithGoogleToken = async (idToken) => {
    setAuthError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/google/verify-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        setAuthError(data.message || data.error?.message || 'Google authentication failed');
        return { success: false, ...data };
      }

      if (data.mfaRequired) {
        return { success: true, mfaRequired: true, mfaTicket: data.mfaTicket };
      }
      storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      setAccessToken(data.accessToken);
      setUser(data.user);
      setProfile(data.profile);
      setPreferences(data.preferences);
      setEntitlement(data.entitlement || { tier: 'free' });

      return { success: true, ...data };
    } catch (err) {
      const msg = 'Failed to authenticate with Google';
      setAuthError(msg);
      return { success: false, error: 'NETWORK_ERROR', message: msg };
    }
  };

  // Update Profile details (username, displayName, firstName, lastName, bio, avatarConfig)
  const updateProfile = async (updates) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/me/profile`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        return { success: false, error: data.error, message: data.message };
      }

      setProfile(data.profile);
      if (data.onboardingCompleted !== undefined) {
        setUser((prev) => (
          prev
            ? {
                ...prev,
                onboardingCompleted: Boolean(data.onboardingCompleted),
                displayName: data.profile?.displayName || prev.displayName
              }
            : prev
        ));
      }
      return {
        success: true,
        profile: data.profile,
        ...(data.onboardingCompleted !== undefined ? { onboardingCompleted: data.onboardingCompleted } : {})
      };
    } catch (err) {
      return { success: false, error: 'UPDATE_FAILED', message: err.message };
    }
  };

  // Check username availability & get suggestions
  const checkUsername = async (rawUsername, { suggest = false } = {}) => {
    try {
      const token = accessToken || getAccessToken();
      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const params = new URLSearchParams({ username: rawUsername });
      if (suggest) params.set('suggest', 'true');
      const res = await fetch(`${API_BASE}/api/v1/auth/check-username?${params.toString()}`, {
        headers
      });
      const data = await parseApiResponse(res);
      return data;
    } catch (err) {
      return { success: false, available: false, error: 'NETWORK_ERROR', message: 'Unable to check availability.' };
    }
  };

  // Query configured social auth providers
  const fetchAuthProviders = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/providers`);
      if (!res.ok) return { google: false, apple: false, telegram: false, unavailable: true };
      const data = await parseApiResponse(res);
      if (!data.providers) return { google: false, apple: false, telegram: false, unavailable: true };
      return data.providers;
    } catch (_err) {
      return { google: false, apple: false, telegram: false, unavailable: true };
    }
  }, []);

  // Upload and persist avatar image
  const uploadAvatar = async (base64Image, mimeType = 'image/jpeg') => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/me/avatar`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ image: base64Image, mimeType })
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        return { success: false, error: data.error, message: data.message };
      }

      setProfile(data.profile);
      return { success: true, avatarUrl: data.avatarUrl, profile: data.profile };
    } catch (err) {
      return { success: false, error: 'UPLOAD_FAILED', message: err.message };
    }
  };

  // Update Preferences (interests, timezone, language)
  const updatePreferences = async (updates) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/me/preferences`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });

      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        return { success: false, error: data.error };
      }

      setPreferences(data.preferences);
      return { success: true, preferences: data.preferences };
    } catch (err) {
      return { success: false, error: 'UPDATE_FAILED', message: err.message };
    }
  };

  // Create an opaque invite link
  const createInvite = async ({ resourceType = 'platform', resourceId = null, maxUses = 10, expiresInDays = 7 } = {}) => {
    const token = accessToken || getAccessToken();
    if (!token) return { success: false, error: 'UNAUTHORIZED' };
    try {
      const res = await fetch(`${API_BASE}/api/v1/invites`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ resourceType, resourceId, maxUses, expiresInDays })
      });

      const data = await parseApiResponse(res);
      return data;
    } catch (err) {
      return { success: false, error: 'INVITE_CREATE_FAILED', message: err.message };
    }
  };

  // Log out of session
  const logout = async () => {
    try {
      const headers = { 'Content-Type': 'application/json', 'x-cogether-client': 'web' };
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }
      const refreshToken = getRefreshToken();
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ refreshToken })
      });
    } catch (e) {}

    clearSession();
    try {
      sessionStorage.removeItem('cogether_signup_draft_v1');
      sessionStorage.removeItem('cogether_local_guest_preview');
    } catch (_e) {}
    setAccessToken(null);
    setUser(null);
    setProfile(null);
    setPreferences(null);
  };

  const deleteAccount = async (password, confirmation) => {
    const token = accessToken || getAccessToken();
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/account`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ password, confirmation })
      });
      const data = await parseApiResponse(res);
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'DELETE_FAILED', message: data.message || 'Failed to delete account' };
      }
      clearSession();
      sessionStorage.clear();
      setAccessToken(null);
      setUser(null);
      setProfile(null);
      setPreferences(null);
      return { success: true, message: data.message };
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: err.message };
    }
  };

  const value = {
    user,
    profile,
    preferences,
    entitlement,
    accessToken,
    getAccessToken: () => accessToken || getAccessToken() || null,
    isAuthenticated: !!user && !!accessToken,
    isLoading,
    authError,
    setAuthError,
    requestOtp,
    verifyOtp,
    loginWithPassword,
    verifyMfaLogin,
    requestPasswordReset,
    resetPassword,
    setPassword,
    getMfaStatus,
    enrollMfa,
    confirmMfa,
    disableMfa,
    loginWithGoogleToken,
    updateProfile,
    checkUsername,
    fetchAuthProviders,
    uploadAvatar,
    updatePreferences,
    createInvite,
    logout,
    deleteAccount,
    restoreSession,
    startGuestSession,
    registerWithPassword,
    isGuest: Boolean(user?.isGuest),
    isGuestExpired,
    guestRemainingSeconds,
    guestExpiresAt: user?.guestExpiresAt || null
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
