# CoGether staging on Lightsail (cogether-stage)

Single-instance staging: Caddy (HTTPS) → Node API + Socket.IO, coturn for
WebRTC TURN, PostgreSQL on a free tier (Supabase Mumbai / Neon Singapore),
Redis on Upstash free tier, frontend on Vercel. Full rationale, cost guards,
rollback and the verification checklist live in `docs/staging-handover.md`.

- Instance: `cogether-stage`, Mumbai (ap-south-1a), Ubuntu 24.04,
  Lightsail Micro $7/month, static IP `52.66.179.241`.
- **Budget cap: $10/month total server + database.** This bundle creates no
  cloud resources; it only runs containers on the existing instance.
- Secrets live only in `infra/staging/.env` **on the instance** (chmod 600,
  gitignored). Never in git, never in chat.

## One-command bootstrap (preferred)

On a fresh instance, `scripts/bootstrap-lightsail.sh` does the whole setup
below (Docker install, clone/pull, on-instance secret generation, hidden
prompts for external values only, `.env` chmod 600, config verification with
`--connect`, compose up, `/health/ready` poll). Idempotent; `--dry-run`
previews without changes or prompts; `--mode production` targets
`api.cogether.tech` (CORS `https://www.cogether.tech`). Full cutover order
and DNS steps: `docs/staging-handover.md`.

```bash
git clone https://github.com/Jeevan-88/CoGether.git ~/CoGether && cd ~/CoGether
COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh            # staging
COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh --mode production
```

## One-time setup on the instance (manual equivalent)

1. Lightsail firewall: allow `80/443 TCP`, `443 UDP` (HTTP/3),
   `3478 TCP+UDP`, `49152-49200 UDP` (coturn relay). Restrict SSH (22) to
   Jeevan's IP — it must not stay open to any address.
2. DNS (existing `cogether.tech` zone; do not touch production records):
   `api-staging` A → `52.66.179.241`, `turn-staging` A → `52.66.179.241`.
   Caddy can only issue HTTPS once `api-staging` resolves to the instance.
3. Install Docker + compose plugin and Node (for the config verifier):
   `curl -fsSL https://get.docker.com | sh` then
   `sudo usermod -aG docker $USER` (re-login), plus Node 22 from NodeSource.
4. Clone the repo, then create the env file from the template and fill it
   on the instance with freshly generated secrets:
   `cp infra/staging/.env.staging.example infra/staging/.env && chmod 600 infra/staging/.env`
5. Free-tier accounts (Jeevan, secure entry): Supabase/Neon Postgres,
   Upstash Redis, Resend (verify domain SPF/DKIM), Google OAuth client with
   the exact staging redirect URI. Put their values only into `.env`.

## Deploy / redeploy (idempotent)

```bash
scripts/deploy-lightsail.sh --dry-run          # preview, changes nothing
COG_BUDGET_ACK=10usd-cap scripts/deploy-lightsail.sh --connect
```

The script refuses to run without the budget acknowledgement, a present and
untracked `.env`, a clean tracked tree, and a valid compose config. It
verifies config shape (names only, no values printed), builds/starts the
stack, and polls `https://$API_DOMAIN/health/ready` for up to 180s.
Migrations run before the server accepts traffic; a migration failure is
fatal in staging. On the 1 GB bundle, add `--setup-swap` once if image
builds run out of memory. `--local-db` (Postgres+Redis on-instance) needs
~2 GB RAM and is **not** the recommended $7 mode.

## Rollback

`git checkout <previous-commit>` on the instance and re-run the deploy
script. Migrations are forward-only: take a `pg_dump` (or snapshot) before
deploying schema changes and restore it if rollback crosses a migration.
Kill switch for cost: stop the instance in the Lightsail console and remove
the `api-staging`/`turn-staging` DNS records.
