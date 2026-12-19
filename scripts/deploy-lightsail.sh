#!/usr/bin/env bash
# CoGether staging deploy — run ON the Lightsail instance (cogether-stage,
# Mumbai, static IP 52.66.179.241) from the repo root, or anywhere with
# --dry-run to preview the plan without touching anything.
#
# Safety properties:
#   * No secrets in this script; it never prints infra/staging/.env values
#     (only the non-secret API_DOMAIN / TURN_EXTERNAL_IP are read, for the
#     health check and a mismatch warning).
#   * Budget-guarded: refuses a real deploy unless COG_BUDGET_ACK=10usd-cap
#     is set, as a deliberate acknowledgement of Jeevan's $10/month total
#     server+database cap. It creates NO cloud resources and calls NO AWS
#     APIs — it only (re)starts containers on the existing instance.
#   * Idempotent: safe to re-run; `docker compose up -d --build` converges
#     to the compose definition, migrations run before traffic is accepted.
#   * Fail-closed: missing .env, tracked .env, dirty tracked tree, invalid
#     compose config, or a failed health check all abort with non-zero exit.
#
# Usage:
#   COG_BUDGET_ACK=10usd-cap scripts/deploy-lightsail.sh [--connect]
#   scripts/deploy-lightsail.sh --dry-run
# Options:
#   --dry-run      print the plan and run read-only checks only
#   --connect      also run verify-staging-config.js --connect (probes DB/
#                  Redis/email/Google/TURN reachability; prints no values)
#   --local-db     use the compose `local-db` profile (Postgres+Redis on the
#                  instance; needs ~2 GB RAM — NOT the $7/1 GB default mode)
#   --setup-swap   create a 1 GB swapfile if none exists (helps image builds
#                  on the 1 GB bundle; requires sudo, idempotent)
#   --allow-dirty  deploy despite uncommitted tracked changes (not advised)
set -euo pipefail
umask 077

DRY_RUN=0; CONNECT=0; LOCAL_DB=0; SETUP_SWAP=0; ALLOW_DIRTY=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --connect) CONNECT=1 ;;
    --local-db) LOCAL_DB=1 ;;
    --setup-swap) SETUP_SWAP=1 ;;
    --allow-dirty) ALLOW_DIRTY=1 ;;
    -h|--help) sed -n '2,40p' "$0"; exit 0 ;;
    *) echo "Unknown argument: $arg (try --help)" >&2; exit 2 ;;
  esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
COMPOSE_FILE="infra/staging/docker-compose.staging.yml"
ENV_FILE="infra/staging/.env"
EXPECTED_IP="${EXPECTED_IP:-52.66.179.241}"

say()  { printf '%s\n' "$*"; }
warn() { printf 'WARN: %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
run()  { if [ "$DRY_RUN" = 1 ]; then say "[dry-run] $*"; else say "+ $*"; "$@"; fi; }

# ── Repo sanity ──────────────────────────────────────────────────────────────
[ -f "$COMPOSE_FILE" ] || die "$COMPOSE_FILE not found — run from a CoGether checkout."
[ -f "infra/staging/Caddyfile" ] || die "infra/staging/Caddyfile missing."
[ -f "infra/staging/.env.staging.example" ] || die "env template missing."

# ── Budget guard ─────────────────────────────────────────────────────────────
say "Budget: existing Lightsail Micro \$7/month + free-tier DB/Redis; cap \$10/month total."
if [ "$LOCAL_DB" = 1 ]; then
  warn "--local-db runs Postgres+Redis on-instance; on the 1 GB bundle this risks OOM. Recommended mode is free-tier Supabase/Neon + Upstash."
fi
if [ "$DRY_RUN" != 1 ] && [ "${COG_BUDGET_ACK:-}" != "10usd-cap" ]; then
  die "refusing to deploy without COG_BUDGET_ACK=10usd-cap (acknowledges the \$10/month cap; this script creates no cloud resources)."
fi

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  say "Checkout: $(git rev-parse --abbrev-ref HEAD) @ $(git rev-parse --short HEAD)"
  if git ls-files --error-unmatch "$ENV_FILE" >/dev/null 2>&1; then
    die "$ENV_FILE is TRACKED BY GIT — remove it from git and rotate every secret in it."
  fi
  if [ -n "$(git status --porcelain --untracked-files=no)" ] && [ "$ALLOW_DIRTY" != 1 ]; then
    if [ "$DRY_RUN" = 1 ]; then
      warn "tracked tree is dirty; a real deploy would refuse (use --allow-dirty to override)."
    else
      die "tracked tree is dirty — deploy a committed checkout, or pass --allow-dirty."
    fi
  fi
else
  warn "not a git checkout; cannot verify deployed revision."
fi

# ── Env file (names/shape only; values never printed) ───────────────────────
if [ ! -f "$ENV_FILE" ]; then
  if [ "$DRY_RUN" = 1 ]; then
    warn "$ENV_FILE does not exist yet — create it ON THE INSTANCE from infra/staging/.env.staging.example and fill secrets there (never via chat/git)."
  else
    die "$ENV_FILE missing — copy infra/staging/.env.staging.example to $ENV_FILE on the instance and fill it there."
  fi
else
  perms="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || stat -f '%Lp' "$ENV_FILE" 2>/dev/null || echo '?')"
  if [ "$perms" != "600" ]; then
    warn "$ENV_FILE permissions are $perms; tightening to 600."
    run chmod 600 "$ENV_FILE"
  fi
  # Non-secret values only, for health check / sanity warning.
  API_DOMAIN="$(grep -E '^API_DOMAIN=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  TURN_IP="$(grep -E '^TURN_EXTERNAL_IP=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '[:space:]' || true)"
  [ -n "${API_DOMAIN:-}" ] && say "API domain: $API_DOMAIN"
  if [ -n "${TURN_IP:-}" ] && [ "$TURN_IP" != "$EXPECTED_IP" ]; then
    warn "TURN_EXTERNAL_IP ($TURN_IP) != expected static IP ($EXPECTED_IP) — update .env or EXPECTED_IP if the instance changed."
  fi
  if command -v node >/dev/null 2>&1; then
    if [ "$CONNECT" = 1 ]; then
      run node scripts/verify-staging-config.js --env-file "$ENV_FILE" --connect
    else
      run node scripts/verify-staging-config.js --env-file "$ENV_FILE"
    fi
  else
    warn "node not found on host; skipping config verification (compose will still fail closed on missing required vars)."
  fi
fi

# ── Host sanity ──────────────────────────────────────────────────────────────
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  HAVE_DOCKER=1
else
  HAVE_DOCKER=0
  if [ "$DRY_RUN" = 1 ]; then
    warn "docker/compose not available here (expected off-instance); real deploy needs Docker + compose plugin on the instance."
  else
    die "docker with compose plugin not found — install Docker on the instance first (see infra/staging/README.md)."
  fi
fi

avail_kb="$(df -Pk "$ROOT" | awk 'NR==2 {print $4}')"
if [ -n "${avail_kb:-}" ] && [ "$avail_kb" -lt 2097152 ]; then
  warn "less than 2 GB free disk; image builds may fail. Prune old images/snapshots (cost + disk guard)."
fi

if [ "$SETUP_SWAP" = 1 ]; then
  if [ -f /swapfile ] || [ "$(swapon --show --noheadings 2>/dev/null | wc -l)" -gt 0 ]; then
    say "Swap already present; leaving it alone."
  else
    run sudo fallocate -l 1G /swapfile
    run sudo chmod 600 /swapfile
    run sudo mkswap /swapfile
    run sudo swapon /swapfile
    say "Swap enabled for this boot. To persist: echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab"
  fi
fi

# ── Deploy ───────────────────────────────────────────────────────────────────
COMPOSE=(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
[ "$LOCAL_DB" = 1 ] && COMPOSE+=(--profile local-db)

if [ "$HAVE_DOCKER" = 1 ]; then
  run "${COMPOSE[@]}" config -q
  run "${COMPOSE[@]}" pull caddy coturn
  run "${COMPOSE[@]}" up -d --build
  run "${COMPOSE[@]}" ps
else
  say "[dry-run] ${COMPOSE[*]} config -q && pull caddy coturn && up -d --build"
fi

# ── Health check (bounded; failure prints status, never auto-destroys) ──────
if [ "$DRY_RUN" = 1 ]; then
  say "[dry-run] would poll https://\${API_DOMAIN}/health/ready for up to 180s"
  say "Dry run complete. Nothing was changed."
  exit 0
fi

say "Waiting for https://${API_DOMAIN:-<API_DOMAIN>}/health/ready (up to 180s)..."
deadline=$(( $(date +%s) + 180 ))
until curl -fsS -m 5 "https://${API_DOMAIN}/health/ready" >/dev/null 2>&1; do
  if [ "$(date +%s)" -ge "$deadline" ]; then
    warn "health check timed out. Container status and recent server logs:"
    "${COMPOSE[@]}" ps || true
    "${COMPOSE[@]}" logs --tail=50 server || true
    die "staging not healthy — see logs above. Rollback: git checkout <previous> && re-run this script (snapshot/pg_dump first if a migration ran)."
  fi
  sleep 5
done
say "Healthy: https://${API_DOMAIN}/health/ready"

# Disk/cost hygiene: drop dangling images only (never volumes/data).
docker image prune -f >/dev/null 2>&1 || true
say "Deploy complete. Reminder: Lightsail firewall must allow 80/443 TCP, 443 UDP, 3478 TCP+UDP, 49152-49200 UDP; SSH restricted to Jeevan's IP."
