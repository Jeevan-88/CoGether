-- Migration 021: CoWatch extension tokens
--
-- Scoped, revocable tokens for the CoGether Cinema Sync browser
-- extension, so the extension never holds the user's full access
-- token. Only the SHA-256 hash of each opaque token is stored; the
-- raw token is shown to the user exactly once at creation. Tokens
-- expire (enforced in server/services/cowatch/extensionTokenService.js,
-- default 30 days, max 90), can be revoked (revoked_at), and are
-- accepted only by the extension-sync endpoints (scope
-- 'cowatch:extension-sync'). Playback-state sync only: no media is
-- fetched, proxied, or decrypted, and DRM is not bypassed.

CREATE TABLE IF NOT EXISTS cowatch.extension_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  label VARCHAR(80),
  scope VARCHAR(64) NOT NULL DEFAULT 'cowatch:extension-sync',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_cowatch_extension_tokens_user
  ON cowatch.extension_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_cowatch_extension_tokens_expires
  ON cowatch.extension_tokens(expires_at) WHERE revoked_at IS NULL;

-- Row-level security, following migrations 017/020: the app connects as
-- a service role (which owns the table and therefore bypasses RLS);
-- this restricts other database roles to the claim subject's own rows.
ALTER TABLE cowatch.extension_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS extension_tokens_service_access ON cowatch.extension_tokens;
CREATE POLICY extension_tokens_service_access ON cowatch.extension_tokens
  FOR ALL
  USING (
    current_user IN ('postgres', 'cogether_admin', 'cogether_user')
    OR user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
  )
  WITH CHECK (
    current_user IN ('postgres', 'cogether_admin', 'cogether_user')
    OR user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
  );
