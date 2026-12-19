# CoGether Auth Hardening Audit — Sprint 4 P0 Gate

Date: 2026-12-19 · Scope: server auth/identity/session/OAuth/OTP/MFA,
auth security tests, client auth UX. Method: code audit "as attacker",
fixes in the same pass, bypass regression suite
(`test/auth_gate_security.test.js`, 23 tests).

**Production-approval recommendation: NOT YET 100% production-approved.**
Code-level items below are fixed and tested against the simulated dev
store, but the staging-only checks at the end (real Supabase Postgres,
Resend, Google, TLS, cookie-only flag, server.js wiring owned by the
parallel worker) have not been executed. Do not launch auth to real
users until every gate criterion in §12 is checked off with evidence.

Verdicts: `PASS` (already correct, verified) · `FIXED` (was broken,
fixed + tested) · `STAGING-ONLY` (cannot be proven locally) · `FAIL`
(known residual, must fix before production).

---

## 1. Credential stuffing / brute force — FIXED (one documented residual)

- Rate limits are now per-IP **and** per-account (account key = SHA-256
  of email, no raw PII in Redis): login 30/10 min/account + 25–30/min/IP,
  signup 5/hour/account + 15–20/min/IP, forgot 3/hour/account (generic
  response even when limited), OTP request 6/hour/account + 60 s resend
  cooldown, verify/reset endpoints 20/10 min/IP, MFA verify 10/5 min/IP.
  Limiter failure fails **closed** in production/staging.
- Progressive lockout: 5 failures → 1 min (userService) / 15 min
  (auth router), 10 → 15 min. Lock/suspension state is revealed only
  **after** correct-password proof — previously it was an
  account-existence oracle.
- Breached-password screening: local denylist (~80 common/breached
  bases, leetspeak- and trailing-digit-normalised, incl. `cogether*`)
  enforced on every password-set path via `hashPassword` +
  `validatePassword`; optional HIBP k-anonymity (`HIBP_CHECK=true`,
  5-char SHA-1 prefix only, 2.5 s timeout, **fail-open** on HIBP
  outage — documented trade-off, local denylist always applies).
- Generic errors + timing: login unknown vs wrong-password vs
  no-password-set are byte-identical (`INVALID_CREDENTIALS`) with dummy
  Argon2 verify on the unknown path (measured ~491 ms vs ~513 ms real);
  forgot-password and resend-verification are generic for
  known/unknown/verified (resend previously leaked `alreadyVerified`).
- **Residual (accepted, throttled):** signup and OTP-request still say
  "account already exists / not found" — the AuthModal UX routes on
  this (same behaviour as Google/Netflix signup), now behind
  per-IP+per-account limits. Gate criterion: add Turnstile/hCaptcha on
  signup + OTP request before public launch (§12).

## 2. Passwords — FIXED

- Argon2id m=65536, t=3, p=4 (OWASP), 128-char pre-hash DoS guard,
  min length 8 + letter+number (NIST SP 800-63B floor; length over
  composition rules beyond that). Verified by test 1.3 hash prefix.
- Show/hide toggles with `aria-pressed`, paste allowed (no paste
  blocking anywhere), `autocomplete=current/new-password`, no prefilled
  password, email persistence opt-in only (LoginPage "Remember me").
- No password logging: structured logger now redacts
  password/otp/token/secret/authorization/cookie keys at any depth and
  token-bearing URLs / Bearer / JWT shapes in free text; simulated-DB
  query logging no longer includes params.
- Reset/verification tokens: **were stored plaintext** — now SHA-256
  hashed at rest, single-use (deleted on use, siblings invalidated on
  re-issue and on reset), expiry 1 h reset / 24 h verify. Sessions
  revoked on password change **and** reset (both flows), plus login
  challenges invalidated on reset.
- Dev-only link logging tightened: verification/reset URLs were logged
  whenever `NODE_ENV !== 'production'` (i.e. also staging) — now
  development/test only. Transactional email preview (contains live
  links) is retained only in dev/test; OTP removed from email subject
  (lock-screen/inbox-preview leak); name/URL HTML-escaped in emails.

## 3. OTP — FIXED

- `crypto.randomInt` 6-digit, HMAC-SHA-256 hash bound to
  purpose+email+code, 10-min expiry, 5-attempt cap (correct code is
  dead after cap — tested), 60 s resend cooldown + 6/hour/account cap
  (fresh codes no longer reset the guessing budget indefinitely),
  constant-time compare, no OTP in logs/response/subject (prod email
  failure fails closed; dev OTP store is dev/test only).
- Purpose binding enforced at redemption: a `reset_password` /
  `email_verification` code cannot sign in via verify-otp (was
  possible for incomplete-signup paths); cross-email codes fail.
- Removed legacy salted-SHA-256 OTP fallback (not bound to
  email/purpose = cross-purpose replay). Atomic conditional consume
  (`WHERE consumed_at IS NULL RETURNING`) makes exactly-once hold
  under concurrency even without row locks.
- Login-challenge tokens (password→OTP step) now hashed at rest
  (were plaintext bearer secrets in DB).

## 4. JWT / session — FIXED, cookie-only enable is STAGING-ONLY

- Access JWT 15 min, HS256, iss/aud/type/exp/iat/nbf enforced,
  `jti` added, typeless tokens rejected, alg-confusion rejected
  (tested). MFA ticket (`type=mfa_challenge`, 5 min) and guest token
  (`type=guest`, 5 min) are rejected by `requireAuth`,
  `authenticateToken`, and `requireMember` (new).
- Refresh: 32-byte random, SHA-256 at rest, rotation on every use,
  reuse detection revokes the whole family; rotation revoke is now
  atomic-conditional (concurrent double-rotation = reuse, not two
  valid sessions). Session-fixation: refresh presented at login is
  revoked; authenticated session is always freshly minted.
- Cookies: `httpOnly`, `Secure` + `SameSite=None` in prod/staging
  (cross-subdomain www↔api), `Lax` in dev. CSRF: cookie-sourced
  mutations (refresh, logout, and now all `requireAuth` mutations
  incl. onboarding/delete) require `x-cogether-client` header or
  allowlisted Origin; Bearer requests are CSRF-safe by construction.
- **Cookie-only readiness:** client flag `VITE_AUTH_COOKIE_ONLY`
  exists (default OFF): access token memory-only, refresh only in
  HttpOnly cookie, legacy localStorage tokens purged. Server sets
  both cookies on router login/refresh; userService flows
  (OTP/Google/MFA/register) set the refresh cookie and the client
  restores via `/refresh`. Staging enable steps: (1) build client
  with `VITE_AUTH_COOKIE_ONLY=true`, (2) `FORCE_SECURE_COOKIES=true`
  behind HTTPS, (3) verify login→reload→refresh, logout, Google
  callback restore, guest flow on staging, (4) only then flip prod.
  Until then tokens also live in localStorage (XSS = session theft) —
  accepted interim risk, CSP enforcement (§9) is the compensating
  control to finish.

## 5. Google OAuth — FIXED in library, STAGING-ONLY wiring

- Authorization URL: state (32-byte), PKCE S256, nonce — all present
  (tested). Callback (server.js) validates state timing-safely and
  clears state/verifier cookies; tokens never in redirect URLs.
- ID-token verification: audience check is now **mandatory** (fails
  closed if `GOOGLE_CLIENT_ID` unset — previously skipped), issuer +
  expiry checked, Google error bodies no longer echoed to clients.
  `verifyGoogleIdToken(idToken, expectedNonce)` and
  `authenticateGoogle(..., expectedNonce)` support nonce checking.
- **Remaining wiring (server.js, parallel worker):** callback does not
  yet store the nonce in a cookie and pass it to `authenticateGoogle`.
  Gate criterion §12. Redirect URI: exact-match enforced by Google;
  config now refuses non-HTTPS / missing redirect URI in prod/staging
  when Google is configured. Real Google round-trip is staging-only.
- Account linking / pre-hijack: **critical fix.** Direct registration
  previously marked the email `verified_at=NOW()` without proof, so
  registering a victim's email then letting the victim Google-sign-in
  would link them into the attacker's account. Registration now
  creates the email unverified + sends a hashed verification link;
  Google sign-in with a verified email that matches an *unverified*
  account claims it and destroys prior password/MFA/sessions
  (tested); linking into a *verified* account unchanged; unverified
  Google email rejected; suspended accounts rejected.

## 6. Injection / XSS — FIXED

- SQL: auth paths are parameterised (`$n`) throughout; grep audit
  found no string-concatenated user input in auth SQL (token-issue
  helper interpolates only allowlisted internal constants). SQLi
  login payloads tested → generic 401. Backup script shell-string
  `pg_dump` replaced with argument-array `execFileSync`; fallback
  exporter quotes identifiers.
- Handles: `^[a-zA-Z0-9_]{3,30}$`, reserved names blocked
  (`admin`, `cogether_official`, `support_*`, … — previously
  claimable), DB unique constraint on `username_normalized` +
  `23505` → `USERNAME_ALREADY_TAKEN` conflict handling on
  create/update (race-safe), migration 023 enforces lowercase
  normalization at DB layer.
- Avatar: upload magic-bytes + 5 MB + type allowlist (existing,
  verified); filename userId sanitised (path shaping); `avatarUrl`
  now validated (https or `/uploads/...` only, no `javascript:`,
  no `data:` SVG — previously stored verbatim). Display name/bio/
  guest name control-char stripped; React output encoding at render.
- CSP: API serves `default-src 'none'; frame-ancestors 'none'`.
  Frontend CSP is **report-only** in vercel.json — enforce after
  staging report review (§12, vercel.json owned by parallel worker).

## 7. IDOR / authz — FIXED (server.js adoption list in §12)

- Profile/progress/onboarding writes bind to the token user; a
  body/query `userId` mismatch is ignored (router) or 403 (CoStudy
  progress) — tested. Admin (CoShop) is server-side allowlist
  (`ADMIN_USER_IDS`/`ADMIN_EMAILS`), guest rejected, role claim never
  trusted from client; migration 023 constrains `role IN (USER,ADMIN)`.
- Guest scope: 5-min, room/game/watch/shop-browse permissions only;
  `requireMember` middleware added; service layer rejects `gst_*`
  ids for password/MFA/profile-context even if a route forgets the
  middleware. **Adoption needed in server.js:** apply `requireMember`
  to `/me/profile`, `/me/avatar`, `/me/preferences`, invites, social
  friends/keys/messages, password/set, MFA status (some already
  check `isGuest`; defence-in-depth, §12).

## 8. Verification / MFA / reauth — FIXED

- Email verification required before: MFA enrollment, setting a first
  password (Google/OTP accounts). Password change requires current
  password; account delete requires password (or typed DELETE for
  passwordless); MFA disable requires password or current TOTP.
- TOTP: AES-256-GCM secret at rest, replay window enforced via
  persisted `last_used_timestep` (now also persisted on MFA-disable
  path), enrollment re-entry blocked while enabled, confirm/disable
  rate-limited. Recovery codes: 80-bit, HMAC-hashed, single-use with
  atomic conditional consume (concurrent reuse tested).
- MFA ticket requires `emailVerified` claim; Google and OTP flows
  both intercept MFA-enabled accounts (no bypass via alternate
  sign-in method).

## 9. Headers / CORS / TLS / secrets — FIXED with FAIL residual

- API headers: nosniff, frame DENY, referrer-policy,
  permissions-policy, CSP none/frame-ancestors none, CORP same-site,
  HSTS in prod/staging. Frontend (vercel.json): HSTS, nosniff, frame
  DENY, referrer, permissions-policy, CSP report-only.
- **FAIL residual:** API CORS allows any `*.cogether.tech` subdomain
  with credentials (server.js) — a compromised/claimed subdomain
  becomes a credentialed origin. Exact origins required
  (`https://www.cogether.tech`, `https://cogether.tech` + explicit
  `CORS_ORIGIN`). Fix is one regex in server.js (parallel worker);
  gate criterion §12.
- TLS: DB SSL auto-enabled for Supabase hosts, cert verification on
  by default (`DATABASE_SSL_REJECT_UNAUTHORIZED`), optional CA pin;
  remote Redis must be `rediss://` in prod/staging (config throws
  otherwise); Google redirect must be HTTPS in prod/staging.
- Secrets env-only; config refuses known dev-fallback secret values
  in prod/staging, enforces ≥32-byte JWT/OTP keys and exact 32-byte
  MFA key; sanitized config redacts secrets; seed has no default
  passwords (env-supplied ≥12 chars, refuses prod without explicit
  flag, never resets existing accounts — verified).
- **Rotation plan:** JWT_SECRET rotation invalidates access tokens
  (≤15 min) + MFA tickets — rotate freely, users refresh silently.
  OTP_HMAC_KEY rotation invalidates outstanding OTPs/recovery-code
  hashes — rotate only with MFA recovery-code re-issue comms, or
  accept recovery codes dying (TOTP unaffected). MFA_ENCRYPTION_KEY
  rotation requires re-encrypting `identity.user_mfa` rows (dual-key
  decrypt window) — do not rotate casually; if leaked, force MFA
  re-enrollment. DB/Redis/Resend/Google secrets: rotate at provider,
  update env, restart; refresh sessions survive DB-password rotation.

## 10. Database — STAGING-ONLY proof, code/docs FIXED

- Supabase connection: app uses **transaction pooler**
  (`aws-<region>.pooler.supabase.com:6543`, user
  `postgres.<project-ref>`, `DATABASE_SSL=true`); direct `:5432`
  only for migrations/admin. Pool max default lowered 20 → **5**
  (1 GB Lightsail; pooler multiplexes server-side), idle 30 s.
  Note: transaction pooling + `FOR UPDATE`/advisory locks are
  transaction-scoped — migrator advisory lock is session-level, so
  run migrations over the direct/session connection, not 6543.
- Migrations 001–023 (023 added this gate: auth indexes, role
  allowlist, handle-normalization check). Migrator: advisory lock,
  per-migration transaction, checksums. **Clean-DB run 001→023 not
  executed locally — no Postgres/docker on this machine.** The
  simulated store is dev/test only and fatal in staging/production;
  this gate fixed its auth semantics (revoked sessions visible for
  reuse detection, revoke-all, lockout counters, MFA tables,
  verified_at column-awareness, atomic OTP consume) so logic is
  testable, but that is not a substitute for real-PG proof (§12).
- Constraints/indexes: unique email (`identity.users.email`,
  `identity.emails.email_normalized`), unique handle, unique
  refresh-token hash, unique provider subject, OTP/session/token
  lookup indexes (+023).
- RLS: enabled on users/sessions/verification_tokens with
  service-role policies (017/020). Honest limit (documented in 020):
  app connects as one service role, likely table owner → RLS does not
  isolate users from the app itself. Non-owner role plan: create
  `cogether_app` (non-owner, no BYPASSRLS), grant DML only, set
  `request.jwt.claim.sub` per transaction where a user context
  exists, keep a separate migrator role; auth-by-email lookups need
  a narrow security-definer function. Post-launch hardening, not a
  launch blocker if DB credentials stay server-only and Supabase
  anon/service keys are never shipped to the client.
- Backup/restore: `scripts/backup-database.js` (pg_dump or Node
  exporter, SHA-256 checksum, 7-day retention; shell-injection
  fixed). Restore drill on staging is a gate criterion (§12) —
  an untested backup is not a backup. Seed idempotent
  (`ON CONFLICT DO NOTHING`), no default admin password.

## 11. UX (brand-level) — FIXED, manual a11y pass staging-only

- Visible labels on all auth fields, inline validation with
  `aria-invalid`/`aria-describedby` + focus-to-first-error
  (LoginPage), `role=alert`/`status` messaging, loading/disabled
  states, error recovery paths (forgot/reset/resend), Google + OTP +
  guest options in AuthModal (config-gated honestly), guest contrast
  labelled offline preview with no fake token, avatar picker/studio
  existing, mobile: 16 px inputs (no iOS zoom), responsive card,
  focus-visible outlines. LoginPage now handles `mfaRequired`
  instead of fake-succeeding, and links Google/OTP/guest panel.
- No prefilled password anywhere; email remembered only on explicit
  opt-in and removed when unchecked. Paste allowed incl. OTP paste.
- Remaining: full keyboard/screen-reader pass + contrast audit of
  AuthModal on real devices (staging, §12).

---

## 12. Exact gate criteria remaining before "100% production-approved"

Staging-only checks (need real infra / parallel-worker's files):

1. Real Supabase Postgres: migrations 001→023 from clean DB, then
   auth suites against real PG (lockout, OTP concurrency FOR UPDATE,
   refresh reuse, MFA, Google claim) — simulated-store results do
   not count. Confirm pooler mode/port + SSL + pool max under load
   on the 1 GB Lightsail box.
2. Resend live: verification, reset, OTP emails delivered (SPF/DKIM),
   no OTP in subject, links work, expiry/single-use verified live.
3. Google live: full OAuth round-trip on staging domain, exact
   redirect URI, state mismatch rejected, **nonce cookie stored +
   passed to `authenticateGoogle`** (server.js wiring), unverified-
   email and pre-hijack claim paths exercised.
4. server.js adoption: exact CORS origins (kill `*.cogether.tech`
   wildcard), `requireMember` on member mutations listed in §7.
5. Cookie-only flag: staging build `VITE_AUTH_COOKIE_ONLY=true` +
   `FORCE_SECURE_COOKIES=true`; login/reload/logout/Google/guest
   verified; then decide prod flip. TLS/HSTS verified on real
   domains (api + www), CSP moved report-only → enforced after
   report review.
6. Turnstile/hCaptcha on signup + OTP request (enumeration residual
   §1); HIBP_CHECK decision (enable + monitor fail-open rate).
7. Backup restore drill from a real dump into a scratch DB.
8. Manual accessibility pass (keyboard, screen reader, contrast,
   mobile) on AuthModal + auth pages.
9. Fixture updates in other suites that use breached passwords
   (`Password123!` in authentication_strict_ui_flows /
   avatar_studio_multiaccount) — now correctly rejected; change
   fixtures to strong passwords. Suites needing a live server
   (auth_production_audit 0/16, phase2c_identity 6/25, both
   `fetch failed` pre-existing) must pass against staging.

## Test evidence (this gate, simulated store)

- `test/auth_gate_security.test.js`: **23/23 PASS** (new bypass suite).
- `test/security_auth_hardening.test.js`: **22/22 PASS** (was 13/22;
  9 failures were simulated-store semantics, fixed in
  `packages/database/client.js`).
- `test/auth_end_to_end.test.js`: **12/12 PASS**.
- `test/auth_sprint4_regression.test.js`: **8/8 PASS**.
- `test/guest_session_simulation.test.js`: 5/5 ·
  `test/staging_config_verification.test.js`: 17/17 ·
  `test/costudy_seed_progress.test.js`: 10/10.
- Pre-existing environment failures (unchanged, need live server/PG):
  `auth_production_audit` 0/16, `phase2c_identity_foundation` 6/25.
- Client production build: PASS.
