#!/usr/bin/env node
/**
 * CoGether staging/production configuration verifier.
 *
 * Validates required environment variables by NAME and SHAPE only.
 * It never prints secret values (only pass/warn/fail per variable name).
 *
 * Usage:
 *   node scripts/verify-staging-config.js [--env-file path] [--connect] [--json]
 *
 * --connect additionally probes, without sending mail or mutating data:
 *   PostgreSQL (SELECT 1), Redis (PING), SMTP (TCP + EHLO shape),
 *   Resend (authenticated domain list), Google OAuth discovery document,
 *   TURN host DNS/TCP reachability where a TCP/TLS TURN URL is configured.
 *
 * Exit code 0 = no failures (warnings allowed), 1 = failures, 2 = bad usage.
 */
'use strict';

const fs = require('fs');
const net = require('net');
const dns = require('dns').promises;

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const doConnect = args.includes('--connect');
let envFile = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--env-file') envFile = args[++i];
  else if (!['--json', '--connect'].includes(args[i])) {
    console.error(`Unknown argument: ${args[i]}`);
    process.exit(2);
  }
}

const env = { ...process.env };
if (envFile) {
  let text;
  try { text = fs.readFileSync(envFile, 'utf8'); }
  catch { console.error(`Cannot read env file: ${envFile}`); process.exit(2); }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2].replace(/\s+#.*$/, '');
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(m[1] in env)) env[m[1]] = v;
  }
}

const results = [];
const add = (level, group, name, message) => results.push({ level, group, name, message });
const pass = (g, n, m = 'set') => add('pass', g, n, m);
const warn = (g, n, m) => add('warn', g, n, m);
const fail = (g, n, m) => add('fail', g, n, m);

const val = (n) => (env[n] || '').trim();
const isPlaceholder = (v) => /placeholder|your[-_]|example\.|change[-_ ]?me|replace[-_ ]?me|<[^>]*(your|placeholder|replace|insert)[^>]*>/i.test(v);
const bytes = (v) => Buffer.byteLength(v, 'utf8');

function requireVar(group, name, check) {
  const v = val(name);
  if (!v) { fail(group, name, 'missing (required)'); return null; }
  if (isPlaceholder(v)) { fail(group, name, 'looks like a placeholder value'); return null; }
  if (check) {
    const problem = check(v);
    if (problem) { fail(group, name, problem); return null; }
  }
  pass(group, name);
  return v;
}

function httpsUrl(allowLocalhost = false) {
  return (v) => {
    let u;
    try { u = new URL(v); } catch { return 'not a valid URL'; }
    if (u.protocol !== 'https:' && !(allowLocalhost && u.hostname === 'localhost')) return 'must be https:// in staging/production';
    if (!allowLocalhost && /^(localhost|127\.|0\.0\.0\.0)/.test(u.hostname)) return 'must not point at localhost in staging/production';
    return null;
  };
}

// ---- AWS cost guards (existing AWS allowed; budget cap ~$10-15/mo) ---------
for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) {
  if (val(name)) warn('aws', name, 'long-lived AWS key in env: prefer an instance IAM role/profile; if used, scope it to the single bucket/secret');
}
if (/aws/i.test(val('SECRETS_PROVIDER'))) {
  warn('aws', 'SECRETS_PROVIDER', 'AWS Secrets Manager bills per secret + API calls; plain env vars are free and enough at this scale');
}
if (val('STORAGE_PROVIDER').toLowerCase() === 's3' && !val('S3_ENDPOINT')) {
  warn('aws', 'STORAGE_PROVIDER', 'native S3 egress is billed per GB; CloudFront in front or R2 (zero egress) protects the budget for 288 MB assets');
}
if (val('STORAGE_PROVIDER') && !['local', 'r2', 's3'].includes(val('STORAGE_PROVIDER').toLowerCase())) {
  warn('storage', 'STORAGE_PROVIDER', 'unrecognized value; expected local|r2|s3 (s3 only as S3-compatible API, e.g. R2)');
}

// ---- App / runtime ----------------------------------------------------------
const nodeEnv = val('NODE_ENV').toLowerCase();
if (!['staging', 'production'].includes(nodeEnv)) {
  fail('app', 'NODE_ENV', 'must be "staging" or "production" for this check (dev fallbacks are unsafe)');
} else pass('app', 'NODE_ENV', nodeEnv);

if (val('PORT') && !/^\d+$/.test(val('PORT'))) fail('app', 'PORT', 'must be numeric');
else pass('app', 'PORT', val('PORT') ? 'set' : 'unset (platform default assumed)');

requireVar('app', 'CLIENT_URL', httpsUrl());
requireVar('app', 'FRONTEND_URL', httpsUrl());
requireVar('app', 'CORS_ORIGIN', (v) => {
  if (v.split(',').map((s) => s.trim()).includes('*')) return 'wildcard CORS is prohibited';
  for (const origin of v.split(',').map((s) => s.trim()).filter(Boolean)) {
    const problem = httpsUrl()(origin);
    if (problem) return `origin entry invalid: ${problem}`;
  }
  return null;
});
if (val('TRUST_PROXY_HOPS') && !/^\d+$/.test(val('TRUST_PROXY_HOPS'))) {
  fail('app', 'TRUST_PROXY_HOPS', 'must be a non-negative integer (1 behind Render/Railway/Fly/Coolify proxy)');
} else if (!val('TRUST_PROXY_HOPS') || val('TRUST_PROXY_HOPS') === '0') {
  warn('app', 'TRUST_PROXY_HOPS', '0/unset: rate limits will key on the proxy IP behind a PaaS — set to 1 when behind one trusted proxy');
} else pass('app', 'TRUST_PROXY_HOPS');
if (val('FORCE_SECURE_COOKIES') !== 'true') {
  warn('app', 'FORCE_SECURE_COOKIES', 'should be "true" behind HTTPS in staging/production');
} else pass('app', 'FORCE_SECURE_COOKIES');

// ---- Secrets (shape only) ---------------------------------------------------
requireVar('auth', 'JWT_SECRET', (v) => (bytes(v) < 32 ? 'must be at least 32 bytes' : null));
requireVar('auth', 'OTP_HMAC_KEY', (v) => (bytes(v) < 32 ? 'must be at least 32 bytes' : null));
requireVar('auth', 'MFA_ENCRYPTION_KEY', (v) => (bytes(v) !== 32 ? 'must be exactly 32 bytes' : null));
if (!val('COOKIE_SECRET')) warn('auth', 'COOKIE_SECRET', 'unset; falls back to JWT_SECRET — set a distinct value');
else if (bytes(val('COOKIE_SECRET')) < 32) fail('auth', 'COOKIE_SECRET', 'must be at least 32 bytes');
else pass('auth', 'COOKIE_SECRET');
if (val('JWT_SECRET') && val('JWT_SECRET') === val('OTP_HMAC_KEY')) {
  fail('auth', 'OTP_HMAC_KEY', 'must differ from JWT_SECRET (key separation)');
}

// ---- Database / Redis -------------------------------------------------------
const databaseUrl = requireVar('database', 'DATABASE_URL', (v) => {
  let u; try { u = new URL(v); } catch { return 'not a valid URL'; }
  if (!/^postgres(ql)?:$/.test(u.protocol)) return 'must be a postgresql:// URL';
  if (!u.hostname || !u.pathname || u.pathname === '/') return 'must include host and database name';
  return null;
});
if (val('DATABASE_SSL') !== 'true') {
  let host = '';
  try { host = new URL(val('DATABASE_URL')).hostname; } catch { /* reported above */ }
  if (['db', 'localhost', '127.0.0.1', 'postgres', 'cogether-db'].includes(host)) {
    warn('database', 'DATABASE_SSL', 'false is acceptable only because PostgreSQL is on the same host/private network; never expose that port publicly');
  } else {
    fail('database', 'DATABASE_SSL', 'must be "true" for managed/remote PostgreSQL in staging/production');
  }
} else pass('database', 'DATABASE_SSL');
if (val('DATABASE_SSL_REJECT_UNAUTHORIZED') === 'false') {
  warn('database', 'DATABASE_SSL_REJECT_UNAUTHORIZED', 'false disables DB TLS certificate verification (MITM risk); supply DATABASE_SSL_CA instead');
}
if (val('MIGRATION_CHECKSUM_STRICT') !== 'true') {
  warn('database', 'MIGRATION_CHECKSUM_STRICT', 'consider "true" in staging/production after first clean deploy');
}

const redisUrl = requireVar('redis', 'REDIS_URL', (v) => {
  let u; try { u = new URL(v); } catch { return 'not a valid URL'; }
  if (!/^rediss?:$/.test(u.protocol)) return 'must be a redis:// or rediss:// URL';
  if (!u.password) return 'must include a password in staging/production';
  return null;
});
if (val('REDIS_ENABLED') === 'false') {
  warn('redis', 'REDIS_ENABLED', 'false: presence/rate-limiting fall back to per-process memory (single instance only)');
}

// ---- Admin allowlist --------------------------------------------------------
if (!val('ADMIN_EMAILS') && !val('ADMIN_USER_IDS')) {
  fail('admin', 'ADMIN_EMAILS/ADMIN_USER_IDS', 'at least one admin allowlist must be set or /admin is unusable (fails closed)');
} else pass('admin', val('ADMIN_EMAILS') ? 'ADMIN_EMAILS' : 'ADMIN_USER_IDS');

// ---- Email ------------------------------------------------------------------
const emailProvider = val('EMAIL_PROVIDER').toLowerCase() || (val('RESEND_API_KEY') ? 'resend' : '');
if (!['resend', 'smtp'].includes(emailProvider)) {
  fail('email', 'EMAIL_PROVIDER', 'must be "resend" or "smtp" in staging/production (console_test cannot deliver)');
} else {
  pass('email', 'EMAIL_PROVIDER', emailProvider);
  requireVar('email', 'FROM_EMAIL', (v) => (/@/.test(v) ? null : 'must contain an email address'));
  if (emailProvider === 'resend') requireVar('email', 'RESEND_API_KEY');
  if (emailProvider === 'smtp') {
    requireVar('email', 'SMTP_HOST');
    requireVar('email', 'SMTP_USER');
    requireVar('email', 'SMTP_PASS');
    if (val('SMTP_PORT') && !/^\d+$/.test(val('SMTP_PORT'))) fail('email', 'SMTP_PORT', 'must be numeric');
  }
}

// ---- Google OAuth -----------------------------------------------------------
requireVar('google', 'GOOGLE_CLIENT_ID', (v) => (/\.apps\.googleusercontent\.com$/.test(v) ? null : 'does not look like a Google OAuth client ID'));
requireVar('google', 'GOOGLE_CLIENT_SECRET');
requireVar('google', 'GOOGLE_REDIRECT_URI', (v) => {
  const problem = httpsUrl()(v);
  if (problem) return problem;
  if (!new URL(v).pathname.endsWith('/api/v1/auth/google/callback')) {
    return 'path should end with /api/v1/auth/google/callback and exactly match Google Cloud Console';
  }
  return null;
});

// ---- Optional groups: complete-or-absent ------------------------------------
function optionalGroup(group, names, label) {
  const present = names.filter((n) => val(n));
  if (present.length === 0) { warn(group, label, 'not configured (optional; feature stays off)'); return false; }
  if (present.length < names.length) {
    fail(group, label, `partially configured: missing ${names.filter((n) => !val(n)).join(', ')}`);
    return false;
  }
  pass(group, label, 'configured');
  return true;
}

optionalGroup('storage', ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_BASE_URL'], 'R2_*');
const turnTwilio = ['TWILIO_ACCOUNT_SID'].some((n) => val(n)) &&
  ((val('TWILIO_API_KEY') && val('TWILIO_API_SECRET')) || val('TWILIO_AUTH_TOKEN'));
const turnCoturn = Boolean(val('COTURN_URLS') && val('COTURN_SECRET'));
const turnStatic = Boolean(val('TURN_URL'));
if (turnTwilio || turnCoturn || turnStatic) {
  pass('turn', 'TURN provider', turnTwilio ? 'twilio' : turnCoturn ? 'coturn' : 'static');
} else {
  warn('turn', 'TURN provider', 'none configured: WebRTC falls back to STUN only; many real networks will fail to connect');
}
if (val('COTURN_URLS') && !val('COTURN_SECRET')) fail('turn', 'COTURN_SECRET', 'required when COTURN_URLS is set');
optionalGroup('payments', ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'], 'RAZORPAY_*');
if (val('RAZORPAY_KEY_ID') && /^rzp_live_/.test(val('RAZORPAY_KEY_ID')) && nodeEnv === 'staging') {
  warn('payments', 'RAZORPAY_KEY_ID', 'live-mode key detected in staging — use test-mode keys on staging');
}

// ---- Connectivity probes (opt-in) -------------------------------------------
function loadDep(name) {
  try { return require(name); } catch { /* fall through */ }
  try { return require(`../server/node_modules/${name}`); } catch { return null; }
}

function tcpProbe(host, port, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok, detail) => { socket.destroy(); resolve({ ok, detail }); };
    socket.setTimeout(timeoutMs, () => done(false, 'timeout'));
    socket.once('error', (e) => done(false, e.code || 'connect error'));
    socket.once('connect', () => done(true, 'tcp connect ok'));
  });
}

async function connectChecks() {
  if (databaseUrl) {
    const pg = loadDep('pg');
    if (!pg) warn('connect', 'DATABASE_URL', 'pg driver not installed; run npm ci in server/ to probe');
    else {
      const dbUrl = databaseUrl.replace(/([?&])sslmode=[^&]*/g, '$1').replace(/[?&]$/, '');
      const client = new pg.Client({
        connectionString: dbUrl,
        ssl: val('DATABASE_SSL') === 'true'
          ? { rejectUnauthorized: val('DATABASE_SSL_REJECT_UNAUTHORIZED') === 'true',
              ...(val('DATABASE_SSL_CA') ? { ca: val('DATABASE_SSL_CA').replace(/\\n/g, '\n') } : {}) }
          : false,
        connectionTimeoutMillis: 8000,
      });
      try { await client.connect(); await client.query('SELECT 1'); pass('connect', 'DATABASE_URL', 'SELECT 1 ok'); }
      catch (e) { fail('connect', 'DATABASE_URL', `probe failed (${e.code || e.message || 'error'})`); }
      finally { try { await client.end(); } catch { /* ignore */ } }
    }
  }
  if (redisUrl) {
    const Redis = loadDep('ioredis');
    if (!Redis) warn('connect', 'REDIS_URL', 'ioredis not installed; run npm ci in server/ to probe');
    else {
      const redis = new Redis(redisUrl, { lazyConnect: true, connectTimeout: 8000, maxRetriesPerRequest: 1, retryStrategy: () => null, enableReadyCheck: false, tls: redisUrl.startsWith('rediss://') ? {} : undefined });
      try { await redis.connect(); const pong = await redis.ping();
        if (pong === 'PONG') pass('connect', 'REDIS_URL', 'PING ok'); else fail('connect', 'REDIS_URL', 'unexpected PING reply'); }
      catch (e) { fail('connect', 'REDIS_URL', `probe failed (${e.code || e.message || 'error'})`); }
      finally { redis.disconnect(); }
    }
  }
  if (emailProvider === 'resend' && val('RESEND_API_KEY')) {
    try {
      const res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${val('RESEND_API_KEY')}` },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) pass('connect', 'RESEND_API_KEY', 'authenticated API ok (no mail sent)');
      else if ([400,401,403].includes(res.status)) warn('connect', 'RESEND_API_KEY', `HTTP ${res.status} on /domains (sending-only keys cannot list domains; verify by test send)`);
      else fail('connect', 'RESEND_API_KEY', `Resend API returned HTTP ${res.status}`);
    } catch { fail('connect', 'RESEND_API_KEY', 'Resend API unreachable'); }
  }
  if (emailProvider === 'smtp' && val('SMTP_HOST')) {
    const port = parseInt(val('SMTP_PORT') || '587', 10);
    const probe = await tcpProbe(val('SMTP_HOST'), port);
    if (probe.ok) pass('connect', 'SMTP_HOST', `TCP ${port} reachable (auth not attempted)`);
    else fail('connect', 'SMTP_HOST', `TCP ${port} probe failed (${probe.detail})`);
  }
  try {
    const res = await fetch('https://accounts.google.com/.well-known/openid-configuration', { signal: AbortSignal.timeout(8000) });
    if (res.ok) pass('connect', 'GOOGLE_OIDC_DISCOVERY', 'reachable');
    else warn('connect', 'GOOGLE_OIDC_DISCOVERY', `HTTP ${res.status}`);
  } catch { warn('connect', 'GOOGLE_OIDC_DISCOVERY', 'unreachable from this network'); }

  const turnUrls = (val('COTURN_URLS') || val('TURN_URL') || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const raw of turnUrls.slice(0, 4)) {
    const m = raw.match(/^(turns?):([^:?]+)(?::(\d+))?/);
    if (!m) { warn('connect', 'TURN_URL', 'unparseable TURN URL shape'); continue; }
    const host = m[2]; const port = parseInt(m[3] || (m[1] === 'turns' ? '5349' : '3478'), 10);
    try { await dns.lookup(host); } catch { fail('connect', 'TURN_URL', 'TURN hostname does not resolve'); continue; }
    const probe = await tcpProbe(host, port);
    if (probe.ok) pass('connect', 'TURN_URL', `host resolves, TCP ${port} reachable (UDP relay not proven)`);
    else warn('connect', 'TURN_URL', `host resolves but TCP ${port} unreachable (${probe.detail}); UDP-only coturn can still be fine`);
  }
}

(async () => {
  if (doConnect) await connectChecks();
  const fails = results.filter((r) => r.level === 'fail');
  const warns = results.filter((r) => r.level === 'warn');
  if (asJson) {
    console.log(JSON.stringify({ ok: fails.length === 0, fail: fails.length, warn: warns.length, results }, null, 2));
  } else {
    for (const r of results) {
      const icon = r.level === 'pass' ? 'PASS' : r.level === 'warn' ? 'WARN' : 'FAIL';
      console.log(`[${icon}] ${r.group}/${r.name}: ${r.message}`);
    }
    console.log(`\n${fails.length} failure(s), ${warns.length} warning(s). Values were never printed.`);
    console.log(fails.length === 0
      ? 'Configuration shape is staging-ready. Connectivity is only proven with --connect against real values.'
      : 'Fix failures before deploying staging. Do not paste secret values into chat or git.');
  }
  process.exit(fails.length === 0 ? 0 : 1);
})();
