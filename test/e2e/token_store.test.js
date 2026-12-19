/**
 * Regression test for client/src/core/tokenStore.js — the single module
 * allowed to touch auth-token storage keys. Plain Node, no browser:
 *   node test/e2e/token_store.test.js
 */
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name} — ${err.message}`);
    failed++;
  }
}

async function main() {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };

  const ts = await import(
    pathToFileURL(path.join(__dirname, '../../client/src/core/tokenStore.js')).href
  );

  check('historical storage keys are unchanged (existing sessions survive)', () => {
    assert.strictEqual(ts.ACCESS_TOKEN_KEY, 'cogether_access_token');
    assert.strictEqual(ts.REFRESH_TOKEN_KEY, 'cogether_refresh_token');
    assert.strictEqual(ts.LEGACY_GUEST_TOKEN_KEY, 'cogether_jwt');
  });

  check('empty storage reads as null', () => {
    assert.strictEqual(ts.getAccessToken(), null);
    assert.strictEqual(ts.getRefreshToken(), null);
  });

  check('storeSession writes both tokens', () => {
    ts.storeSession({ accessToken: 'a1', refreshToken: 'r1' });
    assert.strictEqual(ts.getAccessToken(), 'a1');
    assert.strictEqual(ts.getRefreshToken(), 'r1');
  });

  check('storeSession without refreshToken leaves stored refresh untouched', () => {
    ts.storeSession({ accessToken: 'a2' });
    assert.strictEqual(ts.getAccessToken(), 'a2');
    assert.strictEqual(ts.getRefreshToken(), 'r1');
  });

  check('guest storeSession clears refresh token', () => {
    ts.storeSession({ accessToken: 'guest1', clearRefreshToken: true });
    assert.strictEqual(ts.getAccessToken(), 'guest1');
    assert.strictEqual(ts.getRefreshToken(), null);
  });

  check('legacy guest token is independent of member tokens', () => {
    ts.setLegacyGuestToken('jwt1');
    assert.strictEqual(ts.getLegacyGuestToken(), 'jwt1');
    assert.strictEqual(ts.getAccessToken(), 'guest1');
    ts.clearLegacyGuestToken();
    assert.strictEqual(ts.getLegacyGuestToken(), null);
  });

  check('clearSession removes access + refresh', () => {
    ts.storeSession({ accessToken: 'a3', refreshToken: 'r3' });
    ts.clearSession();
    assert.strictEqual(ts.getAccessToken(), null);
    assert.strictEqual(ts.getRefreshToken(), null);
  });

  // ── Cookie-only mode (VITE_AUTH_COOKIE_ONLY=true) ──────────────────
  // Restore a working storage with legacy persisted member tokens.
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  store.set(ts.ACCESS_TOKEN_KEY, 'legacy-access');
  store.set(ts.REFRESH_TOKEN_KEY, 'legacy-refresh');

  check('cookie-only flag defaults OFF (current behaviour unchanged)', () => {
    assert.strictEqual(ts.isCookieOnlyAuth(), false);
    assert.strictEqual(ts.getAccessToken(), 'legacy-access');
  });

  check('enabling cookie-only purges legacy persisted member tokens', () => {
    ts.__setCookieOnlyForTests(true);
    assert.strictEqual(ts.isCookieOnlyAuth(), true);
    assert.strictEqual(store.has(ts.ACCESS_TOKEN_KEY), false);
    assert.strictEqual(store.has(ts.REFRESH_TOKEN_KEY), false);
    assert.strictEqual(ts.getAccessToken(), null);
    assert.strictEqual(ts.getRefreshToken(), null);
  });

  check('cookie-only storeSession keeps access in memory, never persists', () => {
    ts.storeSession({ accessToken: 'mem-access', refreshToken: 'must-not-persist' });
    assert.strictEqual(ts.getAccessToken(), 'mem-access');
    assert.strictEqual(ts.getRefreshToken(), null);
    assert.strictEqual(store.has(ts.ACCESS_TOKEN_KEY), false);
    assert.strictEqual(store.has(ts.REFRESH_TOKEN_KEY), false);
  });

  check('cookie-only setAccessToken/setRefreshToken never persist', () => {
    ts.setAccessToken('mem-2');
    ts.setRefreshToken('must-not-persist-2');
    assert.strictEqual(ts.getAccessToken(), 'mem-2');
    assert.strictEqual(store.size, 0);
  });

  check('cookie-only guest session works in memory; legacy guest key intact', () => {
    ts.storeSession({ accessToken: 'guest-mem', clearRefreshToken: true });
    assert.strictEqual(ts.getAccessToken(), 'guest-mem');
    ts.setLegacyGuestToken('jwt-guest');
    assert.strictEqual(ts.getLegacyGuestToken(), 'jwt-guest');
    ts.clearLegacyGuestToken();
  });

  check('cookie-only clearSession drops the in-memory token', () => {
    ts.clearSession();
    assert.strictEqual(ts.getAccessToken(), null);
  });

  check('turning flag back OFF restores localStorage behaviour', () => {
    ts.__setCookieOnlyForTests(null);
    assert.strictEqual(ts.isCookieOnlyAuth(), false);
    ts.storeSession({ accessToken: 'a9', refreshToken: 'r9' });
    assert.strictEqual(ts.getAccessToken(), 'a9');
    assert.strictEqual(ts.getRefreshToken(), 'r9');
    ts.clearSession();
  });

  check('CSRF guard: cross-site origin without client header rejected', () => {
    const { isCookieCsrfSafe } = require('../../server/routes/csrfGuard.js');
    assert.strictEqual(isCookieCsrfSafe({ headers: { origin: 'https://evil.example' } }), false);
    assert.strictEqual(isCookieCsrfSafe({ headers: { origin: 'https://www.cogether.tech' } }), true);
    assert.strictEqual(
      isCookieCsrfSafe({ headers: { origin: 'https://evil.example', 'x-cogether-client': 'web' } }),
      true
    );
    assert.strictEqual(isCookieCsrfSafe({ headers: {} }), true);
    assert.strictEqual(
      isCookieCsrfSafe({ headers: { origin: 'https://staging.example' } }, ['https://staging.example/']),
      true
    );
  });

  check('throwing storage never breaks auth flows', () => {
    global.localStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); }
    };
    assert.strictEqual(ts.getAccessToken(), null);
    ts.storeSession({ accessToken: 'x', refreshToken: 'y' });
    ts.clearSession();
  });

  console.log(`\nTests: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main();
