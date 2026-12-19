#!/usr/bin/env bash
# CoGether one-command bootstrap for a FRESH Ubuntu 24.04 Lightsail instance
# (cogether-stage, Mumbai, Micro $7/month, static IP 52.66.179.241).
#
# What it does, idempotently (safe to re-run; existing .env values and app
# secrets are reused, never regenerated or printed):
#   1. Installs Docker + compose plugin (official Docker apt repo) if absent,
#      plus git/curl/openssl, and a 1 GB swapfile if none exists (1 GB bundle).
#   2. Clones https://github.com/Jeevan-88/CoGether.git (or fast-forward pulls).
#   3. Generates fresh app secrets ON the instance with openssl
#      (JWT/OTP/MFA/COOKIE/COTURN + local-db passwords; never printed).
#   4. Prompts interactively ONLY for external values, hidden input for
#      secrets: Supabase DATABASE_URL, Upstash REDIS_URL, Resend API key,
#      Google client id/secret, admin email, optional Cloudflare R2 keys.
#   5. Writes infra/staging/.env (chmod 600, verified gitignored/untracked).
#   6. Runs verify-staging-config.js --connect inside the built server image
#      (real pg/ioredis probes; prints names/pass-fail only, never values).
#   7. docker compose up -d, then polls /health/ready (container-local first,
#      then public HTTPS) with timeout and a log tail on failure.
#
# Modes:
#   staging    (default) API_DOMAIN=api-staging.cogether.tech
#              TURN_DOMAIN=turn-staging.cogether.tech, NODE_ENV=staging
#   production API_DOMAIN=api.cogether.tech, TURN_DOMAIN=turn.cogether.tech,
#              CORS https://www.cogether.tech (+apex), NODE_ENV=production
# Override with --mode, --api-domain, --turn-domain or API_DOMAIN/TURN_DOMAIN
# env vars. API_DOMAIN=api.cogether.tech implies production mode.
#
# Budget guard: creates NO AWS resources and calls NO AWS APIs. It only
# installs packages and runs containers on the EXISTING instance, inside
# Jeevan's $10/month total cap (Lightsail Micro $7 + free-tier DB/Redis/
# Resend/R2). A real run requires COG_BUDGET_ACK=10usd-cap, same as
# scripts/deploy-lightsail.sh. For later redeploys use deploy-lightsail.sh.
#
# Usage (on the instance, via Lightsail SSH):
#   git clone https://github.com/Jeevan-88/CoGether.git ~/CoGether
#   cd ~/CoGether
#   COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh            # staging
#   COG_BUDGET_ACK=10usd-cap scripts/bootstrap-lightsail.sh --mode production
#   scripts/bootstrap-lightsail.sh --dry-run   # validate + plan, no changes,
#                                              # no installs, no secret prompts
# Options:
#   --dry-run          print the plan and run read-only checks only
#   --mode MODE        staging | production
#   --api-domain HOST  override API domain (implies mode for known hosts)
#   --turn-domain HOST override TURN domain
#   --repo-dir DIR     clone/pull target when run outside a checkout
#                      (default ~/CoGether)
#   --skip-connect     shape-only config check (skip DB/Redis/email probes)
set -euo pipefail
set +x
umask 077

DRY_RUN=0; SKIP_CONNECT=0; MODE=""; API_DOMAIN_IN="${API_DOMAIN:-}"; TURN_DOMAIN_IN="${TURN_DOMAIN:-}"
REPO_DIR="${REPO_DIR:-$HOME/CoGether}"
REPO_URL="https://github.com/Jeevan-88/CoGether.git"
STATIC_IP="${TURN_EXTERNAL_IP:-52.66.179.241}"
ORIG_ARGS=("$@")
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1 ;;
    --skip-connect) SKIP_CONNECT=1 ;;
    --mode) shift; MODE="${1:-}" ;;
    --mode=*) MODE="${1#--mode=}" ;;
    --api-domain) shift; API_DOMAIN_IN="${1:-}" ;;
    --api-domain=*) API_DOMAIN_IN="${1#--api-domain=}" ;;
    --turn-domain) shift; TURN_DOMAIN_IN="${1:-}" ;;
    --turn-domain=*) TURN_DOMAIN_IN="${1#--turn-domain=}" ;;
    --repo-dir) shift; REPO_DIR="${1:-}" ;;
    --repo-dir=*) REPO_DIR="${1#--repo-dir=}" ;;
    -h|--help) sed -n '2,55p' "$0"; exit 0 ;;
    *) echo "Unknown argument: $1 (try --help)" >&2; exit 2 ;;
  esac
  shift
done

say()  { printf '%s\n' "$*"; }
warn() { printf 'WARN: %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# ── Mode / domain derivation ─────────────────────────────────────────────────
case "$API_DOMAIN_IN" in
  api.cogether.tech)         [ -n "$MODE" ] || MODE=production ;;
  api-staging.cogether.tech) [ -n "$MODE" ] || MODE=staging ;;
esac
MODE="${MODE:-staging}"
case "$MODE" in
  staging)
    API_DOMAIN="${API_DOMAIN_IN:-api-staging.cogether.tech}"
    TURN_DOMAIN="${TURN_DOMAIN_IN:-turn-staging.cogether.tech}"
    NODE_ENV_VALUE=staging
    CLIENT_URL_VALUE="https://staging.cogether.tech"
    CORS_VALUE="https://staging.cogether.tech"
    ;;
  production)
    API_DOMAIN="${API_DOMAIN_IN:-api.cogether.tech}"
    TURN_DOMAIN="${TURN_DOMAIN_IN:-turn.cogether.tech}"
    NODE_ENV_VALUE=production
    CLIENT_URL_VALUE="https://www.cogether.tech"
    CORS_VALUE="https://www.cogether.tech,https://cogether.tech"
    ;;
  *) die "--mode must be staging or production (got: $MODE)" ;;
esac
for host in "$API_DOMAIN" "$TURN_DOMAIN"; do
  printf '%s' "$host" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' \
    || die "invalid hostname: $host"
done
GOOGLE_REDIRECT_URI_VALUE="https://${API_DOMAIN}/api/v1/auth/google/callback"
COTURN_URLS_VALUE="turn:${TURN_DOMAIN}:3478?transport=udp,turn:${TURN_DOMAIN}:3478?transport=tcp"

# Env names this script writes; must stay in sync with
# infra/staging/.env.staging.example and scripts/verify-staging-config.js.
ENV_NAMES="NODE_ENV API_DOMAIN TURN_DOMAIN TURN_EXTERNAL_IP CLIENT_URL FRONTEND_URL CORS_ORIGIN DATABASE_URL DATABASE_SSL DATABASE_SSL_REJECT_UNAUTHORIZED REDIS_URL POSTGRES_USER POSTGRES_DB POSTGRES_PASSWORD REDIS_PASSWORD JWT_SECRET OTP_HMAC_KEY MFA_ENCRYPTION_KEY COOKIE_SECRET ADMIN_EMAILS EMAIL_PROVIDER FROM_EMAIL RESEND_API_KEY GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REDIRECT_URI TURN_PROVIDER COTURN_URLS COTURN_SECRET R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET R2_PUBLIC_BASE_URL RAZORPAY_KEY_ID RAZORPAY_KEY_SECRET"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$SCRIPT_DIR/../infra/staging/docker-compose.staging.yml" ]; then
  ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
else
  ROOT="$REPO_DIR"
fi
COMPOSE_FILE="infra/staging/docker-compose.staging.yml"
ENV_FILE="infra/staging/.env"

say "CoGether bootstrap — mode=$MODE api=https://$API_DOMAIN turn=$TURN_DOMAIN ip=$STATIC_IP"
say "Budget: existing Lightsail Micro \$7/month + free tiers; cap \$10/month total. No AWS resources are created."

# ── Dry run: validate + plan only ────────────────────────────────────────────
if [ "$DRY_RUN" = 1 ]; then
  say "[dry-run] derived: NODE_ENV=$NODE_ENV_VALUE CLIENT_URL=$CLIENT_URL_VALUE CORS_ORIGIN=$CORS_VALUE"
  say "[dry-run] derived: GOOGLE_REDIRECT_URI=$GOOGLE_REDIRECT_URI_VALUE"
  say "[dry-run] derived: COTURN_URLS=$COTURN_URLS_VALUE"
  if [ -f "$ROOT/$COMPOSE_FILE" ]; then
    say "[dry-run] repo found at $ROOT"
    for f in "$COMPOSE_FILE" infra/staging/Caddyfile infra/staging/.env.staging.example scripts/verify-staging-config.js scripts/deploy-lightsail.sh; do
      [ -f "$ROOT/$f" ] || die "missing $f in checkout"
    done
    # Template names must cover everything this script writes (NODE_ENV is
    # also set by compose, so tolerate its absence in older templates).
    missing=""
    for name in $ENV_NAMES; do
      [ "$name" = NODE_ENV ] && continue
      grep -Eq "^${name}=" "$ROOT/infra/staging/.env.staging.example" || missing="$missing $name"
    done
    [ -z "$missing" ] || die "env template missing names:$missing"
    say "[dry-run] env template covers all $(printf '%s' "$ENV_NAMES" | wc -w) names this script writes"
    if [ -f "$ROOT/$ENV_FILE" ]; then
      say "[dry-run] $ENV_FILE exists (values not read); a real run would reuse it and only prompt for missing names"
    else
      say "[dry-run] $ENV_FILE does not exist yet; a real run would create it chmod 600 after hidden prompts"
    fi
    if git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
      git -C "$ROOT" check-ignore -q "$ENV_FILE" \
        && say "[dry-run] $ENV_FILE is gitignored" \
        || warn "$ENV_FILE is NOT gitignored — fix .gitignore before a real run"
      if git -C "$ROOT" ls-files --error-unmatch "$ENV_FILE" >/dev/null 2>&1; then
        die "$ENV_FILE is TRACKED BY GIT — remove it and rotate every secret in it"
      fi
    fi
  else
    say "[dry-run] no checkout at $ROOT; a real run would clone $REPO_URL there"
  fi
  for tool in bash openssl curl git docker node; do
    if command -v "$tool" >/dev/null 2>&1; then say "[dry-run] tool present: $tool"
    else say "[dry-run] tool absent (real run installs if needed): $tool"; fi
  done
  say "[dry-run] plan: install Docker+compose if absent -> clone/pull -> generate app secrets on-instance -> hidden prompts (DATABASE_URL, REDIS_URL, RESEND_API_KEY, GOOGLE_CLIENT_ID/SECRET, optional R2_*) -> write $ENV_FILE (600) -> verify-staging-config --connect -> compose up -d -> poll /health/ready"
  say "[dry-run] DNS needed before public HTTPS works: $API_DOMAIN A -> $STATIC_IP ; $TURN_DOMAIN A -> $STATIC_IP"
  say "Dry run complete. Nothing was changed, nothing was prompted."
  exit 0
fi

# ── Budget guard (same acknowledgement as deploy-lightsail.sh) ───────────────
[ "${COG_BUDGET_ACK:-}" = "10usd-cap" ] \
  || die "refusing to run without COG_BUDGET_ACK=10usd-cap (acknowledges the \$10/month cap; this script creates no cloud resources)."

[ "$(uname -s)" = Linux ] || die "run this on the Ubuntu Lightsail instance, not locally (use --dry-run locally)."
command -v apt-get >/dev/null 2>&1 || die "apt-get not found; expected Ubuntu 24.04 Lightsail image."
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

# Prompts read from the terminal even if stdin is piped (curl | bash safe).
if [ -r /dev/tty ] && [ -w /dev/tty ]; then exec 3<>/dev/tty; else exec 3<&0; fi

# ── Base packages + Docker (idempotent) ──────────────────────────────────────
need_pkgs=""
for tool in git curl openssl; do command -v "$tool" >/dev/null 2>&1 || need_pkgs="$need_pkgs $tool"; done
if [ -n "$need_pkgs" ]; then
  say "Installing base packages:$need_pkgs"
  $SUDO apt-get update -qq
  # shellcheck disable=SC2086
  $SUDO apt-get install -y -qq ca-certificates $need_pkgs
fi

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  say "Docker + compose plugin already installed; skipping."
else
  say "Installing Docker Engine + compose plugin (official Docker apt repo)..."
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq ca-certificates curl gnupg
  $SUDO install -m 0755 -d /etc/apt/keyrings
  if [ ! -f /etc/apt/keyrings/docker.asc ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | $SUDO tee /etc/apt/keyrings/docker.asc >/dev/null
    $SUDO chmod a+r /etc/apt/keyrings/docker.asc
  fi
  codename="$(. /etc/os-release && printf '%s' "${VERSION_CODENAME:-noble}")"
  arch="$(dpkg --print-architecture)"
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$arch" "$codename" | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  $SUDO systemctl enable --now docker
  if [ "$(id -u)" -ne 0 ]; then $SUDO usermod -aG docker "$(id -un)" || true; fi
fi
DOCKER=(docker)
if ! docker info >/dev/null 2>&1; then
  if [ -n "$SUDO" ] && sudo docker info >/dev/null 2>&1; then DOCKER=(sudo docker)
  else die "docker daemon not reachable (try re-login after group change, or: sudo systemctl status docker)"; fi
fi

# Swap helps image builds on the 1 GB Micro bundle; idempotent.
if [ "$(swapon --show --noheadings 2>/dev/null | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
  say "Creating 1 GB swapfile (build headroom on the 1 GB bundle)..."
  $SUDO fallocate -l 1G /swapfile && $SUDO chmod 600 /swapfile && $SUDO mkswap /swapfile >/dev/null && $SUDO swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' | $SUDO tee -a /etc/fstab >/dev/null
else
  say "Swap already present; leaving it alone."
fi

# ── Clone / pull ─────────────────────────────────────────────────────────────
if [ ! -f "$ROOT/$COMPOSE_FILE" ]; then
  if [ -d "$ROOT/.git" ]; then die "$ROOT is a git checkout but $COMPOSE_FILE is missing; check the branch."
  elif [ -e "$ROOT" ] && [ -n "$(ls -A "$ROOT" 2>/dev/null)" ]; then die "$ROOT exists and is not empty; move it aside or pass --repo-dir."
  else say "Cloning $REPO_URL -> $ROOT"; git clone --depth 50 "$REPO_URL" "$ROOT"; fi
elif git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if [ -n "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ]; then
    warn "tracked tree in $ROOT is dirty; skipping pull and using the checkout as-is."
  else
    before="$(git -C "$ROOT" rev-parse HEAD)"
    git -C "$ROOT" pull --ff-only || warn "git pull failed (offline/private?); continuing with current checkout."
    after="$(git -C "$ROOT" rev-parse HEAD)"
    # Re-exec the freshly pulled copy so bootstrap fixes apply immediately.
    if [ "$before" != "$after" ] && [ -z "${COG_BOOTSTRAP_REEXEC:-}" ] && [ -f "$ROOT/scripts/bootstrap-lightsail.sh" ]; then
      say "Repo updated; re-running the new bootstrap script..."
      COG_BOOTSTRAP_REEXEC=1 exec bash "$ROOT/scripts/bootstrap-lightsail.sh" "${ORIG_ARGS[@]}"
    fi
  fi
fi
cd "$ROOT"
say "Checkout: $(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '?') @ $(git rev-parse --short HEAD 2>/dev/null || echo '?')"

# ── .env: reuse existing, generate app secrets, prompt external only ─────────
declare -A EXISTING=()
if [ -f "$ENV_FILE" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    name="${line%%=*}"; value="${line#*=}"
    name="$(printf '%s' "$name" | tr -d '[:space:]')"
    case "$name" in ''|*[!A-Z0-9_]*) continue ;; esac
    value="${value%\' }"; value="${value#\'}"; value="${value%\'}"
    value="${value#\"}"; value="${value%\"}"
    EXISTING["$name"]="$value"
  done < "$ENV_FILE"
  say "Existing $ENV_FILE found; reusing its values (names only shown), prompting only for gaps."
fi
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git ls-files --error-unmatch "$ENV_FILE" >/dev/null 2>&1 \
    && die "$ENV_FILE is TRACKED BY GIT — remove it from git and rotate every secret in it."
  git check-ignore -q "$ENV_FILE" || die "$ENV_FILE is not gitignored; refusing to write secrets."
fi

declare -A OUT=()
set_out() { OUT["$1"]="$2"; }
gen_secret() { # name hex-bytes — reuse existing, else generate on-instance
  local name="$1" bytes="$2"
  if [ -n "${EXISTING[$name]:-}" ]; then set_out "$name" "${EXISTING[$name]}"; say "  $name: reusing existing (not shown)"
  else set_out "$name" "$(openssl rand -hex "$bytes")"; say "  $name: generated on instance (not shown)"; fi
}
check_value() { # name value -> dies on quote/newline that would break .env
  case "$2" in *"'"*|*$'\n'*) die "$1 contains a quote/newline; re-enter it without those characters." ;; esac
}
prompt_value() { # name label secret(0/1) required(0/1) default
  local name="$1" label="$2" secret="$3" required="$4" default="${5:-}" value=""
  if [ -n "${EXISTING[$name]:-}" ]; then
    set_out "$name" "${EXISTING[$name]}"; say "  $name: reusing existing (not shown)"; return
  fi
  while :; do
    if [ -n "$default" ]; then printf '  %s [%s]: ' "$label" "$default" >&3
    else printf '  %s: ' "$label" >&3; fi
    if [ "$secret" = 1 ]; then IFS= read -r -s -u 3 value; printf '\n' >&3
    else IFS= read -r -u 3 value; fi
    [ -n "$value" ] || value="$default"
    if [ -z "$value" ] && [ "$required" = 1 ]; then say "  (required — paste the value, input is hidden for secrets)"; continue; fi
    break
  done
  check_value "$name" "$value"
  set_out "$name" "$value"
}

say "External values (paste from provider consoles; secret input is hidden):"
prompt_value DATABASE_URL "Supabase DATABASE_URL full string OR just database password" 1 1
case "${OUT[DATABASE_URL]}" in
  postgres://*|postgresql://*) ;;
  *YOUR-DATABASE-PASSWORD*) die "DATABASE_URL still contains placeholder; enter full string with real password or just the password." ;;
  *)
    # Password-only shortcut for cogether-stage (known pooler host/user).
    ENC_PW="$(printf '%s' "${OUT[DATABASE_URL]}" | python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.stdin.read(),safe=""))')"
    set_out DATABASE_URL "postgresql://postgres.adwrschbsufuzdexrjjn:${ENC_PW}@aws-1-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
    say "  DATABASE_URL: built from password-only input for cogether-stage pooler (not shown)"
    ;;
esac
prompt_value REDIS_URL "Upstash REDIS_URL (rediss://default:...@...upstash.io:6379)" 1 1
# Accept pasted REDIS_URL="..." form from Upstash console verbatim.
_r="${OUT[REDIS_URL]}"; _r="${_r#REDIS_URL=}"; _r="${_r#\"}"; _r="${_r%\"}"; set_out REDIS_URL "$_r"
case "${OUT[REDIS_URL]}" in redis://*|rediss://*) ;; *) die "REDIS_URL must start with rediss:// (Upstash TLS URL)." ;; esac
prompt_value RESEND_API_KEY "Resend API key" 1 1
prompt_value GOOGLE_CLIENT_ID "Google OAuth client ID (...apps.googleusercontent.com)" 0 1
case "${OUT[GOOGLE_CLIENT_ID]}" in *.apps.googleusercontent.com) ;; *) warn "GOOGLE_CLIENT_ID does not end with .apps.googleusercontent.com — double-check it." ;; esac
prompt_value GOOGLE_CLIENT_SECRET "Google OAuth client secret" 1 1
prompt_value ADMIN_EMAILS "Admin email(s), comma-separated" 0 1 "cogether.co@gmail.com"
prompt_value FROM_EMAIL "From address (Resend-verified domain)" 0 1 "CoGether <auth@cogether.tech>"

say "Cloudflare R2 (optional — press Enter to skip all; assets stay local until configured):"
prompt_value R2_ACCOUNT_ID "R2 account ID (optional)" 0 0
if [ -n "${OUT[R2_ACCOUNT_ID]}" ]; then
  prompt_value R2_ACCESS_KEY_ID "R2 access key ID" 1 1
  prompt_value R2_SECRET_ACCESS_KEY "R2 secret access key" 1 1
  prompt_value R2_BUCKET "R2 bucket" 0 1 "cogether-stage-assets"
  prompt_value R2_PUBLIC_BASE_URL "R2 public base URL (https://...)" 0 1
else
  for n in R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET R2_PUBLIC_BASE_URL; do set_out "$n" "${EXISTING[$n]:-}"; done
  # Partial R2 config fails the verifier; keep it all-or-nothing.
  if [ -z "${OUT[R2_ACCESS_KEY_ID]}" ] || [ -z "${OUT[R2_SECRET_ACCESS_KEY]}" ] \
     || [ -z "${OUT[R2_BUCKET]}" ] || [ -z "${OUT[R2_PUBLIC_BASE_URL]}" ]; then
    for n in R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET R2_PUBLIC_BASE_URL; do set_out "$n" ""; done
    say "  R2 skipped (incomplete); can be added later by editing $ENV_FILE and re-running."
  fi
fi

say "App secrets (generated here, never printed):"
gen_secret JWT_SECRET 48
gen_secret OTP_HMAC_KEY 48
gen_secret MFA_ENCRYPTION_KEY 16   # 32 hex chars = exactly 32 bytes (verifier requirement)
gen_secret COOKIE_SECRET 48
gen_secret COTURN_SECRET 32
gen_secret POSTGRES_PASSWORD 24    # local-db profile only; compose still interpolates it
gen_secret REDIS_PASSWORD 24

set_out NODE_ENV "$NODE_ENV_VALUE"
set_out API_DOMAIN "$API_DOMAIN"
set_out TURN_DOMAIN "$TURN_DOMAIN"
set_out TURN_EXTERNAL_IP "$STATIC_IP"
set_out CLIENT_URL "$CLIENT_URL_VALUE"
set_out FRONTEND_URL "$CLIENT_URL_VALUE"
set_out CORS_ORIGIN "$CORS_VALUE"
set_out DATABASE_SSL "true"
# Supabase pooler presents self-signed chain; TLS still encrypted.
set_out DATABASE_SSL_REJECT_UNAUTHORIZED "${EXISTING[DATABASE_SSL_REJECT_UNAUTHORIZED]:-false}"
set_out POSTGRES_USER "${EXISTING[POSTGRES_USER]:-cogether_user}"
set_out POSTGRES_DB "${EXISTING[POSTGRES_DB]:-cogether_staging}"
set_out EMAIL_PROVIDER "resend"
set_out GOOGLE_REDIRECT_URI "$GOOGLE_REDIRECT_URI_VALUE"
set_out TURN_PROVIDER "coturn"
set_out COTURN_URLS "$COTURN_URLS_VALUE"
set_out RAZORPAY_KEY_ID "${EXISTING[RAZORPAY_KEY_ID]:-}"
set_out RAZORPAY_KEY_SECRET "${EXISTING[RAZORPAY_KEY_SECRET]:-}"

# Atomic write, single-quoted values (literal for compose; no $ interpolation).
tmp_env="$(mktemp infra/staging/.env.tmp.XXXXXX)"
trap 'rm -f "$tmp_env"' EXIT
{
  printf '# CoGether %s env — written by scripts/bootstrap-lightsail.sh on the instance.\n' "$MODE"
  printf '# NEVER commit this file or paste its values into chat.\n'
  for name in $ENV_NAMES; do case "${OUT[$name]:-}" in *[!A-Za-z0-9_@.:/%+=,-]*) printf "%s='%s'\n" "$name" "${OUT[$name]:-}" ;; *) printf "%s=%s\n" "$name" "${OUT[$name]:-}" ;; esac; done
  # Preserve any extra keys a human added (e.g. Razorpay) instead of dropping them.
  for name in "${!EXISTING[@]}"; do
    case " $ENV_NAMES " in *" $name "*) ;; *) printf "%s='%s'\n" "$name" "${EXISTING[$name]}" ;; esac
  done
} > "$tmp_env"
chmod 600 "$tmp_env"
mv "$tmp_env" "$ENV_FILE"
trap - EXIT
chmod 600 "$ENV_FILE"
say "Wrote $ENV_FILE (chmod 600, gitignored). Values were not printed."

# ── Verify + start ───────────────────────────────────────────────────────────
COMPOSE=("${DOCKER[@]}" compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE")
say "Validating compose config..."
"${COMPOSE[@]}" config -q
say "Building server image (first build takes a few minutes on Micro)..."
"${COMPOSE[@]}" build server
if [ "$SKIP_CONNECT" = 1 ]; then VERIFY_ARGS=(); else VERIFY_ARGS=(--connect); fi
say "Verifying config ${VERIFY_ARGS[*]:-(shape only)} inside the server image (names/pass-fail only)..."
"${COMPOSE[@]}" run --rm --no-deps \
  -v "$ROOT/scripts/verify-staging-config.js:/app/scripts/verify-staging-config.js:ro" \
  -v "$ROOT/$ENV_FILE:/tmp/cogether.env:ro" \
  server node scripts/verify-staging-config.js --env-file /tmp/cogether.env "${VERIFY_ARGS[@]}" \
  || die "config verification failed — fix the FAIL lines above in $ENV_FILE, then re-run this script (it is idempotent)."
say "Starting stack (Caddy + server + coturn)..."
"${COMPOSE[@]}" up -d
"${COMPOSE[@]}" ps

# ── Health checks ────────────────────────────────────────────────────────────
say "Polling container-local http://127.0.0.1:3001/health/ready (up to 300s; migrations run first)..."
deadline=$(( $(date +%s) + 300 ))
until "${COMPOSE[@]}" exec -T server wget -qO- http://127.0.0.1:3001/health/ready >/dev/null 2>&1; do
  if [ "$(date +%s)" -ge "$deadline" ]; then
    warn "health check timed out. Recent logs (tail):"
    "${COMPOSE[@]}" ps || true
    "${COMPOSE[@]}" logs --tail=80 server || true
    "${COMPOSE[@]}" logs --tail=30 caddy || true
    die "stack not healthy — see logs above. Rollback: git checkout <previous> && COG_BUDGET_ACK=10usd-cap scripts/deploy-lightsail.sh. Kill switch: docker compose -f $COMPOSE_FILE --env-file $ENV_FILE down (then stop the instance in Lightsail console if cost is the concern)."
  fi
  sleep 5
done
say "Healthy (container-local): /health/ready OK"

say "Polling public https://$API_DOMAIN/health/ready (up to 90s; needs DNS + Let's Encrypt)..."
deadline=$(( $(date +%s) + 90 ))
public_ok=0
until curl -fsS -m 5 "https://$API_DOMAIN/health/ready" >/dev/null 2>&1; do
  if [ "$(date +%s)" -ge "$deadline" ]; then break; fi
  sleep 5
done
curl -fsS -m 5 "https://$API_DOMAIN/health/ready" >/dev/null 2>&1 && public_ok=1
if [ "$public_ok" = 1 ]; then
  say "Healthy (public): https://$API_DOMAIN/health/ready"
else
  warn "public HTTPS not answering yet. Most likely DNS/cert pending: point $API_DOMAIN A -> $STATIC_IP and $TURN_DOMAIN A -> $STATIC_IP, wait for propagation, then re-check curl https://$API_DOMAIN/health/ready (Caddy issues the cert automatically)."
fi

"${DOCKER[@]}" image prune -f >/dev/null 2>&1 || true
cat <<EOF

Bootstrap complete ($MODE). Next steps:
  1. DNS (if not done): $API_DOMAIN A -> $STATIC_IP ; $TURN_DOMAIN A -> $STATIC_IP
     (production cutover: change api.cogether.tech from the dead ALB CNAME to
      an A record -> $STATIC_IP only after staging is verified.)
  2. Lightsail firewall: 80/443 TCP, 443 UDP, 3478 TCP+UDP, 49152-49200 UDP;
     restrict SSH (22) to Jeevan's IP — never leave it open to any address.
  3. Google Cloud Console: add authorized redirect URI exactly:
       $GOOGLE_REDIRECT_URI_VALUE
  4. Resend: verify cogether.tech domain (SPF/DKIM DNS) so auth mail delivers.
  5. Smoke test: sign-up -> email OTP -> sign-in -> guest -> room/chat.
  Redeploy later: COG_BUDGET_ACK=10usd-cap scripts/deploy-lightsail.sh --connect
  Rollback:       git checkout <previous-commit> && COG_BUDGET_ACK=10usd-cap scripts/deploy-lightsail.sh
  Kill switch:    docker compose -f $COMPOSE_FILE --env-file $ENV_FILE down
                  (+ remove DNS records; stop instance in Lightsail console to stop billing)
  Budget:         Lightsail Micro \$7/month + free tiers; cap \$10/month total.
                  This script created no AWS resources.
EOF
