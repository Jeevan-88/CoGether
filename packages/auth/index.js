const { signToken, verifyToken } = require('./jwt');
const { createGuestSession, validateGuestSession, GUEST_SESSION_DURATION_SECONDS } = require('./guest');
const { authenticateToken, requireEntitlement, requireMember, hasSufficientTier, TIER_RANK } = require('./entitlements');
const { normalizeEmail, generateOtp, hashOtp, verifyOtpHash } = require('./passwordless');
const { createSession, validateAndRotateSession, revokeSession, revokeAllUserSessions, hasActiveSession } = require('./sessionManager');
const { generateOAuthState, verifyOAuthState, getGoogleAuthUrl, verifyGoogleIdToken, exchangeCodeForTokens } = require('./googleOAuth');
const { validatePassword, hashPassword, verifyPassword, dummyVerifyPassword, isCommonPassword, isBreachedPassword } = require('./passwords');
const {
  encryptSecret,
  decryptSecret,
  generateMfaEnrollment,
  verifyMfaToken,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode
} = require('./mfa');

module.exports = {
  // JWT & Guest
  signToken,
  verifyToken,
  createGuestSession,
  validateGuestSession,
  GUEST_SESSION_DURATION_SECONDS,
  authenticateToken,
  requireEntitlement,
  requireMember,
  hasSufficientTier,
  TIER_RANK,

  // Passwords
  validatePassword,
  hashPassword,
  verifyPassword,
  dummyVerifyPassword,
  isCommonPassword,
  isBreachedPassword,

  // MFA
  encryptSecret,
  decryptSecret,
  generateMfaEnrollment,
  verifyMfaToken,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCode,

  // Passwordless OTP
  normalizeEmail,
  generateOtp,
  hashOtp,
  verifyOtpHash,

  // Sessions
  createSession,
  validateAndRotateSession,
  revokeSession,
  revokeAllUserSessions,
  hasActiveSession,

  // Google OAuth
  generateOAuthState,
  verifyOAuthState,
  getGoogleAuthUrl,
  verifyGoogleIdToken,
  exchangeCodeForTokens
};
