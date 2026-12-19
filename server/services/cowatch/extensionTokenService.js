/**
 * CoWatch extension tokens (scoped, revocable, hashed at rest).
 *
 * The browser extension must never hold the user's full access token.
 * Instead an authenticated (non-guest) user mints an opaque extension
 * token here; only its SHA-256 hash is stored
 * (cowatch.extension_tokens, migration 021), it expires (default
 * 30 days, max 90), it can be revoked at any time, and it is accepted
 * ONLY by the extension-sync endpoints — never by token management or
 * any other API. The raw token is returned exactly once at creation.
 *
 * This only authorizes playback-state synchronization between each
 * viewer's own authorized player. It does not fetch, proxy, or decrypt
 * media and does not bypass DRM.
 *
 * Dependencies are injectable for tests without PostgreSQL.
 */

const crypto = require('node:crypto');

const TOKEN_PREFIX = 'cgext_';
const TOKEN_SCOPE = 'cowatch:extension-sync';
const DEFAULT_TTL_DAYS = 30;
const MAX_TTL_DAYS = 90;
const MAX_ACTIVE_TOKENS_PER_USER = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken), 'utf8').digest('hex');
}

function isExtensionToken(raw) {
  return typeof raw === 'string' && raw.startsWith(TOKEN_PREFIX) && raw.length > TOKEN_PREFIX.length + 20;
}

function createExtensionTokenService(deps = {}) {
  const now = deps.now || (() => Date.now());
  const randomBytes = deps.randomBytes || ((n) => crypto.randomBytes(n));
  const query = deps.query || (async (sql, params) => {
    // Lazy require so importing this module never opens DB connections.
    const { db } = require('../../../packages/database/client');
    return db.query(sql, params);
  });

  function publicRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      label: row.label || null,
      scope: row.scope || TOKEN_SCOPE,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      lastUsedAt: row.last_used_at || null,
      revokedAt: row.revoked_at || null
    };
  }

  async function createToken({ userId, label, ttlDays } = {}) {
    if (!userId || !UUID_RE.test(String(userId))) {
      const err = new Error('A signed-in account is required to create an extension token');
      err.statusCode = 403;
      err.code = 'ACCOUNT_REQUIRED';
      throw err;
    }
    const days = ttlDays === undefined || ttlDays === null
      ? DEFAULT_TTL_DAYS
      : Math.floor(Number(ttlDays));
    if (!Number.isFinite(days) || days < 1 || days > MAX_TTL_DAYS) {
      const err = new Error(`ttlDays must be between 1 and ${MAX_TTL_DAYS}`);
      err.statusCode = 400;
      err.code = 'INVALID_TTL';
      throw err;
    }
    const active = await query(
      `SELECT COUNT(*)::int AS count FROM cowatch.extension_tokens
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [userId]
    );
    if ((active.rows[0]?.count || 0) >= MAX_ACTIVE_TOKENS_PER_USER) {
      const err = new Error(`At most ${MAX_ACTIVE_TOKENS_PER_USER} active extension tokens; revoke one first`);
      err.statusCode = 409;
      err.code = 'TOKEN_LIMIT';
      throw err;
    }
    const rawToken = TOKEN_PREFIX + randomBytes(32).toString('base64url');
    const expiresAt = new Date(now() + days * 24 * 60 * 60 * 1000);
    const { rows } = await query(
      `INSERT INTO cowatch.extension_tokens (user_id, token_hash, label, scope, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, label, scope, created_at, expires_at, last_used_at, revoked_at`,
      [userId, hashToken(rawToken), label ? String(label).slice(0, 80) : null, TOKEN_SCOPE, expiresAt.toISOString()]
    );
    // Raw token leaves the server exactly once, in this response.
    return { token: rawToken, ...publicRow(rows[0]) };
  }

  async function listTokens(userId) {
    const { rows } = await query(
      `SELECT id, label, scope, created_at, expires_at, last_used_at, revoked_at
         FROM cowatch.extension_tokens
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 50`,
      [userId]
    );
    return rows.map(publicRow);
  }

  async function revokeToken({ userId, tokenId } = {}) {
    if (!tokenId || !UUID_RE.test(String(tokenId))) return false;
    const { rows } = await query(
      `UPDATE cowatch.extension_tokens
          SET revoked_at = NOW()
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
        RETURNING id`,
      [tokenId, userId]
    );
    return rows.length > 0;
  }

  /** Returns { userId, tokenId, scope } or null (unknown/expired/revoked). */
  async function verifyToken(rawToken) {
    if (!isExtensionToken(rawToken)) return null;
    const { rows } = await query(
      `SELECT id, user_id, scope, expires_at, revoked_at
         FROM cowatch.extension_tokens
        WHERE token_hash = $1`,
      [hashToken(rawToken)]
    );
    const row = rows[0];
    if (!row || row.revoked_at) return null;
    if (new Date(row.expires_at).getTime() <= now()) return null;
    if ((row.scope || TOKEN_SCOPE) !== TOKEN_SCOPE) return null;
    // Best-effort last-used stamp; never block sync on it.
    query(
      `UPDATE cowatch.extension_tokens SET last_used_at = NOW()
        WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '5 minutes')`,
      [row.id]
    ).catch(() => {});
    return { userId: row.user_id, tokenId: row.id, scope: row.scope || TOKEN_SCOPE };
  }

  return { createToken, listTokens, revokeToken, verifyToken };
}

const extensionTokenService = createExtensionTokenService();

module.exports = {
  TOKEN_PREFIX,
  TOKEN_SCOPE,
  DEFAULT_TTL_DAYS,
  MAX_TTL_DAYS,
  MAX_ACTIVE_TOKENS_PER_USER,
  hashToken,
  isExtensionToken,
  createExtensionTokenService,
  extensionTokenService
};
