-- Migration 023: Sprint 4 auth-gate hardening (indexes + constraints)
-- Idempotent; safe to re-run. No data changes.
--
-- Context: verification/reset tokens and login challenges are now stored
-- only as SHA-256 hashes (application layer); OTPs as HMAC hashes;
-- refresh tokens as SHA-256 hashes. These indexes back the lookup and
-- revocation paths those flows use under attack load.

CREATE INDEX IF NOT EXISTS idx_sessions_user_active
  ON identity.sessions(user_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_email_otps_active_lookup
  ON identity.email_otps(email_normalized, purpose, consumed_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_identifier_type
  ON identity.verification_tokens(identifier, type, expires_at);
CREATE INDEX IF NOT EXISTS idx_login_challenges_expiry
  ON identity.login_challenges(expires_at, consumed_at);
CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON identity.users(LOWER(email)) WHERE email IS NOT NULL;

-- Role is an allowlist, not free text (admin is granted server-side via
-- ADMIN_USER_IDS/ADMIN_EMAILS, never by client-supplied role claims).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_role_allowlist'
  ) THEN
    ALTER TABLE identity.users
      ADD CONSTRAINT chk_users_role_allowlist CHECK (role IN ('USER', 'ADMIN'));
  END IF;
END $$;

-- Handles are stored normalized; enforce it so uniqueness cannot be
-- bypassed by case variants at the DB layer.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_username_normalized_lower'
  ) THEN
    ALTER TABLE identity.profiles
      ADD CONSTRAINT chk_profiles_username_normalized_lower
      CHECK (username_normalized = LOWER(username_normalized));
  END IF;
END $$;
