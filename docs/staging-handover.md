# CoGether Staging Handover (prepared, not deployed)

Update 2026-12-19 (Sprint 4 P0): production API is DOWN — `api.cogether.tech`
still CNAMEs to a deleted ALB, so live sign-in/sign-up/guest/chat fail.
Fix path is the one-command bootstrap below: bring the stack up on the
existing Lightsail instance in staging mode first, verify, then either
re-run in production mode or point `api.cogether.tech` at the instance.
Until then the frontend shows a maintenance banner ("CoGether servers are
being upgraded — sign-in and chat are temporarily unavailable. Games
preview still works") with a Retry button, centralised in
`client/src/config/api.js` (health probe on production hosts + 5xx/network
handling in `parseApiResponse`/`formatNetworkError`).

## Bootstrap: one command on the instance (Sprint 4)

`scripts/bootstrap-lightsail.sh` is idempotent and budget-guarded
(`COG_BUDGET_ACK=10usd-cap`, creates no AWS resources). On a fresh Ubuntu
24.04 instance it installs Docker + compose plugin, clones/pulls the repo,
generates app secrets on-instance with openssl (JWT/OTP/MFA/COOKIE/COTURN —
never printed), prompts with hidden input ONLY for external values, writes
`infra/staging/.env` (chmod 600, verified gitignored), runs
`verify-staging-config.js --connect` inside the built server image,
`docker compose up -d`, and polls `/health/ready` (container-local, then
public HTTPS) with a log tail on failure. Re-running reuses existing `.env`
values and only prompts for gaps. Later redeploys: `deploy-lightsail.sh`.

```bash
# On the Lightsail instance (SSH from the Lightsail console), staging first:
git clone https://github.com/Jeevan-88/CoGether.git ~/CoGether
cd ~/CoGether
scripts/bootstrap-lightsail.sh --dry-run                 # plan only, no prompts
COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh  # staging mode
# After staging is verified, production mode (api.cogether.tech):
COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh --mode production
```

Modes: staging = `api-staging.cogether.tech` + `turn-staging.cogether.tech`,
`NODE_ENV=staging`, CORS `https://staging.cogether.tech`; production =
`api.cogether.tech` + `turn.cogether.tech`, `NODE_ENV=production`, CORS
`https://www.cogether.tech,https://cogether.tech`. Overrides:
`--api-domain`, `--turn-domain`, or `API_DOMAIN`/`TURN_DOMAIN` env vars
(`API_DOMAIN=api.cogether.tech` implies production).

What Jeevan pastes interactively ON the instance (names only — never in
chat/git; secret prompts are hidden): `DATABASE_URL` (Supabase),
`REDIS_URL` (Upstash), `RESEND_API_KEY`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS` (default `cogether.co@gmail.com`),
`FROM_EMAIL` (default `CoGether <auth@cogether.tech>`), and optionally the
R2 group `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`R2_BUCKET` (default `cogether-stage-assets`), `R2_PUBLIC_BASE_URL`
(Enter skips R2 entirely). Everything else is derived or generated.

Order of operations for the production cutover:

1. Free accounts ready first: Supabase (Mumbai), Upstash (Mumbai), Resend
   (domain SPF/DKIM verified), Google OAuth client. Have the values above
   open in their consoles before SSHing in.
2. Lightsail firewall: 80/443 TCP, 443 UDP, 3478 TCP+UDP, 49152-49200 UDP;
   restrict SSH (22) to Jeevan's IP.
3. DNS staging: `api-staging` A → `52.66.179.241`, `turn-staging` A →
   `52.66.179.241`. (Caddy needs DNS resolving to the instance to issue
   HTTPS certificates.)
4. Run bootstrap in staging mode; fix any verifier FAIL; confirm
   `https://api-staging.cogether.tech/health/ready`, then smoke test
   sign-up → email OTP → sign-in → guest → room/chat against staging
   (Google redirect URI `https://api-staging.cogether.tech/api/v1/auth/google/callback`
   must be registered in Google Cloud Console).
5. Production: register redirect URI
   `https://api.cogether.tech/api/v1/auth/google/callback`, re-run bootstrap
   with `--mode production` (same external values are reused from `.env`;
   app secrets are NOT regenerated), then change DNS:
   `api.cogether.tech` — delete the dead ALB CNAME, add A → `52.66.179.241`;
   `turn.cogether.tech` A → `52.66.179.241`. Lower the TTL beforehand if the
   registrar allows, so rollback is fast.
6. Verify `https://api.cogether.tech/health/ready`, live sign-in/guest/chat,
   and that the maintenance banner is gone. Rollback = restore the previous
   DNS record (or point it back) and/or
   `docker compose -f infra/staging/docker-compose.staging.yml --env-file infra/staging/.env down`;
   kill switch for cost = stop the instance in the Lightsail console.

Update 2026-12-19: Lightsail `cogether-stage` (Mumbai, Micro $7/month,
static IP 52.66.179.241) exists; no app deployed, no DNS changed yet.
Deploy bundle: `scripts/deploy-lightsail.sh` (budget-guarded, idempotent,
`--dry-run` preview) + `infra/staging/README.md`. Still pending before
deploy: open TURN firewall ports (3478 TCP+UDP, 49152-49200 UDP) and
restrict SSH from any-address to Jeevan's IP; DNS for api-staging/
turn-staging; free-tier Postgres/Redis/Resend/Google setup with secrets
entered only into `infra/staging/.env` on the instance.

Budget rule from Jeevan: **maximum $10/month total for server + database**,
lowest cost with best performance, free tiers preferred, no surprise bills.
Nothing here has been deployed; account creation, spending, and credential
entry need Jeevan's explicit approval and secure entry (never chat, never git).

## Recommended architecture (single instance + free tiers)

```
Users (India-first)
  │
  ├─ staging.cogether.tech ── Vercel (existing, free) ── React SPA
  │     VITE_API_URL / VITE_SIGNALING_URL → https://api-staging.cogether.tech
  │
  ├─ assets.cogether.tech ── Cloudflare R2 (free tier, zero egress)
  │     288 MB public assets move here over time (games 108 MB, coshop 84 MB,
  │     auth video 30 MB, models/mediapipe 24 MB) so the instance and Vercel
  │     never pay asset egress.
  │
  └─ api-staging.cogether.tech ── ONE small instance, Mumbai region
        Docker Compose (infra/staging/docker-compose.staging.yml):
          Caddy (HTTPS, only ingress) → Node API + Socket.IO (1 instance:
          rooms are in-memory, so exactly one server process)
          coturn (host network, UDP/TCP 3478 + relay 49152-49200,
                  quota + bandwidth caps as cost guards)
        PostgreSQL → Supabase Free (Mumbai, 500 MB) or Neon Free (Singapore, 1 GB) [database: $0]
        Redis      → Upstash Free (Mumbai if entitled, TLS) [cache: $0]
        (All-in-one alternative: compose profile `local-db` runs Postgres+
         Redis on the instance, but that needs 2 GB RAM and breaks the cap
         on Lightsail, so it is not the recommended staging mode.)
        turn-staging.cogether.tech → same instance static IP
```

Why one instance: managed database + managed Redis + load balancer + NAT
gateway each cost more than the whole budget allows. One Mumbai instance
keeps API and TURN in Mumbai (lowest latency to Indian users) while
DB/Redis ride free tiers in Singapore, and the included transfer allowance covers
signaling + capped TURN relay. Frontend and assets stay on free CDNs, which
is where most bytes and perceived performance come from.

## Cost guards (design against surprise bills)

- **No NAT Gateway, no ALB/NLB, no ElastiCache, no RDS** at this budget.
- **AWS Budgets**: create a $10/month budget with alerts at 50% / 80% / 100%
  and a forecast alert, email to Jeevan, before creating any resource.
  Also enable billing alerts + Cost Explorer daily check for the first week.
- **Kill switch**: if an alert fires — stop the instance (Lightsail/EC2
  console), remove DNS for `api-staging`/`turn-staging`, rotate any key that
  could be abused. Staging data is disposable by design.
- **TURN egress**: coturn `--total-quota`, `--user-quota`, `--bps-capacity`
  are set in compose; relay only happens when peer-to-peer fails.
- **Assets**: R2 zero-egress; never serve the 288 MB bundle from the instance.
- **Logs**: container log rotation capped (10 MB × 3); no CloudWatch log
  ingestion, no per-metric alarms beyond Budgets.
- **Snapshots/backups**: keep at most 2 instance snapshots (billed per GB);
  nightly `pg_dump` to R2 free tier instead of paid backup services.
- **Free-tier expiry**: calendar reminder before any 12-month free tier ends;
  the recommended stack does not depend on expiring free tiers for the server.
- **Domain**: use existing `cogether.tech` subdomains — no new domain cost.
  DNS at existing registrar/Cloudflare free; Route 53 hosted zone is a
  recurring cost and is not needed.

## Environment checklist (names only)

See `infra/staging/.env.staging.example`. Groups: domains
(`API_DOMAIN`, `TURN_DOMAIN`, `TURN_EXTERNAL_IP`, `CLIENT_URL`,
`FRONTEND_URL`, `CORS_ORIGIN`), database/Redis passwords, auth secrets
(`JWT_SECRET`, `OTP_HMAC_KEY`, `MFA_ENCRYPTION_KEY` exactly 32 bytes,
`COOKIE_SECRET`, `ADMIN_EMAILS`), email (`EMAIL_PROVIDER=resend`,
`FROM_EMAIL`, `RESEND_API_KEY`), Google (`GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`), TURN (`COTURN_URLS`,
`COTURN_SECRET`), optional R2 (`R2_*`) and Razorpay **test** keys.
Frontend public values only: `VITE_API_URL`, `VITE_SIGNALING_URL`.

Verify before first boot and after every change (prints no values):

```bash
node scripts/verify-staging-config.js --env-file infra/staging/.env --connect
```

## Deploy sequence (once Jeevan approves the provider + spend)

1. Create the $10 AWS Budget + alerts FIRST (or provider equivalent).
2. Create the Mumbai instance + static IP; open only 80/443 TCP, 443 UDP,
   3478 UDP/TCP, 49152-49200 UDP. SSH restricted to Jeevan's IP.
3. DNS: `api-staging` and `turn-staging` A records → static IP;
   `staging` → Vercel staging project. (Do not touch production records.)
4. Install Docker + compose plugin; clone repo; create
   `infra/staging/.env` on the instance with fresh secrets generated there.
5. Run the config verifier with `--connect`; fix every FAIL.
6. `docker compose -f infra/staging/docker-compose.staging.yml --env-file infra/staging/.env up -d --build`
   Migrations run before traffic is accepted; failure is fatal in staging.
7. Seed only if needed (`SEED_*` env, one-off, then remove the values).
8. Vercel staging project env: `VITE_API_URL`/`VITE_SIGNALING_URL` →
   `https://api-staging.cogether.tech`; redeploy; confirm no production API calls.
9. Google Cloud Console: add staging redirect URI exactly as in `.env`.
10. Resend: verify domain (SPF/DKIM DNS), create API key, store in `.env`.
11. Run the verification checklist below together; then snapshot the instance.

## Rollback & backups

- App rollback: `git checkout <previous>` on instance + compose rebuild;
  migrations are forward-only, so snapshot/`pg_dump` BEFORE deploying schema
  changes and restore the dump if rollback crosses a migration.
- Nightly `pg_dump` (compressed) to R2 with 7-day retention; monthly restore
  drill into a throwaway database and record the result.
- Redis is ephemeral (presence/rate limits): no backup needed.
- Instance snapshot before major changes only; delete old snapshots (cost).

## Verification checklist (run together once staging exists)

- [ ] `GET /health/ready` shows postgresql + redis connected; `/health/live` 200
- [ ] Config verifier `--connect` passes with zero FAIL
- [ ] Signup → email verification arrives (Resend) → login → logout
- [ ] Google sign-in (incl. MFA-enabled account is challenged)
- [ ] MFA enroll/verify/disable; password reset email; account deletion reauth
- [ ] Two devices, different networks: room join, WebRTC connects (check
      `chrome://webrtc-internals` shows relay candidate when P2P is blocked)
- [ ] CoPlay room + score sync, CoWatch sync play/pause/seek, CoShop browse,
      CoStudy load — smoke level, honest catalog counts
- [ ] Security headers on staging frontend + API; CORS rejects foreign origin
- [ ] Admin endpoints reject non-admin; rate limits trigger under burst
- [ ] Backup taken and restore drill verified
- [ ] Budget alert test received; cost dashboard shows expected run-rate ≤ $10
- [ ] Production (`cogether.tech`) untouched throughout

## Legacy AWS Secrets Manager inventory (2026-12-19, names/purposes only — no values)

Hyderabad (ap-south-2) leftovers from the deleted cogether-stage stack. Secret values were
intentionally never retrieved or copied; staging uses freshly generated equivalents.

- `cogether/stage/r2` — Cloudflare R2 storage credentials (external to AWS, may still be
  valid). Keep until new R2 access keys are issued and applied to staging, then delete
  this secret without asking Jeevan again (authorized 2026-12-19).
- `cogether/stage/app` — "Staging application configuration for Redis and authentication."
  Points at the deleted ElastiCache; generate fresh Redis/auth values for new staging.
- `rds!db-64711d1e-...` — RDS-managed master credentials for the deleted
  cogether-stage-db cluster; orphaned, nothing to capture.
- VPC endpoint `cogether-prod-vpce-s3` (S3 Gateway, free) in cogether-prod-vpc remains;
  the 3 ElastiCache interface endpoints auto-cleaned after cache deletion.
