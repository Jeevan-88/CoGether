/**
 * Argon2id Password Hashing & Verification Engine
 * Strictly follows OWASP Password Storage Cheat Sheet recommendations:
 * - Algorithm: Argon2id
 * - Memory cost: 65,536 KiB (64 MB)
 * - Iterations (time cost): 3
 * - Parallelism: 4 threads
 * - Pre-hash length guard (max 128 bytes) to prevent resource exhaustion DoS
 */

const path = require('path');
let argon2;
try {
  argon2 = require('argon2');
} catch {
  argon2 = require(require.resolve('argon2', {
    paths: [path.join(__dirname, '../../server'), path.join(__dirname, '../..')]
  }));
}
const { getConfig } = require('../config');
const { logger } = require('../observability');

// Precomputed static Argon2id hash for constant-time dummy verification on non-existent users
const DUMMY_ARGON2_HASH = '$argon2id$v=19$m=65536,p=4,t=3$c29tZXNhbHQxMjM0NTY3OA$m1K8uN7vTqYkQn3uWf6yHj8mP0vR4xT6yU8iO0pA2sD';

// Local breached/common-password denylist (NIST SP 800-63B screening).
// Checked after leetspeak/case normalisation so "P@ssw0rd1" cannot dodge
// the "password" entry. This is a floor, not a substitute for the
// optional HIBP k-anonymity check below (HIBP_CHECK=true).
const COMMON_PASSWORDS = new Set([
  'password','password1','password123','passw0rd','p@ssw0rd','12345678','123456789','1234567890',
  'qwerty123','qwertyuiop','letmein123','welcome123','admin123','administrator','iloveyou','sunshine',
  'football','baseball','dragon123','monkey123','shadow123','master123','superman','batman123',
  'trustno1','starwars','pokemon123','naruto123','lol12345','abc12345','abcd1234','11111111',
  '00000000','123123123','qazwsx123','zxcvbnm123','asdfghjkl','1q2w3e4r','1qaz2wsx','q1w2e3r4',
  'india123','mumbai123','delhi1234','cricket123','bollywood','sharma123','kumar1234','singh1234',
  'cogether','cogether123','cogether2026','netflix123','google123','facebook123','instagram123',
  'changeme','changeme123','default123','secret123','login1234','user12345','guest1234','demo12345',
  'test1234','testing123','welcome1','welcome12','pass1234','pass12345','hello123','freedom123',
  'whatever123','killer123','hunter123','charlie123','aa123456','donald123','princess','solo1234'
]);

function normalizeForDenylist(password) {
  return String(password || '')
    .toLowerCase()
    .replace(/[@]/g, 'a').replace(/0/g, 'o').replace(/1/g, 'l')
    .replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's')
    .replace(/7/g, 't').replace(/\$/g, 's').replace(/!/g, 'i')
    .replace(/[^a-z0-9]/g, '');
}

function isCommonPassword(password) {
  if (!password || typeof password !== 'string') return false;
  const raw = password.toLowerCase();
  if (COMMON_PASSWORDS.has(raw)) return true;
  // '1' is ambiguous leet (l or i) and trailing digits are decoration:
  // test every plausible reading against the denylist.
  const variants = new Set([
    normalizeForDenylist(password),
    normalizeForDenylist(password.replace(/1/g, 'i')),
    raw.replace(/[^a-z0-9]/g, '')
  ]);
  for (const v of variants) {
    if (COMMON_PASSWORDS.has(v)) return true;
    const base = v.replace(/\d+$/, '');
    if (base.length >= 6 && COMMON_PASSWORDS.has(base)) return true;
    const baseNoTrailLetter = base.replace(/[li]$/, '');
    if (baseNoTrailLetter.length >= 6 && COMMON_PASSWORDS.has(baseNoTrailLetter)) return true;
  }
  return false;
}

/**
 * Optional Have I Been Pwned k-anonymity screening (only a 5-char SHA-1
 * prefix leaves the server). Enabled with HIBP_CHECK=true. FAIL-OPEN by
 * design: a HIBP outage must not block signups; the local denylist above
 * always applies. Documented in docs/auth-hardening-audit.md.
 */
async function isBreachedPassword(password) {
  if (isCommonPassword(password)) return true;
  if (process.env.HIBP_CHECK !== 'true') return false;
  try {
    const crypto = require('crypto');
    const sha1 = crypto.createHash('sha1').update(String(password), 'utf8').digest('hex').toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'CoGether-auth' },
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return false; // fail open, see above
    const body = await res.text();
    return body.split('\n').some((line) => line.split(':')[0].trim() === suffix);
  } catch {
    return false; // fail open, see above
  }
}

function validatePassword(password) {
  if (!password || typeof password !== 'string') {
    return { valid: false, error: 'PASSWORD_REQUIRED', message: 'Password is required' };
  }

  const len = password.length;
  if (len < 8) {
    return { valid: false, error: 'PASSWORD_TOO_SHORT', message: 'Password must be at least 8 characters long' };
  }

  if (len > 128) {
    return { valid: false, error: 'PASSWORD_TOO_LONG', message: 'Password cannot exceed 128 characters' };
  }

  // Ensure password has reasonable complexity (at least one letter and one number)
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  if (!hasLetter || !hasNumber) {
    return {
      valid: false,
      error: 'PASSWORD_TOO_WEAK',
      message: 'Password must contain at least one letter and one number'
    };
  }

  if (isCommonPassword(password)) {
    return {
      valid: false,
      error: 'PASSWORD_TOO_COMMON',
      message: 'That password is too common or has appeared in data breaches. Choose a different one.'
    };
  }

  return { valid: true };
}

async function hashPassword(password) {
  const validation = validatePassword(password);
  if (!validation.valid) {
    throw new Error(validation.message || 'Invalid password according to policy');
  }

  // Breached-password screening on every password-set path (signup,
  // reset, change, seed all funnel through hashPassword).
  if (await isBreachedPassword(password)) {
    throw new Error('That password has appeared in data breaches. Choose a different one.');
  }

  const config = getConfig();
  const argonConfig = config.auth.password?.argon2 || {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4
  };

  try {
    return await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: argonConfig.memoryCost,
      timeCost: argonConfig.timeCost,
      parallelism: argonConfig.parallelism
    });
  } catch (err) {
    logger.error('Failed to hash password with Argon2id', { error: err.message });
    throw new Error('PASSWORD_HASHING_FAILED');
  }
}

async function verifyPassword(password, hash) {
  if (!password || !hash || typeof password !== 'string' || typeof hash !== 'string') {
    return false;
  }

  // Pre-hash length guard to prevent DoS via excessively large password payloads
  if (password.length > 128) {
    return false;
  }

  // Guard against malformed or non-Argon2 hash strings
  if (!hash.startsWith('$argon2id$') && !hash.startsWith('$argon2i$')) {
    return false;
  }

  try {
    return await argon2.verify(hash, password);
  } catch (err) {
    logger.warn('Argon2 password verification exception', { error: err.message });
    return false;
  }
}

async function dummyVerifyPassword(password) {
  try {
    const candidate = typeof password === 'string' && password.length <= 128 ? password : 'invalid-dummy-password';
    await argon2.verify(DUMMY_ARGON2_HASH, candidate).catch(() => {});
  } catch (_e) {}
  return false;
}

module.exports = {
  validatePassword,
  hashPassword,
  verifyPassword,
  dummyVerifyPassword,
  isCommonPassword,
  isBreachedPassword
};
