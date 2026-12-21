#!/usr/bin/env bash
set -euo pipefail

# Dump PostgreSQL warehouse to a gzipped SQL file (and optionally upload to S3 via IAM Role).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKUP_DIR="${ROOT_DIR}/backups"
CONTAINER_NAME="${POSTGRES_CONTAINER:-valorant_dwh_postgres_prod}"

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

: "${POSTGRES_USER:?Set POSTGRES_USER in .env}"
: "${POSTGRES_DB:?Set POSTGRES_DB in .env}"

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${POSTGRES_DB}_${TIMESTAMP}.sql.gz"

echo "Backing up ${POSTGRES_DB} from container ${CONTAINER_NAME}..."
docker exec "${CONTAINER_NAME}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip > "${OUT_FILE}"

if [[ ! -s "${OUT_FILE}" ]]; then
  echo "ERROR: Backup file is empty: ${OUT_FILE}" >&2
  rm -f "${OUT_FILE}"
  exit 1
fi

SIZE="$(du -h "${OUT_FILE}" | cut -f1)"
echo "Backup saved: ${OUT_FILE} (${SIZE})"

if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  if command -v aws >/dev/null 2>&1; then
    S3_DEST="s3://${BACKUP_S3_BUCKET}/backups/$(basename "${OUT_FILE}")"
    echo "Uploading backup to ${S3_DEST}..."
    aws s3 cp "${OUT_FILE}" "${S3_DEST}"
    echo "Uploaded to S3 successfully."
  else
    echo "WARNING: BACKUP_S3_BUCKET is set but 'aws' CLI is not installed; skipping S3 upload." >&2
  fi
fi
