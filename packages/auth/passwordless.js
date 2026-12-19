/**
 * Passwordless Cryptographic OTP Engine
 * Generates cryptographically secure 6-digit OTPs and computes/verifies
 * keyed HMAC-SHA-256 hashes using timing-safe comparisons.
 * Plaintext OTPs are never stored at rest.
 */

const crypto = require('crypto');
const { getConfig } = require('../config');

function normalizeEmail(email) {
  if (!email || typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

function generateOtp() {
  // Cryptographically uniform 6-digit integer in [100000, 999999]
  return crypto.randomInt(100000, 1000000).toString();
}

function getOtpHmacKey() {
  const config = getConfig();
  const key = config.auth.otpHmacKey;
  if (!key) {
    if (config.isProd || config.isStaging) {
      throw new Error('FATAL: OTP_HMAC_KEY is required in production/staging environments');
    }
    return 'cogether-dev-otp-hmac-key-never-use-in-production-32bytes!';
  }
  return key;
}

/**
 * Computes a keyed HMAC-SHA-256 digest bound to the user's normalized email and purpose
 */
const OTP_PURPOSES = ['signup', 'login', 'reset_password', 'email_verification'];

function hashOtp(rawOtp, email = '', purpose = 'signup') {
  if (!rawOtp) {
    throw new Error('rawOtp is required for hashing');
  }
  const key = getOtpHmacKey();
  const cleanOtp = String(rawOtp).trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPurpose = OTP_PURPOSES.includes(String(purpose || '').trim().toLowerCase())
    ? String(purpose).trim().toLowerCase() : 'signup';

  const payload = cleanEmail ? `${cleanPurpose}:${cleanEmail}:${cleanOtp}` : cleanOtp;
  return crypto.createHmac('sha256', key).update(payload).digest('hex');
}

/**
 * Timing-safe verification of an OTP against its stored hash
 */
function verifyOtpHash(rawOtp, expectedHash, email = '', purpose = 'signup') {
  if (!rawOtp || !expectedHash) return false;

  const cleanOtp = String(rawOtp).trim();
  const computedHash = hashOtp(cleanOtp, email, purpose);

  const bufA = Buffer.from(computedHash, 'hex');
  const bufB = Buffer.from(String(expectedHash), 'hex');

  // No legacy fallback: pre-HMAC hashes were salted SHA-256 of the code
  // alone, NOT bound to email/purpose, so accepting them would let a
  // code issued for one purpose/account verify for another. Any such
  // rows are long expired (10-minute TTL); users simply request a
  // fresh code.
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  OTP_PURPOSES,
  normalizeEmail,
  generateOtp,
  hashOtp,
  verifyOtpHash
};
