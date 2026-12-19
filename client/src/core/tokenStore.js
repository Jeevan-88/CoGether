/**
 * tokenStore — the single place client code reads/writes auth tokens.
 *
 * Today tokens live in localStorage under the historical keys below
 * (unchanged, so existing sessions keep working). The server ALSO sets
 * HttpOnly `cogether_access` / `cogether_refresh` cookies on login,
 * signup and refresh, and `/api/v1/auth/refresh` accepts the refresh
 * cookie with no body token.
 *
 * The planned migration to cookie-only sessions (see
 * ~/workspace/cogether-auth-token-plan.md) then only has to change this
 * module: stop persisting the refresh token, keep the short-lived
 * access token in memory, and let the HttpOnly cookie restore the
 * session. Call sites must not touch localStorage token keys directly.
 *
 * All access is guarded: storage can throw (private mode, quota,
 * disabled cookies/storage) and must never break an auth flow.
 */

export const ACCESS_TOKEN_KEY = 'cogether_access_token';
export const REFRESH_TOKEN_KEY = 'cogether_refresh_token';
// Legacy guest/socket token key used by useWebRTC. Kept distinct from the
// member access token so a guest socket session never clobbers it.
export const LEGACY_GUEST_TOKEN_KEY = 'cogether_jwt';

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_e) {
    return null;
  }
}

function read(key) {
  try {
    return storage()?.getItem(key) || null;
  } catch (_e) {
    return null;
  }
}

function write(key, value) {
  try {
    if (value) storage()?.setItem(key, value);
    else storage()?.removeItem(key);
  } catch (_e) {
    /* storage unavailable: session still works in-memory / via cookie */
  }
}

function remove(key) {
  try {
    storage()?.removeItem(key);
  } catch (_e) {
    /* ignore */
  }
}

export function getAccessToken() {
  return read(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return read(REFRESH_TOKEN_KEY);
}

export function setAccessToken(token) {
  write(ACCESS_TOKEN_KEY, token);
}

export function setRefreshToken(token) {
  write(REFRESH_TOKEN_KEY, token);
}

/**
 * Persist a session returned by login/signup/refresh/MFA/Google/guest.
 * Only fields present in the payload are written, matching the previous
 * per-call-site behaviour exactly:
 * - guest sessions pass { accessToken, clearRefreshToken: true }
 * - flows that may omit refreshToken leave the stored one untouched.
 */
export function storeSession({ accessToken, refreshToken, clearRefreshToken = false } = {}) {
  if (accessToken) write(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) write(REFRESH_TOKEN_KEY, refreshToken);
  else if (clearRefreshToken) remove(REFRESH_TOKEN_KEY);
}

export function clearSession() {
  remove(ACCESS_TOKEN_KEY);
  remove(REFRESH_TOKEN_KEY);
}

export function getLegacyGuestToken() {
  return read(LEGACY_GUEST_TOKEN_KEY);
}

export function setLegacyGuestToken(token) {
  write(LEGACY_GUEST_TOKEN_KEY, token);
}

export function clearLegacyGuestToken() {
  remove(LEGACY_GUEST_TOKEN_KEY);
}

export default {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  LEGACY_GUEST_TOKEN_KEY,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
  storeSession,
  clearSession,
  getLegacyGuestToken,
  setLegacyGuestToken,
  clearLegacyGuestToken
};
