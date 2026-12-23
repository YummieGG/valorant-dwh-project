#!/usr/bin/env bash
# Zero-SSH production deploy script executed on AWS EC2 by GitHub Actions (via SSM).
# Pulls latest main, rebuilds/restarts Compose services, and verifies local health.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

LOG_DIR="${PROJECT_DIR}/logs"
mkdir -p "${LOG_DIR}"
LOCK_FILE="${LOG_DIR}/deploy.lock"
COMPOSE_FILE="${PROJECT_DIR}/docker-compose.prod.yml"
HEALTH_URL="http://127.0.0.1:8000/api/v1/health"

log() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] $*"
}

# Wait briefly if another deployment is already running (avoid overlapping rebuilds).
exec 9>"${LOCK_FILE}"
if ! flock -w 120 9; then
  log "ERROR: Could not acquire deploy lock within 120s (${LOCK_FILE})."
  exit 1
fi

log "=== Starting production deployment ==="
git fetch origin main
git checkout main
git pull --ff-only origin main

DEPLOYED_SHA="$(git rev-parse --short HEAD)"
log "Checked out main at ${DEPLOYED_SHA}"

docker compose -f "${COMPOSE_FILE}" up -d --build

log "Waiting for wrapped-web health check at ${HEALTH_URL} ..."
HEALTHY=0
for attempt in $(seq 1 15); do
  if curl -fsS --max-time 3 "${HEALTH_URL}" >/dev/null; then
    HEALTHY=1
    log "Health check passed on attempt ${attempt}."
    break
  fi
  sleep 3
done

if [ "${HEALTHY}" -ne 1 ]; then
  log "ERROR: wrapped-web did not pass health check within 45s."
  docker compose -f "${COMPOSE_FILE}" ps
  docker compose -f "${COMPOSE_FILE}" logs --tail=40 wrapped-web
  exit 1
fi

docker compose -f "${COMPOSE_FILE}" ps
log "=== Deployment finished successfully at ${DEPLOYED_SHA} ==="
