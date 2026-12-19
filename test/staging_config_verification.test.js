/**
 * Staging config verifier tests: shape checks only, throwaway values,
 * and a hard assertion that secret values never appear in output.
 */
const { spawnSync } = require('child_process');
const path = require('path');

const script = path.join(__dirname, '..', 'scripts', 'verify-staging-config.js');
let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

function run(env) {
  const res = spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
    timeout: 30000,
  });
  return { status: res.status, out: `${res.stdout}\n${res.stderr}` };
}

const good = {
  NODE_ENV: 'staging',
  PORT: '3001',
  CLIENT_URL: 'https://staging.cogether.tech',
  FRONTEND_URL: 'https://staging.cogether.tech',
  CORS_ORIGIN: 'https://staging.cogether.tech',
  TRUST_PROXY_HOPS: '1',
  FORCE_SECURE_COOKIES: 'true',
  JWT_SECRET: 'j'.repeat(48),
  OTP_HMAC_KEY: 'o'.repeat(48),
  MFA_ENCRYPTION_KEY: 'm'.repeat(32),
  COOKIE_SECRET: 'c'.repeat(48),
  DATABASE_URL: 'postgresql://user:throwaway@ep-cool-staging.ap-southeast-1.neon.tech:5432/cogether_staging',
  DATABASE_SSL: 'true',
  MIGRATION_CHECKSUM_STRICT: 'true',
  REDIS_URL: 'rediss://default:throwaway@ap-southeast-1-redis.upstash.io:6379',
  ADMIN_EMAILS: 'admin@cogether.tech',
  EMAIL_PROVIDER: 'resend',
  FROM_EMAIL: 'CoGether <auth@cogether.tech>',
  RESEND_API_KEY: 're_throwaway_test_value',
  GOOGLE_CLIENT_ID: '1234567890-abcdef.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'throwaway-google-secret',
  GOOGLE_REDIRECT_URI: 'https://api-staging.cogether.tech/api/v1/auth/google/callback',
};

// 1. Complete staging-shaped config passes.
{
  const { status, out } = run(good);
  check('complete staging config exits 0', status === 0);
  check('no FAIL lines for complete config', !out.includes('[FAIL]'));
  check('secret values never printed',
    !out.includes(good.JWT_SECRET) && !out.includes(good.RESEND_API_KEY) &&
    !out.includes(good.GOOGLE_CLIENT_SECRET) && !out.includes('throwaway@'));
}

// 2. Empty env fails closed.
{
  const { status, out } = run({});
  check('empty env exits 1', status === 1);
  check('empty env reports NODE_ENV failure', out.includes('FAIL] app/NODE_ENV'));
}

// 3. Placeholder + weak secrets + wildcard CORS fail.
{
  const { status, out } = run({
    ...good,
    JWT_SECRET: 'your_jwt_secret_placeholder',
    MFA_ENCRYPTION_KEY: 'too-short',
    CORS_ORIGIN: '*',
  });
  check('placeholder/weak/wildcard exits 1', status === 1);
  check('placeholder secret flagged', out.includes('FAIL] auth/JWT_SECRET'));
  check('short MFA key flagged', out.includes('FAIL] auth/MFA_ENCRYPTION_KEY'));
  check('wildcard CORS flagged', out.includes('FAIL] app/CORS_ORIGIN'));
}

// 4. AWS is allowed within budget, but cost guards warn (never fail shape).
{
  const { status, out } = run({ ...good, AWS_ACCESS_KEY_ID: 'throwaway', SECRETS_PROVIDER: 'aws-secrets-manager' });
  check('AWS vars still exit 0', status === 0);
  check('AWS key cost-guard warns', out.includes('WARN] aws/AWS_ACCESS_KEY_ID'));
  check('AWS secrets provider cost-guard warns', out.includes('WARN] aws/SECRETS_PROVIDER'));
}

// 5. Partial optional groups fail (complete-or-absent).
{
  const { status, out } = run({ ...good, R2_BUCKET: 'cogether-assets', COTURN_URLS: 'turn:turn.cogether.tech:3478' });
  check('partial R2/TURN exits 1', status === 1);
  check('partial R2 flagged', out.includes('FAIL] storage/R2_*'));
  check('missing COTURN_SECRET flagged', out.includes('FAIL] turn/COTURN_SECRET'));
}

// 6. Live Razorpay key on staging warns but does not fail shape check.
{
  const { status, out } = run({ ...good, RAZORPAY_KEY_ID: 'rzp_live_throwaway', RAZORPAY_KEY_SECRET: 'throwaway' });
  check('live Razorpay on staging still exits 0', status === 0);
  check('live Razorpay on staging warns', out.includes('WARN] payments/RAZORPAY_KEY_ID'));
}

console.log(`\nstaging_config_verification: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
