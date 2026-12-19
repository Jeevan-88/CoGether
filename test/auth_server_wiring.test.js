/**
 * Sprint 4 server.js auth-gate wiring (audit §5/§7/§9/§12):
 * exact-origin credentialed CORS, requireMember on member routes,
 * Google OAuth nonce cookie store/verify/clear, fail-closed callback.
 * Spawns the real server on a scratch port (simulated DB/Redis).
 * Run: node test/auth_server_wiring.test.js
 */
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'test-google-client-id';
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3198;
const BASE = `http://127.0.0.1:${PORT}`;
let passed = 0;
function check(name) { passed += 1; console.log(`  PASS ${name}`); }

async function preflight(origin) {
  const res = await fetch(`${BASE}/api/v1/me`, {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' }
  });
  return res.headers.get('access-control-allow-origin');
}

(async () => {
  // ── Nonce mismatch rejected (mocked Google tokeninfo, real verify path) ──
  const { verifyGoogleIdToken } = require('../packages/auth/googleOAuth');
  const realFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      aud: process.env.GOOGLE_CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: String(Math.floor(Date.now() / 1000) + 3600),
      sub: 'google-sub-1', email: 'nonce@example.com', email_verified: 'true',
      nonce: 'the-real-nonce', name: 'Nonce User'
    })
  });
  try {
    const bad = await verifyGoogleIdToken('mock.id.token', 'attacker-nonce');
    assert.strictEqual(bad.valid, false);
    assert.strictEqual(bad.error, 'TOKEN_NONCE_MISMATCH');
    const good = await verifyGoogleIdToken('mock.id.token', 'the-real-nonce');
    assert.strictEqual(good.valid, true);
    check('ID-token nonce mismatch rejected, match accepted (mock tokeninfo)');
  } finally {
    global.fetch = realFetch;
  }

  const server = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      AUTO_MIGRATE: 'false',
      NODE_ENV: 'development',
      GOOGLE_CLIENT_ID: 'test-google-client-id',
      // No GOOGLE_CLIENT_SECRET: callback exchange must fail closed after
      // the state/nonce gate, without any network call.
      GOOGLE_CLIENT_SECRET: '',
      CLIENT_URL: 'https://client.example.com/',
      ALLOWED_ORIGINS: 'https://staging.example.com, *',
      CORS_ORIGIN: 'https://preview.example.com'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });

  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i += 1) {
      try { up = (await fetch(`${BASE}/metrics`)).ok; }
      catch { await new Promise((r) => setTimeout(r, 500)); }
    }
    assert.ok(up, `server came up\n${serverLog.slice(-2000)}`);

    // ── CORS: exact origins only ──
    assert.strictEqual(await preflight('https://www.cogether.tech'), 'https://www.cogether.tech');
    assert.strictEqual(await preflight('https://cogether.tech'), 'https://cogether.tech');
    check('CORS www + apex allowed');
    assert.strictEqual(await preflight('https://evil.cogether.tech'), null);
    assert.strictEqual(await preflight('https://api.cogether.tech'), null);
    assert.strictEqual(await preflight('https://anything.vercel.app'), null);
    check('CORS evil/api subdomain + vercel wildcard rejected');
    assert.strictEqual(await preflight('https://staging.example.com'), 'https://staging.example.com');
    assert.strictEqual(await preflight('https://client.example.com'), 'https://client.example.com');
    assert.strictEqual(await preflight('https://preview.example.com'), 'https://preview.example.com');
    assert.strictEqual(await preflight('https://random.example.com'), null, "'*' in ALLOWED_ORIGINS must not wildcard");
    check('CORS env exact origins (CLIENT_URL/ALLOWED_ORIGINS/CORS_ORIGIN) allowed, * ignored');
    assert.strictEqual(await preflight('http://localhost:5173'), 'http://localhost:5173');
    check('CORS localhost allowed in non-production');

    // ── Guest rejected from member routes, guest-allowed unchanged ──
    const guestRes = await fetch(`${BASE}/api/v1/auth/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'GateGuest' })
    });
    assert.strictEqual(guestRes.status, 201, 'guest mint');
    const { token } = await guestRes.json();
    assert.ok(token);
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const me = await fetch(`${BASE}/api/v1/me`, { headers: auth });
    assert.strictEqual(me.status, 200, 'guest GET /me still allowed');
    assert.strictEqual((await me.json()).isGuest, true);
    check('guest-allowed GET /me unchanged');

    const memberRoutes = [
      ['PATCH', '/api/v1/me/profile', { displayName: 'X' }],
      ['POST', '/api/v1/me/avatar', {}],
      ['PATCH', '/api/v1/me/preferences', {}],
      ['POST', '/api/v1/invites', {}],
      ['POST', '/api/v1/invites/sometoken/redeem', {}],
      ['GET', '/api/v1/social/friends', null],
      ['POST', '/api/v1/social/friends/request', {}],
      ['POST', '/api/v1/social/keys', {}],
      ['GET', '/api/v1/social/keys/someone', null],
      ['POST', '/api/v1/social/messages', {}],
      ['GET', '/api/v1/social/messages/someone', null],
      ['POST', '/api/v1/auth/password/set', { newPassword: 'x' }],
      ['GET', '/api/v1/auth/mfa/status', null]
    ];
    for (const [method, route, body] of memberRoutes) {
      const res = await fetch(`${BASE}${route}`, {
        method, headers: auth, body: body ? JSON.stringify(body) : undefined
      });
      assert.strictEqual(res.status, 401, `guest ${method} ${route} -> 401, got ${res.status}`);
      const data = await res.json();
      assert.strictEqual(data.error?.code, 'AUTHENTICATION_REQUIRED', `guest ${route} code`);
    }
    check(`guest rejected (401) on ${memberRoutes.length} member routes`);

    // ── Google initiation stores nonce cookie matching the auth URL ──
    const init = await fetch(`${BASE}/api/v1/auth/google`, { redirect: 'manual' });
    assert.strictEqual(init.status, 302);
    const location = new URL(init.headers.get('location'));
    const setCookies = init.headers.getSetCookie();
    const nonceCookie = setCookies.find((c) => c.startsWith('cogether_oauth_nonce='));
    assert.ok(nonceCookie, 'nonce cookie set');
    assert.ok(/httponly/i.test(nonceCookie), 'nonce cookie HttpOnly');
    const cookieNonce = decodeURIComponent(nonceCookie.split(';')[0].split('=')[1]);
    assert.strictEqual(location.searchParams.get('nonce'), cookieNonce, 'URL nonce == cookie nonce');
    const stateCookie = setCookies.find((c) => c.startsWith('cogether_oauth_state='));
    const verifierCookie = setCookies.find((c) => c.startsWith('cogether_oauth_verifier='));
    assert.ok(stateCookie && verifierCookie, 'state+verifier cookies set');
    check('Google initiation: nonce in URL + HttpOnly cookie, identical');

    const state = location.searchParams.get('state');
    const cookieHeader = (list) => list.map((c) => c.split(';')[0]).join('; ');

    // Missing nonce cookie -> fail closed even with valid state/verifier.
    const noNonce = await fetch(
      `${BASE}/api/v1/auth/google/callback?code=fakecode&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader([stateCookie, verifierCookie]) } }
    );
    assert.strictEqual(noNonce.status, 400);
    assert.strictEqual((await noNonce.json()).error, 'OAUTH_STATE_MISMATCH');
    check('callback without nonce cookie rejected (fail closed)');

    // All three cookies present -> passes state/nonce gate, then exchange
    // fails closed (no client secret configured); cookies cleared.
    const withNonce = await fetch(
      `${BASE}/api/v1/auth/google/callback?code=fakecode&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader([stateCookie, verifierCookie, nonceCookie]) } }
    );
    assert.strictEqual(withNonce.status, 400);
    assert.strictEqual((await withNonce.json()).error, 'TOKEN_EXCHANGE_FAILED');
    const cleared = withNonce.headers.getSetCookie().join('\n');
    for (const name of ['cogether_oauth_state', 'cogether_oauth_verifier', 'cogether_oauth_nonce']) {
      assert.ok(new RegExp(`${name}=;`).test(cleared), `${name} cleared after callback`);
    }
    check('callback with nonce passes gate to exchange; all OAuth cookies cleared');

    console.log(`\nauth_server_wiring: ${passed}/${passed} PASS`);
  } finally {
    server.kill('SIGTERM');
  }
})().catch((err) => { console.error(err); process.exit(1); });
