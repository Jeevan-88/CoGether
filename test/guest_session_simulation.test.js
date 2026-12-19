/**
 * Guest session lifecycle in simulation mode (no PostgreSQL available).
 * Regression: simulation minted guest tokens that validateGuestSession
 * could never find (guest_sessions had no simulated handler), so every
 * authenticated guest request failed 401 in local dev.
 * Simulation is fatal in staging/production, so this cannot weaken prod.
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
delete process.env.DATABASE_URL;

const assert = require('assert');
const { createGuestSession, validateGuestSession } = require('../packages/auth/guest');
const { verifyToken } = require('../packages/auth/jwt');
const { db } = require('../packages/database');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

(async () => {
  console.log('Guest session simulation suite');
  let session;
  await check('minted guest session validates as active', async () => {
    session = createGuestSession({ displayName: 'SimGuest' });
    await session.dbPromise;
    const v = await validateGuestSession(session.user.id);
    assert.strictEqual(v.valid, true);
    assert.strictEqual(v.displayName, 'SimGuest');
    assert.ok(v.remainingSeconds > 0 && v.remainingSeconds <= 300);
    // No real PostgreSQL here: first query flips the client to simulation.
    assert.strictEqual(db.isSimulated, true);
  });

  await check('guest token verifies as type=guest (not access)', () => {
    const r = verifyToken(session.token);
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.claims.type, 'guest');
    assert.strictEqual(verifyToken(session.token, { expectedType: 'access' }).valid, false);
  });

  await check('unknown guest id is rejected', async () => {
    const v = await validateGuestSession('gst_doesnotexist');
    assert.strictEqual(v.valid, false);
  });

  await check('expired guest session is rejected', async () => {
    await db.query(
      `INSERT INTO identity.guest_sessions (id, guest_id, display_name, expires_at, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, NOW())`,
      ['gst_expiredtest', 'Old', new Date(Date.now() - 1000).toISOString()]
    );
    const v = await validateGuestSession('gst_expiredtest');
    assert.strictEqual(v.valid, false);
    assert.strictEqual(v.error, 'GUEST_SESSION_EXPIRED');
  });

  // HTTP regression: GET /api/v1/auth/guest/session used to crash the whole
  // process (validation.session.* on a flat result) for any valid guest.
  await check('HTTP guest mint + guest/session returns 200, server stays up', async () => {
    const { spawn } = require('child_process');
    const path = require('path');
    const port = 3199;
    const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {
      env: { ...process.env, NODE_ENV: 'development', PORT: String(port), EMAIL_PROVIDER: 'console_test', REDIS_ENABLED: 'false' },
      stdio: 'ignore',
    });
    try {
      let up = false;
      for (let i = 0; i < 40 && !up; i++) {
        try { up = (await fetch(`http://localhost:${port}/health/live`)).ok; } catch (_e) { /* retry */ }
        if (!up) await new Promise((r) => setTimeout(r, 500));
      }
      assert.ok(up, 'server did not start');
      const mint = await fetch(`http://localhost:${port}/api/v1/auth/guest`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'HttpGuest' }),
      });
      assert.strictEqual(mint.status, 201);
      const { token } = await mint.json();
      const sess = await fetch(`http://localhost:${port}/api/v1/auth/guest/session`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(sess.status, 200);
      const body = await sess.json();
      assert.strictEqual(body.valid, true);
      assert.strictEqual(body.displayName, 'HttpGuest');
      assert.ok(body.remainingSeconds > 0 && body.remainingSeconds <= 300);
      const alive = await fetch(`http://localhost:${port}/health/live`);
      assert.strictEqual(alive.status, 200);
    } finally {
      srv.kill();
    }
  });

  console.log(`Results: ${passed} PASSED, ${failed} FAILED`);
  process.exit(failed ? 1 : 0);
})();
