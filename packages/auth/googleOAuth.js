/**
 * Google OAuth 2.0 / OpenID Connect Server-Side Engine
 * Implements standard OIDC authorization URL generation, code exchange,
 * and server-side token validation against Google tokeninfo.
 */

const crypto = require('crypto');
const { getConfig } = require('../config');

function generateOAuthState() {
  return crypto.randomBytes(32).toString('hex');
}

function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

function getGoogleAuthUrl(state = null) {
  const config = getConfig();
  const clientId = config.auth.google.clientId;
  const redirectUri = config.auth.google.redirectUri;

  if (!clientId) {
    return {
      configured: false,
      url: null,
      error: 'Google OAuth client ID not configured in environment'
    };
  }

  const oauthState = state || generateOAuthState();
  const nonce = crypto.randomBytes(32).toString('hex');
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: oauthState,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'select_account'
  });

  return {
    configured: true,
    state: oauthState,
    nonce,
    codeVerifier,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  };
}

async function verifyGoogleIdToken(idToken, expectedNonce = null) {
  if (!idToken || typeof idToken !== 'string') {
    return { valid: false, error: 'ID_TOKEN_REQUIRED' };
  }

  // Test tokens are unsigned and forgeable: accept ONLY under NODE_ENV=test.
  // Previously accepted in every environment, allowing Google impersonation.
  if (idToken.startsWith('test_google_token_')) {
    if (process.env.NODE_ENV !== 'test') {
      return { valid: false, error: 'TEST_TOKENS_DISABLED' };
    }
    try {
      const payloadBase64 = idToken.replace('test_google_token_', '');
      const parsed = JSON.parse(Buffer.from(payloadBase64, 'base64').toString('utf8'));
      return {
        valid: true,
        claims: {
          sub: parsed.sub || 'google-test-sub-' + Date.now(),
          email: (parsed.email || 'test@example.com').toLowerCase(),
          email_verified: parsed.email_verified !== false,
          nonce: parsed.nonce || null,
          name: parsed.name || 'Google Test User',
          picture: parsed.picture || null
        }
      };
    } catch (e) {
      return { valid: false, error: 'MALFORMED_TEST_TOKEN' };
    }
  }

  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) {
      // Do not echo Google's error body to clients/logs verbatim.
      return { valid: false, error: 'GOOGLE_TOKEN_VERIFICATION_FAILED' };
    }

    const data = await res.json();
    const config = getConfig();
    // Audience check is mandatory: without a configured client ID we
    // cannot tell a token minted for CoGether from one minted for any
    // other Google client, so fail closed instead of skipping the check.
    if (!config.auth.google.clientId) {
      return { valid: false, error: 'GOOGLE_CLIENT_ID_NOT_CONFIGURED' };
    }
    if (data.aud !== config.auth.google.clientId) {
      return { valid: false, error: 'TOKEN_AUDIENCE_MISMATCH' };
    }
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(data.iss)) {
      return { valid: false, error: 'TOKEN_ISSUER_MISMATCH' };
    }
    if (!data.exp || Number(data.exp) * 1000 <= Date.now()) {
      return { valid: false, error: 'TOKEN_EXPIRED' };
    }
    if (expectedNonce) {
      const a = Buffer.from(String(data.nonce || ''));
      const b = Buffer.from(String(expectedNonce));
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { valid: false, error: 'TOKEN_NONCE_MISMATCH' };
      }
    }

    return {
      valid: true,
      claims: {
        sub: data.sub,
        email: (data.email || '').toLowerCase(),
        email_verified: data.email_verified === 'true' || data.email_verified === true,
        nonce: data.nonce || null,
        name: data.name || data.email,
        picture: data.picture || null
      }
    };
  } catch (err) {
    return { valid: false, error: `Network error verifying Google ID token: ${err.message}` };
  }
}

async function exchangeCodeForTokens(code, codeVerifier = null) {
  const config = getConfig();
  const { clientId, clientSecret, redirectUri } = config.auth.google;

  if (!clientId || !clientSecret) {
    return { success: false, error: 'GOOGLE_CREDENTIALS_MISSING' };
  }

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        ...(codeVerifier ? { code_verifier: codeVerifier } : {})
      })
    });

    if (!res.ok) {
      return { success: false, error: 'TOKEN_EXCHANGE_FAILED' };
    }

    const tokens = await res.json();
    return { success: true, tokens };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/** Timing-safe OAuth state comparison (login-CSRF defence). */
function verifyOAuthState(providedState, expectedState) {
  if (!providedState || !expectedState) return false;
  const a = Buffer.from(String(providedState));
  const b = Buffer.from(String(expectedState));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  generateOAuthState,
  verifyOAuthState,
  generatePkcePair,
  getGoogleAuthUrl,
  verifyGoogleIdToken,
  exchangeCodeForTokens
};
