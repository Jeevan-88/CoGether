/**
 * Lightsail deploy bundle checks: script syntax, dry-run safety,
 * budget guard, no embedded secrets, and gitignore exceptions so the
 * script + env template actually get committed while .env never does.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const script = path.join(ROOT, 'scripts', 'deploy-lightsail.sh');
let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

const src = fs.readFileSync(script, 'utf8');

check('bash -n syntax ok', spawnSync('bash', ['-n', script]).status === 0);
check('strict mode + restrictive umask', src.includes('set -euo pipefail') && src.includes('umask 077'));
check('budget guard present ($10 cap ack)', src.includes('COG_BUDGET_ACK') && src.includes('10usd-cap'));
check('no embedded secret-looking assignments',
  !/(JWT_SECRET|OTP_HMAC_KEY|MFA_ENCRYPTION_KEY|COOKIE_SECRET|RESEND_API_KEY|GOOGLE_CLIENT_SECRET|COTURN_SECRET|RAZORPAY_KEY_SECRET)\s*=\s*\S+/.test(src));
check('never cats the env file', !/cat\s+.*\.env/.test(src));
check('refuses tracked .env', src.includes('TRACKED BY GIT'));
check('health-checks /health/ready', src.includes('/health/ready'));

const dry = spawnSync('bash', [script, '--dry-run'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
check('--dry-run exits 0 without docker/.env', dry.status === 0);
check('--dry-run changes nothing (announces itself)', `${dry.stdout}${dry.stderr}`.includes('Nothing was changed'));

const noAck = spawnSync('bash', [script], {
  cwd: ROOT, encoding: 'utf8', timeout: 60000,
  env: { ...process.env, COG_BUDGET_ACK: '' },
});
check('real deploy without budget ack is refused', noAck.status !== 0 &&
  `${noAck.stdout}${noAck.stderr}`.includes('COG_BUDGET_ACK'));

function ignored(p) {
  return spawnSync('git', ['check-ignore', '-q', p], { cwd: ROOT }).status === 0;
}
check('deploy script is committable (not gitignored)', !ignored('scripts/deploy-lightsail.sh'));
check('env template is committable (not gitignored)', !ignored('infra/staging/.env.staging.example'));
check('filled .env stays gitignored', ignored('infra/staging/.env'));
check('staging README exists', fs.existsSync(path.join(ROOT, 'infra', 'staging', 'README.md')));

console.log(`Results: ${passed} PASSED, ${failed} FAILED`);
process.exit(failed ? 1 : 0);
