/**
 * csrfGuard — CSRF check for cookie-sourced session mutations
 * (refresh rotation, logout). Pure, no I/O: unit-testable in Node.
 *
 * Auth cookies are SameSite=None in prod-like envs (cross-subdomain
 * www <-> api), so the cookie alone must not be enough for a
 * cross-site POST to rotate/revoke a session. A request passes when:
 * - it carries the client's custom `x-cogether-client` header (a
 *   cross-site simple request cannot set custom headers, and CORS
 *   preflight blocks the rest), OR
 * - its Origin is a known CoGether/dev origin, OR
 * - it has no Origin at all (non-browser client; browsers always send
 *   Origin on cross-site POSTs, so absence is not a CSRF shape).
 * Body-token requests don't need this: the token is the proof.
 */

const ALLOWED_ORIGINS = new Set([
  'https://www.cogether.tech',
  'https://cogether.tech',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173'
]);

function isCookieCsrfSafe(req, extraAllowedOrigins = []) {
  const headers = req?.headers || {};
  if (headers['x-cogether-client']) return true;
  const origin = headers.origin;
  if (!origin) return true;
  const normalized = String(origin).replace(/\/+$/, '');
  if (ALLOWED_ORIGINS.has(normalized)) return true;
  return extraAllowedOrigins.some(
    (o) => o && String(o).replace(/\/+$/, '') === normalized
  );
}

module.exports = { isCookieCsrfSafe, ALLOWED_ORIGINS };
