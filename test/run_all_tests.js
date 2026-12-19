/**
 * CoGether Comprehensive Test Suite Runner
 * Runs all unit, integration, security, and architecture test suites sequentially.
 */

const { spawn, spawnSync } = require('child_process');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

const SUITES = [
  'test/platform_foundation.test.js',
  'test/security_auth_hardening.test.js',
  'test/coplay_friends_e2ee.test.js',
  'test/phase2a_coplay_twodevice.test.js',
  'test/phase2b_webrtc_security.test.js',
  'test/phase2c_identity_foundation.test.js',
  'test/phase2c3_coplay_hardening.test.js',
  'test/phase3_cowatch_architecture.test.js',
  'test/phase4_costudy_architecture.test.js',
  'test/phase5_production_auth_database.test.js',
  'test/authentication_strict_ui_flows.test.js',
  'test/production_multiaccount_e2e.test.js',
  'test/webrtc_turn_management.test.js',
  'test/crypto_double_ratchet.test.js',
  'test/avatar_studio_multiaccount_persistence.test.js',
  'test/auth_end_to_end.test.js',
  'test/auth_production_audit.test.js',
  'test/frontend_api_configuration.test.js',
  'test/coshop_admin.test.js',
  'test/production_hardening_verification.test.js',
  'test/avatar_assets_integration.test.js',
  'test/backend_revocation_roomfull.test.js'
];

console.log('═══════════════════════════════════════════════════════════');
console.log('🚀 Running CoGether Comprehensive Test Suites');
console.log(`📁 Test Directory: ${path.join(ROOT_DIR, 'test')}`);
console.log(`🧪 Total Suites to Run: ${SUITES.length}`);
console.log('═══════════════════════════════════════════════════════════\n');

let failedSuites = [];

// Several suites exercise live HTTP/Socket.IO endpoints on localhost:3001.
// Previously the runner never started a server, so those suites failed with
// "fetch failed" even when the code was fine. Start a local simulation-mode
// server (no production DB/Redis/AWS) unless one is already listening.
async function ensureLocalServer() {
  try {
    const res = await fetch('http://localhost:3001/health/live');
    if (res.ok) {
      console.log('ℹ️  Using already-running server on http://localhost:3001\n');
      return null;
    }
  } catch (_e) { /* not running; start one below */ }

  console.log('▶ Starting local CoGether server (simulation mode) on :3001 for live suites...');
  const server = spawn(process.execPath, [path.join(ROOT_DIR, 'server', 'server.js')], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
    env: {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'development',
      PORT: '3001',
      EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || 'console_test',
      REDIS_ENABLED: process.env.REDIS_ENABLED || 'false'
    }
  });

  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const res = await fetch('http://localhost:3001/health/live');
      if (res.ok) {
        console.log('✅ Local server is up\n');
        return server;
      }
    } catch (_e) { /* retry */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  console.error('⚠️  Local server did not become healthy; live suites will fail.\n');
  return server;
}

async function main() {
  const server = await ensureLocalServer();
  try {
    for (const suite of SUITES) {
      console.log(`\n▶ [RUNNING]: ${suite}`);
      const startTime = Date.now();
      const result = spawnSync(process.execPath, [path.join(ROOT_DIR, suite)], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        env: process.env,
        timeout: 120000
      });
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

      if (result.error && result.error.code === 'ETIMEDOUT') {
        console.error(`\n❌ [TIMEOUT]: ${suite} exceeded 120s and was killed`);
        failedSuites.push(suite);
      } else if (result.status !== 0) {
        console.error(`\n❌ [FAILED]: ${suite} (exited with code ${result.status}, ${elapsed}s)`);
        failedSuites.push(suite);
      } else {
        console.log(`\n✅ [PASSED]: ${suite} (${elapsed}s)`);
      }
    }
  } finally {
    if (server) server.kill();
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('📊 Test Execution Summary');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`Total Suites:  ${SUITES.length}`);
  console.log(`Passed Suites: ${SUITES.length - failedSuites.length}`);
  console.log(`Failed Suites: ${failedSuites.length}`);

  if (failedSuites.length > 0) {
    console.error('\nFailed Suites:');
    failedSuites.forEach((s) => console.error(`  - ${s}`));
    process.exit(1);
  } else {
    console.log('\n🎉 ALL TEST SUITES PASSED CLEANLY (100% SUCCESS)!');
    process.exit(0);
  }
}

main();
