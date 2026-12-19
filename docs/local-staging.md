# CoGether local staging (PostgreSQL + Redis, no AWS)

One-command local stack using Docker Compose. This exact compose file could
not be executed in the Phase 2 audit VM (no Docker there); instead the same
PostgreSQL 16 + Redis combination was verified natively. Treat the compose
path as **unverified until first run on a Docker host**.

## 1. Create `.env` next to `infra/docker/docker-compose.yml`

Generate fresh throwaway values; never reuse production secrets locally.

```bash
cd infra/docker
cat > .env <<EOF
POSTGRES_USER=cogether_user
POSTGRES_PASSWORD=$(openssl rand -hex 16)
POSTGRES_DB=cogether_db
REDIS_PASSWORD=$(openssl rand -hex 16)
DATABASE_URL=postgresql://cogether_user:REPLACE_WITH_POSTGRES_PASSWORD@cogether-db:5432/cogether_db
JWT_SECRET=$(openssl rand -hex 32)
OTP_HMAC_KEY=$(openssl rand -hex 32)
MFA_ENCRYPTION_KEY=$(openssl rand -hex 16)
CORS_ORIGIN=http://localhost:5173
ADMIN_EMAILS=you@example.com
EOF
# Edit DATABASE_URL so its password matches POSTGRES_PASSWORD above.
```

## 2. Start

```bash
docker compose up --build -d
docker compose ps        # db, redis, server should become healthy
curl http://127.0.0.1:3001/health
# expect: {"database":"postgresql","redis":"redis", ...}
```

The server applies migrations (advisory-locked, checksummed) before it
starts listening, and refuses to boot in staging/production if migration
fails.

## 3. Optional seed (no default credentials exist)

```bash
SEED_ADMIN_PASSWORD='choose-a-long-password' \
SEED_USER_PASSWORD='choose-another-long-password' \
DATABASE_URL=postgresql://cogether_user:<password>@127.0.0.1:5434/cogether_db \
node packages/database/seed.js
```

Seeding refuses production/staging unless `ALLOW_PRODUCTION_SEED=true`,
never prints passwords, and never resets existing accounts.

## 4. Run the DB-backed test suites against the stack

```bash
export NODE_ENV=test LOG_LEVEL=warn
export DATABASE_URL=postgresql://cogether_user:<password>@127.0.0.1:5434/cogether_db
export REDIS_URL=redis://:<redis-password>@127.0.0.1:6380/0
export JWT_SECRET=... OTP_HMAC_KEY=... MFA_ENCRYPTION_KEY=... # same as .env
npm test
```

## Notes

- Ports bind to `127.0.0.1` only (PG 5434, Redis 6380, API 3001).
- Redis requires a password; PostgreSQL data and Redis AOF persist in
  named volumes. `docker compose down -v` wipes them.
- Do not set `SECRETS_PROVIDER=aws-secrets-manager` or any AWS variable:
  AWS use is not authorized for CoGether.
