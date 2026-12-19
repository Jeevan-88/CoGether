/**
 * Sprint 4 auth regression: OTP signup + password/OTP-challenge sign-in in
 * dev simulated store, CORS CSRF header, and auth UI wiring (OTP button,
 * honest Google, guest contrast, Sign Up CTA, local guest preview).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { userService } = require('../services/identity/userService');
const { emailService } = require('../services/identity/emailService');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  PASS ${name}`); passed++; }
  catch (e) { console.error(`  FAIL ${name}: ${e.message}`); failed++; }
}

(async () => {
  const email = `sprint4_${Date.now()}@example.com`;

  await check('request signup OTP succeeds (simulated store)', async () => {
    const r = await userService.requestEmailOtp(email, 'signup');
    assert.strictEqual(r.success, true, JSON.stringify(r));
  });

  await check('verify signup OTP creates user with password', async () => {
    const otp = emailService.getLastSentOtpForTest(email)?.otp;
    assert.ok(otp, 'dev OTP captured');
    const r = await userService.verifyEmailOtp(email, otp, { purpose: 'signup', password: 'TestPass123' }, {});
    assert.strictEqual(r.success, true, JSON.stringify(r));
    assert.ok(r.accessToken && r.refreshToken);
    assert.strictEqual(r.hasPassword, true);
  });

  await check('password + OTP challenge sign-in verifies', async () => {
    const login = await userService.authenticateWithPassword({
      email, password: 'TestPass123', requireOtp: true, metadata: {}
    });
    assert.strictEqual(login.success, true, JSON.stringify(login));
    assert.strictEqual(login.otpRequired, true);
    assert.ok(login.loginChallenge);
    const otp = emailService.getLastSentOtpForTest(email)?.otp;
    const r = await userService.verifyEmailOtp(email, otp, { purpose: 'login', loginChallenge: login.loginChallenge }, {});
    assert.strictEqual(r.success, true, JSON.stringify(r));
    assert.ok(r.accessToken);
  });

  await check('wrong password rejected, no challenge issued', async () => {
    const r = await userService.authenticateWithPassword({
      email, password: 'WrongPass123', requireOtp: true, metadata: {}
    });
    assert.strictEqual(r.success, false);
    assert.ok(!r.loginChallenge);
  });

  await check('CORS allows x-cogether-client (refresh/logout CSRF header)', () => {
    assert.ok(read('server/server.js').includes("'x-cogether-client'"));
  });

  await check('AuthModal: OTP sign-in + always-visible honest Google + guest contrast', () => {
    const src = read('client/src/modules/auth/AuthModal.jsx');
    assert.ok(src.includes('data-testid="signin-otp-btn"'));
    assert.ok(src.includes('data-testid="google-signin-btn"'));
    assert.ok(src.includes('google-unavailable-reason'));
    assert.ok(src.includes("color: '#1e1b18'"), 'guest button dark-on-cream');
    assert.ok(!src.includes("color: '#e2e8f0'"), 'old white-on-cream guest text gone');
  });

  await check('AuthContext: local guest preview fallback, no fake token', () => {
    const src = read('client/src/core/AuthContext.jsx');
    assert.ok(src.includes('startLocalGuestPreview'));
    assert.ok(src.includes('Guest (offline preview)'));
    assert.ok(src.includes('localPreview: true'));
    assert.ok(!src.includes('await res.json()'), 'all auth responses parsed safely');
  });

  await check('Navbar + hero expose Sign Up CTA', () => {
    assert.ok(read('client/src/components/common/Navbar.jsx').includes('nav-signup-btn'));
    assert.ok(read('client/src/modules/landing/LandingPage.jsx').includes('hero-signup-btn'));
  });

  console.log(`\nResults: ${passed} PASSED, ${failed} FAILED`);
  process.exit(failed ? 1 : 0);
})();
