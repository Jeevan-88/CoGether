/**
 * CoGether Unified Authentication, Profile Sync & Lifecycle Routes
 * Handles: Signup, Email Verification, Resend Verification, Password Login,
 * Session Refresh Rotation, Logout, Forgot/Reset Password, Onboarding, /me, and Account Deletion.
 */

const express = require('express');
const crypto = require('crypto');
const { db } = require('../../packages/database');
const { redis } = require('../../packages/redis');
const { getConfig } = require('../../packages/config');
const { logger } = require('../../packages/observability');
const {
  signToken,
  verifyToken,
  hashPassword,
  verifyPassword,
  createSession,
  validateAndRotateSession,
  revokeSession,
  revokeAllUserSessions,
  validateGuestSession,
  dummyVerifyPassword,
  isCommonPassword
} = require('../../packages/auth');
const { profileService } = require('../../services/identity/profileService');
const {
  sendVerificationLinkEmail,
  sendPasswordResetLinkEmail
} = require('../../services/identity/transactionalEmail');

const { isCookieCsrfSafe } = require('./csrfGuard');
const { isKeypassEntitlement } = require('./billingCore');

const router = express.Router();

const FRONTEND_URL = (
  process.env.FRONTEND_URL ||
  process.env.CLIENT_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://www.cogether.tech' : 'http://localhost:5173')
).replace(/\/+$/, '');

function isProdCookieEnv() {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.NODE_ENV === 'staging' ||
    process.env.FORCE_SECURE_COOKIES === 'true'
  );
}

function getAuthCookieOptions(maxAgeMs) {
  const isProdLike = isProdCookieEnv();
  return {
    httpOnly: true,
    secure: isProdLike,
    // Cross-subdomain cookies (www.cogether.tech <-> api.cogether.tech) require SameSite=None + Secure
    sameSite: isProdLike ? 'none' : 'lax',
    path: '/',
    ...(typeof maxAgeMs === 'number' ? { maxAge: maxAgeMs } : {})
  };
}

function extractCookie(req, name) {
  if (req.cookies && req.cookies[name]) {
    return req.cookies[name];
  }
  const cookieHeader = req.headers?.cookie || req.get?.('cookie');
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

// CSRF guard for cookie-sourced refresh/logout: see ./csrfGuard.js.
function rejectCookieCsrf(req, res) {
  if (isCookieCsrfSafe(req, [FRONTEND_URL])) return false;
  res.status(403).json({
    success: false,
    error: 'CSRF_ORIGIN_REJECTED',
    message: 'Cross-site session request rejected.'
  });
  return true;
}

function getClientIp(req) {
  // req.ip honours Express 'trust proxy' (TRUST_PROXY_HOPS); raw
  // X-Forwarded-For is client-spoofable and must not key rate limits.
  return String(req.ip || 'unknown');
}

async function checkRateLimit(key, limit, windowSec) {
  try {
    const res = await redis.consumeRateLimit(`auth_route:${key}`, limit, windowSec);
    return res.allowed;
  } catch {
    // Fail closed in production/staging: a broken limiter must not open
    // credential endpoints to unlimited guessing. (The Redis client
    // already falls back to in-memory limiting, so this is last-resort.)
    return !(process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging');
  }
}

// Account keys in the limiter are hashed: raw emails are PII and do not
// belong in Redis keyspace/logs.
function accountKey(email) {
  return crypto.createHash('sha256').update(String(email || '')).digest('hex').slice(0, 32);
}

// Verification/reset tokens are bearer secrets: hash at rest, raw value
// only ever leaves in the email link.
function hashActionToken(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}
async function issueActionToken(email, type, intervalSql) {
  // Internal constants only — never caller/user input (SQL literal below).
  if (!['EMAIL_VERIFY', 'PASSWORD_RESET'].includes(type)) throw new Error('INVALID_TOKEN_TYPE');
  if (!['24 hours', '1 hour'].includes(intervalSql)) throw new Error('INVALID_TOKEN_TTL');
  const raw = crypto.randomBytes(32).toString('hex');
  await db.query(
    `DELETE FROM identity.verification_tokens WHERE identifier = $1 AND type = $2`,
    [email, type]
  ).catch(() => {});
  await db.query(
    `INSERT INTO identity.verification_tokens (identifier, token, type, expires_at)
     VALUES ($1, $2, '${type}', NOW() + INTERVAL '${intervalSql}')`,
    [email, hashActionToken(raw)]
  );
  return raw;
}
function isDevLikeEnv() {
  return !process.env.NODE_ENV || process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
}

function validateStrongPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
    return { valid: false, message: 'Password must include both uppercase and lowercase letters.' };
  }
  if (!/[0-9!@#$%^&*(),.?":{}|<>_-]/.test(password)) {
    return { valid: false, message: 'Password must include at least one number or special character.' };
  }
  if (password.length > 128) {
    return { valid: false, message: 'Password cannot exceed 128 characters.' };
  }
  if (isCommonPassword(password)) {
    return { valid: false, message: 'That password is too common or has appeared in data breaches. Choose a different one.' };
  }
  return { valid: true };
}

function normalizeEmailAddress(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmailFormat(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name || row.display_name || row.email?.split('@')[0] || 'Member',
    displayName: row.display_name || row.name || row.email?.split('@')[0] || 'Member',
    email: row.email || null,
    isVerified: Boolean(row.is_verified),
    onboardingCompleted: Boolean(row.onboarding_completed),
    hasPassword: Boolean(row.password_hash),
    role: row.role || 'USER',
    avatarUrl: row.avatar_url || null,
    createdAt: row.created_at || null
  };
}

function slugifyHandle(input) {
  const cleaned = String(input || 'member')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '')
    .slice(0, 18);
  return cleaned.length >= 3 ? cleaned : `member${cleaned}`;
}

async function ensureAndLoadFullContext(userRow, preferredName = null) {
  const safeName =
    preferredName ||
    userRow.display_name ||
    userRow.name ||
    (userRow.email ? userRow.email.split('@')[0] : 'Member');

  // 1. Ensure primary email record in identity.emails
  if (userRow.email) {
    try {
      await db.query(
        `INSERT INTO identity.emails (user_id, email_normalized, is_primary, verified_at)
         VALUES ($1, $2, TRUE, $3)
         ON CONFLICT (email_normalized) DO NOTHING`,
        [userRow.id, normalizeEmailAddress(userRow.email), userRow.is_verified ? new Date() : null]
      );
    } catch (err) {
      logger.debug('Skipped identity.emails sync fallback', { error: err.message });
    }
  }

  // 2. Ensure identity.profiles record (auto-create on first login or signup)
  let profile = null;
  try {
    profile = await profileService.getProfileByUserId(userRow.id);
    if (!profile) {
      const baseHandle = slugifyHandle(safeName);
      const uniqueHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
      try {
        profile = await profileService.createProfile(userRow.id, {
          username: uniqueHandle,
          displayName: safeName,
          avatarUrl: userRow.avatar_url || null,
          avatarConfig: { seed: uniqueHandle }
        });
      } catch {
        const retryHandle = `${baseHandle}_${crypto.randomBytes(3).toString('hex')}`;
        profile = await profileService.createProfile(userRow.id, {
          username: retryHandle,
          displayName: safeName,
          avatarUrl: userRow.avatar_url || null,
          avatarConfig: { seed: retryHandle }
        });
      }
    }
  } catch (err) {
    logger.warn('Profile auto-provisioning fallback', { error: err.message });
    profile = {
      userId: userRow.id,
      username: slugifyHandle(safeName),
      displayName: safeName,
      avatarUrl: userRow.avatar_url || null,
      avatarConfig: { seed: userRow.id }
    };
  }

  // 3. Ensure preferences
  let preferences = { theme: 'obsidian', camAutoMerge: true, camSize: 'M', notificationsEnabled: true };
  try {
    const existingPref = await profileService.getPreferences(userRow.id);
    if (existingPref) {
      preferences = existingPref;
    } else {
      preferences = await profileService.createPreferences(userRow.id);
    }
  } catch {
    // Use clean defaults when table unavailable
  }

  // 4. Ensure entitlement
  let entitlement = { tier: 'FREE', planCode: 'free', status: 'active', expiresAt: null, isPro: false };
  try {
    const entRes = await db.query(
      `SELECT tier, plan_code, status, expires_at FROM identity.entitlements WHERE user_id = $1 LIMIT 1`,
      [userRow.id]
    );
    if (entRes.rows.length > 0) {
      const e = entRes.rows[0];
      const activeNotExpired = !e.expires_at || new Date(e.expires_at) > new Date();
      const isPro = isKeypassEntitlement(e) && activeNotExpired;
      entitlement = {
        tier: e.tier || 'FREE',
        planCode: e.plan_code || 'free',
        status: e.status || 'active',
        expiresAt: e.expires_at || null,
        isPro
      };
    } else {
      await db.query(
        `INSERT INTO identity.entitlements (user_id, tier, plan_code, status)
         VALUES ($1, 'FREE', 'free', 'active')
         ON CONFLICT (user_id) DO NOTHING`,
        [userRow.id]
      );
    }
  } catch {
    // Use baseline free tier if table not migrated yet
  }

  const sanitizedUser = sanitizeUser(userRow);
  if (!sanitizedUser.avatarUrl && profile?.avatarUrl) {
    sanitizedUser.avatarUrl = profile.avatarUrl;
  }

  return {
    user: sanitizedUser,
    profile,
    preferences,
    entitlement,
    onboardingCompleted: Boolean(userRow.onboarding_completed)
  };
}

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers?.authorization || req.get?.('authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = bearer || extractCookie(req, 'cogether_access');

    // CSRF: cookie-sourced auth on a mutating request must prove it came
    // from our client (custom header / allowed Origin). Bearer requests
    // are inherently CSRF-safe (a cross-site form cannot set the header).
    if (!bearer && token && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(req.method || '').toUpperCase())) {
      if (rejectCookieCsrf(req, res)) return;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentication required. Please log in.'
      });
    }

    const verified = verifyToken(token);
    const decoded = verified?.valid ? verified.claims : null;
    // MFA challenge tickets and guest tokens are NOT access tokens. This
    // middleware guards onboarding, account deletion, /me and billing;
    // accepting a pre-MFA ticket here would bypass the second factor.
    if (decoded && (decoded.type !== 'access' || decoded.isGuest)) {
      return res.status(401).json({
        success: false,
        error: decoded.type === 'mfa_challenge' ? 'MFA_REQUIRED' : 'INVALID_TOKEN',
        message: 'A full sign-in session is required.'
      });
    }
    if (!decoded || (!decoded.userId && !decoded.sub && !decoded.id)) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Your session token is invalid or expired.'
      });
    }

    // Revocation enforcement (see hasActiveSession): without this, an
    // access JWT kept working on /me, onboarding, account deletion and
    // billing for its full 15 minutes after logout or reuse-revocation.
    const { hasActiveSession } = require('../../packages/auth/sessionManager');
    const sessionActive = await hasActiveSession(decoded.userId || decoded.sub || decoded.id)
      .catch(() => false);
    if (!sessionActive) {
      return res.status(401).json({
        success: false,
        error: 'SESSION_REVOKED',
        message: 'Session has been revoked. Please log in again.'
      });
    }

    req.user = {
      id: decoded.userId || decoded.sub || decoded.id,
      sub: decoded.sub || decoded.userId || decoded.id,
      email: decoded.email || null,
      displayName: decoded.displayName || null,
      tier: decoded.tier || 'FREE',
      role: decoded.role || 'USER',
      isVerified: Boolean(decoded.isVerified),
      isGuest: Boolean(decoded.isGuest),
      guestExpiresAt: decoded.guestExpiresAt || null,
      permissions: Array.isArray(decoded.permissions) ? decoded.permissions : undefined
    };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: 'Session verification failed. Please log in again.'
    });
  }
}

async function findUserByEmail(emailNormalized) {
  const byDirect = await db.query(
    `SELECT * FROM identity.users WHERE email = $1 LIMIT 1`,
    [emailNormalized]
  );
  if (byDirect.rows.length > 0) {
    return byDirect.rows[0];
  }

  // Fallback check via identity.emails table (users registered via OTP/Google flow)
  try {
    const byEmailTable = await db.query(
      `SELECT u.* FROM identity.users u
       INNER JOIN identity.emails e ON e.user_id = u.id
       WHERE e.email_normalized = $1
       LIMIT 1`,
      [emailNormalized]
    );
    if (byEmailTable.rows.length > 0) {
      const found = byEmailTable.rows[0];
      if (!found.email) found.email = emailNormalized;
      return found;
    }
  } catch {
    // Ignore in simulated DB
  }
  return null;
}

// ── 1. SIGNUP ─────────────────────────────────────────────────────────────
router.post('/signup', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`signup:${ip}`, 15, 60))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Too many signup attempts. Please wait a minute and try again.'
      });
    }

    const { name, displayName, email, password } = req.body || {};
    const normalizedEmail = normalizeEmailAddress(email);
    if (normalizedEmail && !(await checkRateLimit(`signup:acct:${accountKey(normalizedEmail)}`, 5, 3600))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Too many signup attempts for this email. Please wait and try again.'
      });
    }

    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Please provide a valid email address.'
      });
    }

    const pwCheck = validateStrongPassword(password);
    if (!pwCheck.valid) {
      return res.status(400).json({
        success: false,
        error: 'WEAK_PASSWORD',
        message: pwCheck.message
      });
    }

    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email address already exists. Try signing in instead.'
      });
    }

    const safeName = String(name || displayName || normalizedEmail.split('@')[0]).trim().slice(0, 80);
    const passwordHash = await hashPassword(password);

    const insertRes = await db.query(
      `INSERT INTO identity.users (email, name, display_name, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [normalizedEmail, safeName, safeName, passwordHash, 'USER']
    );

    const createdUser = insertRes.rows[0];
    if (!createdUser.email) createdUser.email = normalizedEmail;
    createdUser.name = createdUser.name || safeName;
    createdUser.display_name = createdUser.display_name || safeName;

    const fullContext = await ensureAndLoadFullContext(createdUser, safeName);

    // Issue Email Verification Token (hashed at rest, prior invalidated)
    const verifyTokenValue = await issueActionToken(normalizedEmail, 'EMAIL_VERIFY', '24 hours');

    const verifyUrl = `${FRONTEND_URL}/verify-email?token=${encodeURIComponent(verifyTokenValue)}&email=${encodeURIComponent(normalizedEmail)}`;
    const emailDelivery = await sendVerificationLinkEmail({
      to: normalizedEmail,
      verifyUrl,
      name: safeName
    });

    if (isDevLikeEnv()) {
      logger.info(`[Auth] Verification URL generated for ${normalizedEmail}: ${verifyUrl}`);
      console.log(`\n=======================================================`);
      console.log(`✉️ [MOCK EMAIL VERIFICATION] To: ${normalizedEmail}`);
      console.log(`👉 Link: ${verifyUrl}`);
      console.log(`=======================================================\n`);
    }

    return res.status(201).json({
      success: true,
      user: fullContext.user,
      profile: fullContext.profile,
      preferences: fullContext.preferences,
      entitlement: fullContext.entitlement,
      onboardingCompleted: fullContext.onboardingCompleted,
      verificationEmailSent: emailDelivery.success,
      message: emailDelivery.success
        ? 'Account created! Please check your inbox to verify your email address.'
        : 'Account created! Email delivery is not configured yet—you can sign in now and verify once Resend/SMTP is active.'
    });
  } catch (err) {
    logger.error('Signup failed', { error: err.message });
    return res.status(500).json({
      success: false,
      error: 'SIGNUP_FAILED',
      message: 'Unable to create your account right now. Please try again.'
    });
  }
});

// ── 2. EMAIL VERIFICATION & RESEND ────────────────────────────────────────
async function verifyEmailTokenHandler(emailInput, tokenInput) {
  const normalizedEmail = normalizeEmailAddress(emailInput);
  const rawToken = String(tokenInput || '').trim();
  if (!normalizedEmail || !rawToken) {
    return { status: 400, body: { success: false, error: 'VALIDATION_ERROR', message: 'Email and verification token are required.' } };
  }

  const tokenRes = await db.query(
    `SELECT * FROM identity.verification_tokens
     WHERE identifier = $1 AND token = $2 AND type = 'EMAIL_VERIFY'
     LIMIT 1`,
    [normalizedEmail, hashActionToken(rawToken)]
  );

  if (tokenRes.rows.length === 0) {
    return {
      status: 400,
      body: { success: false, error: 'INVALID_TOKEN', message: 'This verification link is invalid or has already been used.' }
    };
  }

  const record = tokenRes.rows[0];
  if (record.expires_at && new Date(record.expires_at) <= new Date()) {
    await db.query(`DELETE FROM identity.verification_tokens WHERE id = $1`, [record.id]).catch(() => {});
    return {
      status: 400,
      body: { success: false, error: 'TOKEN_EXPIRED', message: 'Verification link expired. Request a new verification email.' }
    };
  }

  await db.query(`UPDATE identity.users SET is_verified = TRUE, updated_at = NOW() WHERE email = $1`, [normalizedEmail]);
  try {
    const userLookup = await db.query(`SELECT id FROM identity.users WHERE email = $1 LIMIT 1`, [normalizedEmail]);
    if (userLookup.rows[0]?.id) {
      await db.query(
        `INSERT INTO identity.emails (user_id, email_normalized, is_primary, verified_at)
         VALUES ($1, $2, TRUE, NOW())
         ON CONFLICT (email_normalized) DO UPDATE SET verified_at = NOW()`,
        [userLookup.rows[0].id, normalizedEmail]
      );
    } else {
      await db.query(`UPDATE identity.emails SET verified_at = NOW() WHERE email_normalized = $1`, [normalizedEmail]);
    }
  } catch {
    // Simulated store fallback
  }
  await db.query(`DELETE FROM identity.verification_tokens WHERE id = $1`, [record.id]);

  return {
    status: 200,
    body: {
      success: true,
      message: 'Email verified successfully! You can continue to your CoGether dashboard.'
    }
  };
}

router.post('/verify-email', async (req, res) => {
  try {
    if (!(await checkRateLimit(`verify_email:${getClientIp(req)}`, 20, 600))) {
      return res.status(429).json({ success: false, error: 'RATE_LIMITED', message: 'Too many verification attempts. Please wait.' });
    }
    const { email, token } = req.body || {};
    const outcome = await verifyEmailTokenHandler(email, token);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    logger.error('Verify email failed', { error: err.message });
    return res.status(500).json({ success: false, error: 'VERIFY_FAILED', message: 'Unable to verify email.' });
  }
});

router.get('/verify-email', async (req, res) => {
  try {
    const outcome = await verifyEmailTokenHandler(req.query?.email, req.query?.token);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    logger.error('GET verify email failed', { error: err.message });
    return res.status(500).json({ success: false, error: 'VERIFY_FAILED', message: 'Unable to verify email.' });
  }
});

router.post('/resend-verification', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const { email: bodyEmail } = req.body || {};

    let targetEmail = normalizeEmailAddress(bodyEmail);
    if (!targetEmail) {
      const authHeader = req.headers?.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : extractCookie(req, 'cogether_access');
      const verified = token ? verifyToken(token) : null;
      const decoded = verified?.valid ? verified.claims : null;
      if (decoded?.email) targetEmail = normalizeEmailAddress(decoded.email);
    }

    if (!targetEmail || !isValidEmailFormat(targetEmail)) {
      return res.status(400).json({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'A valid email address is required to resend verification.'
      });
    }

    if (!(await checkRateLimit(`resend_verify:${ip}:${accountKey(targetEmail)}`, 3, 600))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Please wait a few minutes before requesting another verification email.'
      });
    }

    const user = await findUserByEmail(targetEmail);
    if (!user) {
      return res.json({
        success: true,
        message: 'If your account exists and is unverified, a verification link has been sent.'
      });
    }

    if (user.is_verified) {
      // Generic response: do not confirm account/verification state to
      // an unauthenticated caller (enumeration).
      return res.json({
        success: true,
        message: 'If your account exists and is unverified, a verification link has been sent.'
      });
    }

    const verifyTokenValue = await issueActionToken(targetEmail, 'EMAIL_VERIFY', '24 hours');

    const verifyUrl = `${FRONTEND_URL}/verify-email?token=${encodeURIComponent(verifyTokenValue)}&email=${encodeURIComponent(targetEmail)}`;
    const delivery = await sendVerificationLinkEmail({
      to: targetEmail,
      verifyUrl,
      name: user.display_name || user.name
    });

    if (!delivery.success) {
      return res.status(503).json({
        success: false,
        error: 'EMAIL_PROVIDER_UNCONFIGURED',
        message: 'Email delivery failed because RESEND_API_KEY or SMTP credentials are not configured on the backend.'
      });
    }

    return res.json({
      success: true,
      message: 'Verification email sent! Please check your inbox and spam folder.'
    });
  } catch (err) {
    logger.error('Resend verification error', { error: err.message });
    return res.status(500).json({ success: false, error: 'RESEND_FAILED', message: 'Unable to resend verification email.' });
  }
});

// ── 3. LOGIN ──────────────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    // Allow explicit callers requesting strict OTP challenge flow to delegate to server.js handler
    if (req.body?.requireOtpChallenge === true) {
      return next();
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`login:${ip}`, 25, 60))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Too many sign-in attempts. Please wait a minute and try again.'
      });
    }

    const { email, password, rememberMe, directLogin } = req.body || {};
    const normalizedEmail = normalizeEmailAddress(email);
    if (normalizedEmail && !(await checkRateLimit(`login:acct:${accountKey(normalizedEmail)}`, 30, 600))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Too many sign-in attempts. Please wait and try again.'
      });
    }

    if (!normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Email and password are required.'
      });
    }

    const user = await findUserByEmail(normalizedEmail);
    // Preserve strict OTP challenge contract for CI/userService OTP-registered accounts when directLogin/rememberMe isn't requested
    if (!directLogin && rememberMe === undefined && user && user.name == null) {
      return next();
    }
    if (!user || !user.password_hash) {
      // Dummy Argon2 verify: unknown/no-password accounts must cost the
      // same time as a wrong password (timing enumeration defence).
      await dummyVerifyPassword(password);
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.'
      });
    }

    const passwordValid = await verifyPassword(password, user.password_hash);
    if (!passwordValid) {
      const nextAttempts = (user.failed_login_attempts || 0) + 1;
      await db.query(
        `UPDATE identity.users SET failed_login_attempts = failed_login_attempts + 1, updated_at = NOW() WHERE email = $1`,
        [normalizedEmail]
      );
      if (nextAttempts >= 5) {
        const lockDate = new Date(Date.now() + 15 * 60 * 1000);
        await db.query(
          `UPDATE identity.users SET lock_until = $1, updated_at = NOW() WHERE email = $2`,
          [lockDate, normalizedEmail]
        );
      }
      return res.status(401).json({
        success: false,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.'
      });
    }

    // Lock state revealed only after password proof (existence oracle
    // otherwise).
    const activeLock = user.lock_until || user.lockout_until;
    if (activeLock && new Date(activeLock) > new Date()) {
      return res.status(423).json({
        success: false,
        error: 'ACCOUNT_LOCKED',
        message: 'Account temporarily locked due to repeated failed attempts. Try again in 15 minutes.'
      });
    }

    try {
      await db.query(
        `UPDATE identity.users SET failed_login_attempts = 0, lock_until = NULL, lockout_until = NULL, last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [user.id]
      );
    } catch {
      await db.query(
        `UPDATE identity.users SET failed_login_attempts = 0, lock_until = NULL, last_login_at = NOW(), updated_at = NOW() WHERE email = $1`,
        [normalizedEmail]
      );
    }
    user.failed_login_attempts = 0;
    user.lock_until = null;
    user.lockout_until = null;

    if (user.mfa_enabled) {
      const mfaTicket = signToken({
        sub: user.id,
        email: normalizedEmail,
        type: 'mfa_challenge',
        emailVerified: Boolean(user.is_verified)
      }, { expiresInSeconds: 300 });
      return res.status(200).json({
        success: true,
        mfaRequired: true,
        mfaTicket,
        message: 'Two-factor authentication code required.'
      });
    }

    if (!user.email) user.email = normalizedEmail;
    const fullContext = await ensureAndLoadFullContext(user);

    // Session-fixation defence: any refresh session presented with the
    // login request is revoked; the authenticated session is always a
    // freshly minted one.
    const presentedRefresh = req.body?.refreshToken || extractCookie(req, 'cogether_refresh');
    if (presentedRefresh) await revokeSession(presentedRefresh).catch(() => {});

    const session = await createSession(user.id, {
      userAgent: req.headers?.['user-agent'],
      ipAddress: ip
    });

    const accessToken = signToken({
      userId: user.id,
      email: normalizedEmail,
      role: user.role || 'USER',
      isVerified: Boolean(user.is_verified)
    });

    const refreshMaxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    res.cookie('cogether_access', accessToken, getAuthCookieOptions(15 * 60 * 1000));
    res.cookie('cogether_refresh', session.refreshToken, getAuthCookieOptions(refreshMaxAgeMs));

    return res.status(200).json({
      success: true,
      user: fullContext.user,
      profile: fullContext.profile,
      preferences: fullContext.preferences,
      entitlement: fullContext.entitlement,
      onboardingCompleted: fullContext.onboardingCompleted,
      accessToken,
      refreshToken: session.refreshToken
    });
  } catch (err) {
    logger.error('Login error', { error: err.message });
    return res.status(500).json({
      success: false,
      error: 'LOGIN_FAILED',
      message: 'Unable to sign in right now. Please try again.'
    });
  }
});

// ── 4. REFRESH TOKEN ROTATION ─────────────────────────────────────────────
router.post('/refresh', async (req, res) => {
  try {
    // Cookie-sourced refresh (cookie-only client) must pass CSRF check;
    // a body refresh token is itself proof of possession.
    if (!req.body?.refreshToken && rejectCookieCsrf(req, res)) return;
    const incomingToken = req.body?.refreshToken || extractCookie(req, 'cogether_refresh');
    if (!incomingToken) {
      return res.status(401).json({
        success: false,
        error: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh token missing.'
      });
    }

    const rotation = await validateAndRotateSession(incomingToken, {
      userAgent: req.headers?.['user-agent'],
      ipAddress: getClientIp(req)
    });

    if (!rotation || !rotation.valid) {
      return res.status(401).json({
        success: false,
        error: rotation?.error || 'INVALID_REFRESH_TOKEN',
        message: rotation?.message || 'Session expired or invalid. Please log in again.'
      });
    }

    const userRes = await db.query(`SELECT * FROM identity.users WHERE id = $1 LIMIT 1`, [rotation.userId]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'Account no longer exists.'
      });
    }

    const user = userRes.rows[0];
    const fullContext = await ensureAndLoadFullContext(user);

    const accessToken = signToken({
      userId: user.id,
      email: user.email,
      role: user.role || 'USER',
      isVerified: Boolean(user.is_verified)
    });

    res.cookie('cogether_access', accessToken, getAuthCookieOptions(15 * 60 * 1000));
    res.cookie('cogether_refresh', rotation.newRefreshToken, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));

    return res.json({
      success: true,
      accessToken,
      refreshToken: rotation.newRefreshToken,
      user: fullContext.user,
      profile: fullContext.profile,
      preferences: fullContext.preferences,
      entitlement: fullContext.entitlement,
      onboardingCompleted: fullContext.onboardingCompleted
    });
  } catch (err) {
    logger.error('Session refresh failed', { error: err.message });
    return res.status(401).json({
      success: false,
      error: 'REFRESH_FAILED',
      message: 'Session refresh failed.'
    });
  }
});

// ── 5. LOGOUT ─────────────────────────────────────────────────────────────
router.post('/logout', async (req, res) => {
  try {
    if (!req.body?.refreshToken && rejectCookieCsrf(req, res)) return;
    const refreshToken = req.body?.refreshToken || extractCookie(req, 'cogether_refresh');
    if (refreshToken) {
      await revokeSession(refreshToken).catch(() => {});
    }

    const clearOpts = getAuthCookieOptions();
    delete clearOpts.maxAge;
    res.clearCookie('cogether_access', clearOpts);
    res.clearCookie('cogether_refresh', clearOpts);

    return res.json({
      success: true,
      message: 'Logged out successfully.'
    });
  } catch (err) {
    logger.error('Logout error', { error: err.message });
    return res.status(500).json({ success: false, error: 'LOGOUT_FAILED', message: 'Failed to sign out.' });
  }
});

// ── 6. FORGOT & RESET PASSWORD ────────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`forgot:${ip}`, 8, 300))) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMITED',
        message: 'Too many reset requests. Please wait a few minutes.'
      });
    }

    const normalizedEmail = normalizeEmailAddress(req.body?.email);
    const genericMsg = 'If an account with that email exists, password reset instructions have been dispatched.';
    if (normalizedEmail && !(await checkRateLimit(`forgot:acct:${accountKey(normalizedEmail)}`, 3, 3600))) {
      return res.json({ success: true, message: genericMsg });
    }

    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.json({ success: true, message: genericMsg });
    }

    const user = await findUserByEmail(normalizedEmail);
    if (user) {
      const resetToken = await issueActionToken(normalizedEmail, 'PASSWORD_RESET', '1 hour');

      const resetUrl = `${FRONTEND_URL}/reset-password?token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(normalizedEmail)}`;
      await sendPasswordResetLinkEmail({
        to: normalizedEmail,
        resetUrl,
        name: user.display_name || user.name
      });

      if (isDevLikeEnv()) {
        logger.info(`[Auth] Password reset link generated: ${resetUrl}`);
        console.log(`\n=======================================================`);
        console.log(`🔑 [PASSWORD RESET URL] To: ${normalizedEmail}`);
        console.log(`👉 Link: ${resetUrl}`);
        console.log(`=======================================================\n`);
      }
    }

    return res.json({ success: true, message: genericMsg });
  } catch (err) {
    logger.error('Forgot password failed', { error: err.message });
    return res.status(500).json({ success: false, error: 'FORGOT_PASSWORD_FAILED', message: 'Unable to process reset request.' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    if (!(await checkRateLimit(`reset_pw:${getClientIp(req)}`, 20, 600))) {
      return res.status(429).json({ success: false, error: 'RATE_LIMITED', message: 'Too many reset attempts. Please wait.' });
    }
    const { email, token, password, newPassword } = req.body || {};
    const normalizedEmail = normalizeEmailAddress(email);
    const finalPassword = password || newPassword;
    const rawToken = String(token || '').trim();

    if (!normalizedEmail || !rawToken || !finalPassword) {
      return res.status(400).json({
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Email, reset token, and new password are required.'
      });
    }

    const pwCheck = validateStrongPassword(finalPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({
        success: false,
        error: 'WEAK_PASSWORD',
        message: pwCheck.message
      });
    }

    const tokenRes = await db.query(
      `SELECT * FROM identity.verification_tokens
       WHERE identifier = $1 AND token = $2 AND type = 'PASSWORD_RESET'
       LIMIT 1`,
      [normalizedEmail, hashActionToken(rawToken)]
    );

    if (tokenRes.rows.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Invalid or already used password reset link.'
      });
    }

    const tokenRecord = tokenRes.rows[0];
    if (tokenRecord.expires_at && new Date(tokenRecord.expires_at) <= new Date()) {
      await db.query(`DELETE FROM identity.verification_tokens WHERE id = $1`, [tokenRecord.id]).catch(() => {});
      return res.status(400).json({
        success: false,
        error: 'TOKEN_EXPIRED',
        message: 'This password reset link has expired. Please request a new one.'
      });
    }

    const newHash = await hashPassword(finalPassword);
    let updatedRes;
    try {
      updatedRes = await db.query(
        `UPDATE identity.users
         SET password_hash = $1, failed_login_attempts = 0, lock_until = NULL, lockout_until = NULL, updated_at = NOW()
         WHERE email = $2
         RETURNING id`,
        [newHash, normalizedEmail]
      );
    } catch {
      updatedRes = await db.query(
        `UPDATE identity.users
         SET password_hash = $1, failed_login_attempts = 0, lock_until = NULL, updated_at = NOW()
         WHERE email = $2
         RETURNING id`,
        [newHash, normalizedEmail]
      );
    }

    await db.query(`DELETE FROM identity.verification_tokens WHERE id = $1`, [tokenRecord.id]);
    await db.query(
      `DELETE FROM identity.verification_tokens WHERE identifier = $1 AND type = $2`,
      [normalizedEmail, 'PASSWORD_RESET']
    ).catch(() => {});
    if (updatedRes.rows[0]?.id) {
      await revokeAllUserSessions(updatedRes.rows[0].id).catch(() => {});
    }

    return res.json({
      success: true,
      message: 'Your password has been updated. Please sign in with your new password.'
    });
  } catch (err) {
    logger.error('Reset password error', { error: err.message });
    return res.status(500).json({ success: false, error: 'RESET_PASSWORD_FAILED', message: 'Failed to reset password.' });
  }
});

// ── 7. AUTHENTICATED USER PROFILE & ONBOARDING ────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
  try {
    // Guest tokens use gst_* identifiers rather than identity.users UUID rows
    if (req.user.isGuest || String(req.user.id || '').startsWith('gst_')) {
      const guestCheck = await validateGuestSession(req.user.id);
      if (!guestCheck.valid && guestCheck.error === 'GUEST_SESSION_EXPIRED') {
        return res.status(401).json({
          success: false,
          error: 'GUEST_SESSION_EXPIRED',
          message: 'Your 5-minute guest session has ended. Please register or log in to continue.'
        });
      }
      return res.json({
        success: true,
        user: {
          id: req.user.id,
          sub: req.user.sub || req.user.id,
          displayName: guestCheck.valid ? guestCheck.displayName : (req.user.displayName || 'Guest'),
          isGuest: true,
          tier: req.user.tier || 'FREE',
          guestExpiresAt: guestCheck.expiresAt || req.user.guestExpiresAt || null,
          permissions: req.user.permissions || []
        },
        claims: req.user,
        profile: null,
        entitlement: { tier: req.user.tier || 'FREE', planCode: 'free' },
        onboardingCompleted: false
      });
    }

    const userRes = await db.query(`SELECT * FROM identity.users WHERE id = $1 LIMIT 1`, [req.user.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'USER_NOT_FOUND',
        message: 'User account not found.'
      });
    }

    const fullContext = await ensureAndLoadFullContext(userRes.rows[0]);
    return res.json({
      success: true,
      user: fullContext.user,
      profile: fullContext.profile,
      preferences: fullContext.preferences,
      entitlement: fullContext.entitlement,
      onboardingCompleted: fullContext.onboardingCompleted
    });
  } catch (err) {
    logger.error('GET /me error', { error: err.message });
    return res.status(500).json({ success: false, error: 'PROFILE_FETCH_FAILED', message: 'Failed to load profile.' });
  }
});

router.post('/onboarding', requireAuth, async (req, res) => {
  try {
    const { username, displayName, avatarUrl, avatarConfig, primaryInterest } = req.body || {};
    const userId = req.user.id;

    let normalizedHandle = null;
    if (username) {
      const check = profileService.validateUsername(username);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          error: 'INVALID_USERNAME',
          message: check.message || 'Username must be 3-20 alphanumeric/underscore characters.'
        });
      }
      normalizedHandle = check.normalized;
      const available = await profileService.isUsernameAvailable(normalizedHandle, userId);
      if (!available) {
        return res.status(409).json({
          success: false,
          error: 'USERNAME_TAKEN',
          message: `@${normalizedHandle} is already taken. Try another handle.`
        });
      }
    }

    const updatedProfile = await profileService.updateProfile(userId, {
      ...(normalizedHandle ? { username: normalizedHandle } : {}),
      ...(displayName ? { displayName: String(displayName).trim().slice(0, 60) } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      ...(avatarConfig ? { avatarConfig } : {})
    });

    const cleanInterest = primaryInterest ? String(primaryInterest).trim().slice(0, 64) : null;
    try {
      await db.query(
        `UPDATE identity.users
         SET onboarding_completed = TRUE,
             onboarding_interest = COALESCE($1, onboarding_interest),
             display_name = COALESCE($2, display_name),
             updated_at = NOW()
         WHERE id = $3`,
        [cleanInterest, displayName ? String(displayName).trim().slice(0, 60) : null, userId]
      );
      if (cleanInterest) {
        await db.query(
          `UPDATE identity.profiles SET primary_interest = $1, updated_at = NOW() WHERE user_id = $2`,
          [cleanInterest, userId]
        ).catch(() => {});
      }
    } catch (colErr) {
      // Fallback if 018 migration columns aren't created yet
      logger.debug('Onboarding column update fallback', { error: colErr.message });
    }

    const userRes = await db.query(`SELECT * FROM identity.users WHERE id = $1 LIMIT 1`, [userId]);
    const userObj = userRes.rows[0] ? sanitizeUser(userRes.rows[0]) : { id: userId, email: req.user.email, role: req.user.role };
    userObj.onboardingCompleted = true;

    return res.json({
      success: true,
      user: userObj,
      profile: {
        ...updatedProfile,
        primaryInterest: cleanInterest || updatedProfile?.primaryInterest || null
      },
      onboardingCompleted: true
    });
  } catch (err) {
    logger.error('Onboarding update error', { error: err.message });
    return res.status(500).json({ success: false, error: 'ONBOARDING_FAILED', message: 'Could not save onboarding preferences.' });
  }
});

// ── 8. DELETE ACCOUNT ─────────────────────────────────────────────────────
router.delete('/account', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    // Reauthentication required: a stolen access token alone must not be
    // able to permanently delete the account.
    const userRow = (await db.query(
      'SELECT password_hash FROM identity.users WHERE id = $1 LIMIT 1', [userId]
    )).rows[0];
    if (!userRow) return res.status(404).json({ success: false, error: 'USER_NOT_FOUND' });
    if (userRow.password_hash) {
      const password = req.body?.password;
      if (!password || !(await verifyPassword(password, userRow.password_hash))) {
        return res.status(401).json({
          success: false,
          error: 'REAUTHENTICATION_REQUIRED',
          message: 'Enter your current password to delete your account.'
        });
      }
    } else if (req.body?.confirmation !== 'DELETE') {
      return res.status(401).json({
        success: false,
        error: 'REAUTHENTICATION_REQUIRED',
        message: 'Type DELETE to confirm account deletion.'
      });
    }
    await revokeAllUserSessions(userId).catch(() => {});
    await db.query(`DELETE FROM identity.users WHERE id = $1`, [userId]);

    const clearOpts = getAuthCookieOptions();
    delete clearOpts.maxAge;
    res.clearCookie('cogether_access', clearOpts);
    res.clearCookie('cogether_refresh', clearOpts);

    logger.info(`[Auth] Account permanently deleted for user: ${userId}`);
    return res.json({
      success: true,
      message: 'Your account and all associated data have been permanently deleted.'
    });
  } catch (err) {
    logger.error('Delete account failed', { error: err.message });
    return res.status(500).json({
      success: false,
      error: 'DELETE_ACCOUNT_FAILED',
      message: 'Failed to permanently delete account.'
    });
  }
});

module.exports = { authRouter: router, requireAuth, isCookieCsrfSafe };
