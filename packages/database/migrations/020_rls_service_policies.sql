-- Migration 020: Complete RLS policy coverage for identity tables
--
-- Reality check (verified against real PostgreSQL in Phase 2): the app
-- connects as a single service role that typically also owns the tables, and
-- table owners bypass RLS unless FORCE is set. RLS here therefore does NOT
-- isolate users from the application itself; it restricts *other* database
-- roles. Making RLS a true per-user boundary would require the app to run
-- as a non-owner role and set request.jwt.claim.sub on every transaction,
-- which the current monolith does not do (auth lookups by email happen
-- before any claim exists).
--
-- What this migration does:
--  1. Adds the missing INSERT/DELETE policies on identity.users so a
--     non-owner role is not silently unable to sign users up / delete them
--     when it acts for the claim subject or as the service role.
--  2. Adds explicit service-role policies so the intended access model is
--     documented in the schema instead of relying on owner bypass alone.
-- It deliberately does NOT FORCE row security: forcing it while the app
-- connects as owner without setting claims would break authentication.

DROP POLICY IF EXISTS user_insert_own_record ON identity.users;
CREATE POLICY user_insert_own_record ON identity.users
  FOR INSERT
  WITH CHECK (
    current_user IN ('postgres', 'cogether_admin', 'cogether_user')
    OR id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
  );

DROP POLICY IF EXISTS user_delete_own_record ON identity.users;
CREATE POLICY user_delete_own_record ON identity.users
  FOR DELETE
  USING (
    current_user IN ('postgres', 'cogether_admin', 'cogether_user')
    OR id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
  );

DROP POLICY IF EXISTS users_service_access ON identity.users;
CREATE POLICY users_service_access ON identity.users
  FOR ALL
  USING (current_user IN ('postgres', 'cogether_admin', 'cogether_user'))
  WITH CHECK (current_user IN ('postgres', 'cogether_admin', 'cogether_user'));

DROP POLICY IF EXISTS sessions_service_access ON identity.sessions;
CREATE POLICY sessions_service_access ON identity.sessions
  FOR ALL
  USING (current_user IN ('postgres', 'cogether_admin', 'cogether_user'))
  WITH CHECK (current_user IN ('postgres', 'cogether_admin', 'cogether_user'));
