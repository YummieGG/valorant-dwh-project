#!/usr/bin/env bash
# Daily automated Valorant DWH pipeline runner for AWS EC2 cron.
# Runs: (optional seed bootstrap) -> Prefect Crawler -> Bronze Loader -> dbt build -> Backup.
# Usage:
#   ./scripts/run_daily_pipeline.sh               # Full daily run (crawl + load + dbt + backup)
#   ./scripts/run_daily_pipeline.sh --skip-crawl  # Load + dbt + backup only (useful without HENRIK_API)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

LOG_DIR="${PROJECT_DIR}/logs"
mkdir -p "${LOG_DIR}"
LOCK_FILE="${LOG_DIR}/pipeline.lock"

SKIP_CRAWL=0
if [ "${1:-}" = "--skip-crawl" ]; then
  SKIP_CRAWL=1
fi

log() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] $*"
}

# Prevent overlapping runs if a previous cron execution is still running.
exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  log "Another pipeline run is already in progress (lock: ${LOCK_FILE}). Exiting."
  exit 0
fi

if [ ! -f ".env" ]; then
  log "ERROR: .env not found in ${PROJECT_DIR}"
  exit 1
fi

# Safely read HENRIK_API / DEFAULT_SEED_PUUID presence without printing secrets.
set -a
# shellcheck disable=SC1091
source ".env"
set +a

COMPOSE_FILE="${PROJECT_DIR}/docker-compose.prod.yml"
STATE_FILE="${PROJECT_DIR}/data/raw_json/crawler_state.json"

log "=== Starting daily Valorant DWH pipeline ==="

if [ "${SKIP_CRAWL}" -eq 0 ]; then
  if [ -z "${HENRIK_API:-}" ] || [ "${HENRIK_API}" = "your_henrik_api_key_here" ]; then
    log "WARNING: HENRIK_API is not configured in .env; skipping crawler step and running load + dbt build only."
    SKIP_CRAWL=1
  fi
fi

# Bootstrap crawler_state.json from existing PostgreSQL marts.dim_player if missing on a fresh EC2 host.
if [ "${SKIP_CRAWL}" -eq 0 ] && [ ! -f "${STATE_FILE}" ] && [ -z "${DEFAULT_SEED_PUUID:-}" ]; then
  log "No crawler_state.json or DEFAULT_SEED_PUUID found; bootstrapping seed from PostgreSQL..."
  SEED_PUUID="$(docker compose -f "${COMPOSE_FILE}" exec -T postgres \
    psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -tA \
    -c "SELECT player_puuid FROM marts.dim_player WHERE player_puuid IS NOT NULL LIMIT 1;" 2>/dev/null || true)"
  if [ -n "${SEED_PUUID}" ]; then
    mkdir -p "$(dirname "${STATE_FILE}")"
    cat > "${STATE_FILE}" <<EOF
{
  "last_seed_puuid": "${SEED_PUUID}",
  "last_seed_name": "bootstrap",
  "last_seed_tag": "0000",
  "last_region": "${DEFAULT_SEED_REGION:-ap}",
  "updated_at": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
}
EOF
    log "Bootstrapped ${STATE_FILE} from marts.dim_player."
  else
    log "WARNING: Could not find a seed PUUID in PostgreSQL; skipping crawler step."
    SKIP_CRAWL=1
  fi
fi

if [ "${SKIP_CRAWL}" -eq 0 ]; then
  log "Step 1/3: Running Prefect crawler + Bronze loader + dbt build..."
  docker compose -f "${COMPOSE_FILE}" --profile pipeline run --rm pipeline \
    sh -c "python src/crawler/prefect_crawler.py && python src/scripts/load_bronze_to_postgres.py && cd dbt && dbt build --profiles-dir ."
else
  log "Step 1/3: Running Bronze loader + dbt build (crawler skipped)..."
  docker compose -f "${COMPOSE_FILE}" --profile pipeline run --rm pipeline \
    sh -c "python src/scripts/load_bronze_to_postgres.py && cd dbt && dbt build --profiles-dir ."
fi

log "Step 2/3: Checking bronze & marts row counts..."
docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -c \
  "SELECT 'bronze.raw_matches' AS table_name, COUNT(*) AS rows FROM bronze.raw_matches
   UNION ALL
   SELECT 'marts.fact_player_match_performance', COUNT(*) FROM marts.fact_player_match_performance;"

log "Step 3/3: Running compressed PostgreSQL backup (keeping latest 7 local dumps)..."
"${PROJECT_DIR}/scripts/backup_postgres.sh"
find "${PROJECT_DIR}/backups" -maxdepth 1 -name 'valorant_db_*.sql.gz' -type f | sort | head -n -7 | xargs -r rm -f

log "=== Daily Valorant DWH pipeline finished successfully ==="
