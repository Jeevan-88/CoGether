/**
 * Frontend Centralized API Configuration & Safe Response Helpers
 * Supports local development (default: http://localhost:3001)
 * as well as staging and production (e.g. VITE_API_URL=https://api.cogether.tech).
 */

const isBrowser = typeof window !== 'undefined';
const hostname = isBrowser ? (window.location.hostname || '') : '';
const isLocalHostname =
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '[::1]';

const isProdHost = isBrowser && (
  hostname === 'cogether.tech' ||
  hostname.endsWith('.cogether.tech') ||
  hostname.endsWith('.vercel.app')
);

const rawApiUrl =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE ||
  (isProdHost || (!isLocalHostname && isBrowser && window.location.protocol === 'https:')
    ? 'https://api.cogether.tech'
    : 'http://localhost:3001');

export const API_URL = rawApiUrl.replace(/\/+$/, '');

/**
 * API-down maintenance fallback (centralised here so every screen that uses
 * parseApiResponse/formatNetworkError gets it without per-page changes).
 * When the API is unreachable (network error, timeout, or 5xx), users see a
 * clear upgrade message + Retry instead of a confusing network error, and
 * the parts that work without the API (games preview) keep working.
 */
export const API_MAINTENANCE_MESSAGE =
  'CoGether servers are being upgraded — sign-in and chat are temporarily unavailable. Games preview still works; please retry in a few minutes.';

export function isApiUnavailableError(err) {
  if (!err) return false;
  if (err.maintenance === true || err.error === 'API_UNAVAILABLE') return true;
  const msg = String(err.message || err);
  return (
    err.name === 'AbortError' ||
    err.name === 'TimeoutError' ||
    (err.name === 'TypeError' &&
      (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed')))
  );
}

let maintenanceBanner = null;

/** Show (once) a dismissible maintenance banner with a Retry button. */
export function showApiMaintenanceNotice() {
  if (!isBrowser || maintenanceBanner || !document.body) return;
  const banner = document.createElement('div');
  banner.setAttribute('role', 'alert');
  banner.setAttribute('aria-live', 'polite');
  banner.style.cssText = [
    'position:fixed', 'left:50%', 'bottom:20px', 'transform:translateX(-50%)',
    'z-index:2147483000', 'max-width:min(92vw,560px)', 'display:flex', 'gap:12px',
    'align-items:center', 'padding:14px 16px', 'border-radius:16px',
    'background:rgba(16,18,32,0.94)', 'color:#f4f6ff',
    'border:1px solid rgba(255,255,255,0.16)',
    'box-shadow:0 18px 50px rgba(0,0,0,0.45)',
    'font:500 14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    'backdrop-filter:blur(10px)',
  ].join(';');

  const text = document.createElement('span');
  text.textContent = API_MAINTENANCE_MESSAGE;

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry';
  retry.style.cssText = [
    'flex:0 0 auto', 'padding:8px 16px', 'border-radius:999px', 'border:0',
    'cursor:pointer', 'font:inherit', 'font-weight:700',
    'background:#6c5cff', 'color:#fff',
  ].join(';');
  retry.addEventListener('click', async () => {
    retry.disabled = true;
    retry.textContent = 'Checking…';
    const health = await checkApiHealth();
    if (health.available) {
      hideApiMaintenanceNotice();
      window.location.reload(); // restore sign-in/chat with a fresh session check
    } else {
      retry.disabled = false;
      retry.textContent = 'Retry';
      text.textContent = `${API_MAINTENANCE_MESSAGE} (Still unreachable just now.)`;
    }
  });

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = '✕';
  dismiss.setAttribute('aria-label', 'Dismiss');
  dismiss.style.cssText = [
    'flex:0 0 auto', 'padding:4px 8px', 'border:0', 'cursor:pointer',
    'background:transparent', 'color:inherit', 'font:inherit', 'opacity:0.75',
  ].join(';');
  dismiss.addEventListener('click', hideApiMaintenanceNotice);

  banner.append(text, retry, dismiss);
  document.body.appendChild(banner);
  maintenanceBanner = banner;
}

export function hideApiMaintenanceNotice() {
  if (maintenanceBanner) {
    maintenanceBanner.remove();
    maintenanceBanner = null;
  }
}

/**
 * Probe GET /health/ready with a timeout. Returns
 * { available, maintenance, message } and shows the banner when down
 * (pass { notify: false } for a silent probe).
 */
export async function checkApiHealth({ timeoutMs = 6000, notify = true } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${API_URL}/health/ready`, {
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.ok) {
      hideApiMaintenanceNotice();
      return { available: true, maintenance: false, message: '' };
    }
    if (res.status >= 500) {
      if (notify) showApiMaintenanceNotice();
      return { available: false, maintenance: true, message: API_MAINTENANCE_MESSAGE };
    }
    // 4xx from health means something answered; don't cry maintenance.
    return { available: false, maintenance: false, message: `Health check returned HTTP ${res.status}.` };
  } catch (err) {
    if (notify && isApiUnavailableError(err)) showApiMaintenanceNotice();
    return { available: false, maintenance: true, message: API_MAINTENANCE_MESSAGE };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** fetch() with a timeout that surfaces the maintenance fallback on failure. */
export async function apiFetch(path, options = {}) {
  const { timeoutMs = 15000, ...init } = options;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const url = /^https?:\/\//.test(path) ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
    return await fetch(url, { ...init, ...(controller ? { signal: controller.signal } : {}) });
  } catch (err) {
    if (isApiUnavailableError(err)) showApiMaintenanceNotice();
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// One silent-then-notify health probe on production hosts so a dead API
// (e.g. DNS pointing at a deleted load balancer) shows the maintenance
// banner immediately, even on screens that never call the auth API.
// Local development is exempt so a stopped backend doesn't nag.
if (isBrowser && isProdHost) {
  const probe = () => { checkApiHealth().catch(() => {}); };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', probe, { once: true });
  } else {
    probe();
  }
}

/**
 * Safely parses a Fetch API Response without crashing on HTML 404/502 error pages.
 * Converts unexpected non-JSON responses into structured error objects so
 * auth & data screens never misreport HTTP errors as a "Network Error".
 */
export async function parseApiResponse(res) {
  // 5xx (incl. dead-ALB 502/503 HTML) = API unavailable: one clear
  // maintenance message everywhere instead of raw server/HTML errors.
  if (res.status >= 500) {
    showApiMaintenanceNotice();
    try { await res.text(); } catch { /* body unreadable; status is enough */ }
    return {
      success: false,
      status: res.status,
      error: 'API_UNAVAILABLE',
      maintenance: true,
      message: API_MAINTENANCE_MESSAGE,
    };
  }
  const rawText = await res.text();
  if (!rawText) {
    return {
      success: res.ok,
      status: res.status,
      ...(res.ok ? {} : { error: `HTTP_${res.status}`, message: `Server returned an empty response (HTTP ${res.status}).` })
    };
  }

  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
    return { success: res.ok, data: parsed };
  } catch {
    const looksLikeHtml = /^\s*</.test(rawText) || rawText.includes('<!DOCTYPE');
    const cannotMatch = rawText.match(/Cannot\s+(GET|POST|PUT|PATCH|DELETE)\s+([^\s<]+)/i);
    const detail = cannotMatch
      ? `API endpoint ${cannotMatch[1]} ${cannotMatch[2]} returned 404 HTML (backend deploy update required).`
      : looksLikeHtml
        ? `Server returned an unexpected HTML page instead of JSON (HTTP ${res.status}).`
        : rawText.slice(0, 200);

    return {
      success: false,
      status: res.status,
      error: res.status === 404 ? 'BACKEND_ROUTE_UNAVAILABLE' : 'INVALID_SERVER_RESPONSE',
      message: detail
    };
  }
}

export function formatNetworkError(err, fallback = 'Unable to reach the CoGether server. Please check your connection and try again.') {
  if (!err) return fallback;
  if (isApiUnavailableError(err)) {
    showApiMaintenanceNotice();
    return API_MAINTENANCE_MESSAGE;
  }
  const msg = String(err.message || err);
  return msg || fallback;
}

export default API_URL;
