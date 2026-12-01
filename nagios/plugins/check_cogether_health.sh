#!/usr/bin/env bash
# CoGether Custom Nagios Monitoring Plugin
# Exit codes follow Nagios Plugin API: 0=OK, 1=WARNING, 2=CRITICAL, 3=UNKNOWN

set -u

HOST="127.0.0.1"
PORT="3001"
MODE="ready"
WARN_MS=800
CRIT_MS=2500

while getopts "H:p:m:w:c:" opt; do
  case "$opt" in
    H) HOST="$OPTARG" ;;
    p) PORT="$OPTARG" ;;
    m) MODE="$OPTARG" ;;
    w) WARN_MS="$OPTARG" ;;
    c) CRIT_MS="$OPTARG" ;;
    *)
      echo "UNKNOWN: Invalid arguments"
      exit 3
      ;;
  esac
done

ENDPOINT="/health/${MODE}"
URL="http://${HOST}:${PORT}${ENDPOINT}"

START_NS=$(date +%s%N 2>/dev/null || echo 0)
RESP_FILE=$(mktemp)
HTTP_CODE=$(curl -sS --max-time 5 -o "$RESP_FILE" -w "%{http_code}" "$URL" 2>/dev/null)
CURL_EXIT=$?
END_NS=$(date +%s%N 2>/dev/null || echo 0)

BODY=$(cat "$RESP_FILE" 2>/dev/null || true)
rm -f "$RESP_FILE"

if [ "$CURL_EXIT" -ne 0 ] || [ -z "$HTTP_CODE" ] || [ "$HTTP_CODE" = "000" ]; then
  echo "CRITICAL: Unable to connect to CoGether at ${URL} | latency_ms=0;${WARN_MS};${CRIT_MS} available=0"
  exit 2
fi

LATENCY_MS=0
if [ "$START_NS" != "0" ] && [ "$END_NS" != "0" ] && [ "$END_NS" -ge "$START_NS" ] 2>/dev/null; then
  LATENCY_MS=$(( (END_NS - START_NS) / 1000000 ))
fi

if [ "$MODE" = "ready" ]; then
  if [ "$HTTP_CODE" != "200" ] || ! printf '%s' "$BODY" | grep -q '"status":"ready"'; then
    echo "CRITICAL: CoGether readiness degraded (HTTP ${HTTP_CODE}) - DB or Redis unavailable | latency_ms=${LATENCY_MS}ms;${WARN_MS};${CRIT_MS} available=0"
    exit 2
  fi
elif [ "$HTTP_CODE" != "200" ]; then
  echo "CRITICAL: CoGether liveness check returned HTTP ${HTTP_CODE} | latency_ms=${LATENCY_MS}ms;${WARN_MS};${CRIT_MS} available=0"
  exit 2
fi

if [ "$LATENCY_MS" -ge "$CRIT_MS" ]; then
  echo "CRITICAL: CoGether ${ENDPOINT} latency ${LATENCY_MS}ms exceeded ${CRIT_MS}ms | latency_ms=${LATENCY_MS}ms;${WARN_MS};${CRIT_MS} available=1"
  exit 2
fi

if [ "$LATENCY_MS" -ge "$WARN_MS" ]; then
  echo "WARNING: CoGether ${ENDPOINT} latency ${LATENCY_MS}ms exceeded ${WARN_MS}ms | latency_ms=${LATENCY_MS}ms;${WARN_MS};${CRIT_MS} available=1"
  exit 1
fi

echo "OK: CoGether ${ENDPOINT} HTTP ${HTTP_CODE} (${LATENCY_MS}ms) | latency_ms=${LATENCY_MS}ms;${WARN_MS};${CRIT_MS} available=1"
exit 0
