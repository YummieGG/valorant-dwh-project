#!/usr/bin/env bash
set -euo pipefail

# Restore a gzipped SQL dump created by backup_postgres.sh into the running Postgres container.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
CONTAINER_NAME="${POSTGRES_CONTAINER:-valorant_dwh_postgres_prod}"

ASSUME_YES=0
DUMP_FILE=""
for arg in "$@"; do
  case "${arg}" in
    -y|--yes) ASSUME_YES=1 ;;
    *) DUMP_FILE="${arg}" ;;
  esac
done

if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "Usage: $0 [--yes] <path/to/backup.sql.gz>" >&2
  exit 1
fi

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

: "${POSTGRES_USER:?Set POSTGRES_USER in .env}"
: "${POSTGRES_DB:?Set POSTGRES_DB in .env}"

if [[ "${ASSUME_YES}" -ne 1 ]]; then
  read -r -p "Restore ${DUMP_FILE} into ${POSTGRES_DB} (${CONTAINER_NAME})? This overwrites existing objects. [y/N] " REPLY
  if [[ ! "${REPLY}" =~ ^[Yy]$ ]]; then
    echo "Aborted."
    exit 0
  fi
fi

echo "Restoring ${DUMP_FILE} into ${POSTGRES_DB}..."
gunzip -c "${DUMP_FILE}" | docker exec -i "${CONTAINER_NAME}" psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" > /dev/null

echo "Verifying key table counts..."
docker exec "${CONTAINER_NAME}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -c "
  SELECT table_schema, table_name,
         (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS row_count
  FROM information_schema.tables
  WHERE (table_schema, table_name) IN (
    ('bronze', 'raw_matches'),
    ('marts', 'fact_match_summary'),
    ('marts', 'fact_player_match_performance')
  )
  ORDER BY 1, 2;
"
echo "Restore complete."
