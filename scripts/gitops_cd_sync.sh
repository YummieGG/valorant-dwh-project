#!/usr/bin/env bash
# Pull-based, CI-gated GitOps CD sync runner for AWS EC2 cron.
# Checks origin/main every 5 minutes without SSH or static cloud keys, and
# executes scripts/deploy_prod.sh ONLY after GitHub Actions CI passes.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

LOG_DIR="${PROJECT_DIR}/logs"
mkdir -p "${LOG_DIR}"
LOCK_FILE="${LOG_DIR}/cd_sync.lock"

REPO_SLUG="YummieGG/valorant-dwh-project"
WORKFLOW_NAME="CI"

log() {
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] $*"
}

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  exit 0
fi

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git ls-remote origin refs/heads/main | awk '{print $1}' || true)"

if [ -z "${REMOTE_SHA}" ] || [ "${LOCAL_SHA}" = "${REMOTE_SHA}" ]; then
  exit 0
fi

SHORT_REMOTE="${REMOTE_SHA:0:7}"

CI_RESULT="$(python3 - "${REPO_SLUG}" "${REMOTE_SHA}" "${WORKFLOW_NAME}" <<'PY'
import json
import sys
import urllib.error
import urllib.request

repo_slug, head_sha, workflow_name = sys.argv[1], sys.argv[2], sys.argv[3]
url = f"https://api.github.com/repos/{repo_slug}/actions/runs?head_sha={head_sha}&per_page=10"
req = urllib.request.Request(url, headers={"User-Agent": "valorant-dwh-gitops-cd"})

try:
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.load(resp)
except (urllib.error.URLError, TimeoutError, ValueError) as exc:
    print(f"api_error:{exc}")
    sys.exit(0)

runs = [r for r in data.get("workflow_runs", []) if r.get("name") == workflow_name]
if not runs:
    print("pending:no_run_yet")
    sys.exit(0)

latest = max(runs, key=lambda r: r.get("run_number", 0))
status = latest.get("status") or ""
conclusion = latest.get("conclusion") or ""
if status != "completed":
    print(f"pending:{status}")
elif conclusion != "success":
    print(f"failed:{conclusion}")
else:
    print("success:ok")
PY
)"

STATE="${CI_RESULT%%:*}"
DETAIL="${CI_RESULT#*:}"

case "${STATE}" in
  pending)
    log "Waiting for CI (${DETAIL}) on ${SHORT_REMOTE}; skipping deploy this cycle."
    exit 0
    ;;
  failed)
    log "CI did not pass (${DETAIL}) for ${SHORT_REMOTE}; refusing to deploy."
    exit 0
    ;;
  api_error)
    log "WARNING: Could not verify CI status for ${SHORT_REMOTE} (${DETAIL}); will retry next cycle."
    exit 0
    ;;
  success)
    log "CI passed for ${SHORT_REMOTE}; running scripts/deploy_prod.sh..."
    "${PROJECT_DIR}/scripts/deploy_prod.sh"
    ;;
  *)
    log "WARNING: Unexpected CI check result '${CI_RESULT}' for ${SHORT_REMOTE}; skipping."
    exit 0
    ;;
esac
