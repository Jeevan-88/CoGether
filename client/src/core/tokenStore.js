/**
 * tokenStore — the single place client code reads/writes auth tokens.
 *
 * Default mode (flag OFF, current production behaviour, unchanged):
 * tokens live in localStorage under the historical keys below, so
 * existing sessions keep working.
 *
 * Cookie-only mode (Sprint 3, staging flag): build the client with
 *   VITE_AUTH_COOKIE_ONLY=true
 * and member tokens are NEVER persisted to web storage:
 * - the short-lived access token lives only in module memory (lost on
 *   reload, restored via the HttpOnly cookie — see below),
 * - the refresh token is never read from or written to storage; the
 *   server-set HttpOnly `cogether_refresh` cookie is the only copy,
 * - any legacy localStorage token keys from before the flag was turned
 *   on are purged on first use, so flipping the flag migrates a device.
 * The server already sets HttpOnly `cogether_access` /
 * `cogether_refresh` cookies on login/signup/refresh and
 * `POST /api/v1/auth/refresh` accepts the refresh cookie with no body
 * token, which is what AuthContext.restoreSession uses on reload.
 * CSRF: cookie-sourced refresh/logout are origin-checked server-side
 * (server/routes/auth.js) and the client sends an `x-cogether-client`
 * header, which a cross-site simple request cannot set.
 *
 * Known exception: the legacy guest socket token (`cogether_jwt`,
 * 5-minute guest session, no server cookie is issued for it) is still
 * persisted in both modes so the guest flow survives reloads. It is
 * low-value/short-lived; issuing a guest cookie is a server change
 * outside this flag.
 *
 * All storage access is guarded: storage can throw (private mode,
 * quota, disabled storage) and must never break an auth flow.
 */

export const ACCESS_TOKEN_KEY = 'cogether_access_token';
export const REFRESH_TOKEN_KEY = 'cogether_refresh_token';
// Legacy guest/socket token key used by useWebRTC. Kept distinct from the
// member access token so a guest socket session never clobbers it.
export const LEGACY_GUEST_TOKEN_KEY = 'cogether_jwt';

// Test-only override (null = use the build-time flag). Production code
// must not call this; the flag is fixed at build time by Vite.
let cookieOnlyOverride = null;

export function isCookieOnlyAuth() {
  if (cookieOnlyOverride !== null) return cookieOnlyOverride;
  try {
    return import.meta.env?.VITE_AUTH_COOKIE_ONLY === 'true';
  } catch (_e) {
    return false;
  }
}

export function __setCookieOnlyForTests(value) {
  cookieOnlyOverride = value === null || value === undefined ? null : Boolean(value);
  if (isCookieOnlyAuth()) purgePersistedMemberTokens();
}

// In-memory access token: the ONLY home for it in cookie-only mode.
let memoryAccessToken = null;
let legacyPurged = false;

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

/** Remove member tokens persisted by the pre-flag (localStorage) mode. */
function purgePersistedMemberTokens() {
  remove(ACCESS_TOKEN_KEY);
  remove(REFRESH_TOKEN_KEY);
  legacyPurged = true;
}

function ensureMigrated() {
  if (isCookieOnlyAuth() && !legacyPurged) purgePersistedMemberTokens();
}

export function getAccessToken() {
  ensureMigrated();
  if (isCookieOnlyAuth()) return memoryAccessToken;
  return read(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  ensureMigrated();
  // Cookie-only: the refresh token exists solely in the HttpOnly
  // cookie; JS must never see or send it in a request body.
  if (isCookieOnlyAuth()) return null;
  return read(REFRESH_TOKEN_KEY);
}

export function setAccessToken(token) {
  ensureMigrated();
  if (isCookieOnlyAuth()) {
    memoryAccessToken = token || null;
    purgePersistedMemberTokens();
    return;
  }
  write(ACCESS_TOKEN_KEY, token);
}

export function setRefreshToken(token) {
  ensureMigrated();
  if (isCookieOnlyAuth()) {
    purgePersistedMemberTokens();
    return;
  }
  write(REFRESH_TOKEN_KEY, token);
}

/**
 * Persist a session returned by login/signup/refresh/MFA/Google/guest.
 * Default mode: only fields present in the payload are written,
 * matching the previous per-call-site behaviour exactly:
 * - guest sessions pass { accessToken, clearRefreshToken: true }
 * - flows that may omit refreshToken leave the stored one untouched.
 * Cookie-only mode: access token goes to memory, refresh token in the
 * payload is ignored (the HttpOnly cookie already holds it), and any
 * legacy persisted member tokens are purged.
 */
export function storeSession({ accessToken, refreshToken, clearRefreshToken = false } = {}) {
  ensureMigrated();
  if (isCookieOnlyAuth()) {
    if (accessToken) memoryAccessToken = accessToken;
    purgePersistedMemberTokens();
    return;
  }
  if (accessToken) write(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) write(REFRESH_TOKEN_KEY, refreshToken);
  else if (clearRefreshToken) remove(REFRESH_TOKEN_KEY);
}

export function clearSession() {
  memoryAccessToken = null;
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
  isCookieOnlyAuth,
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
