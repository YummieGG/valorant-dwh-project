import json
import os
import random
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

import requests

BASE_DIR = Path(__file__).resolve().parent.parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

os.environ["PREFECT_HOME"] = str(BASE_DIR / "src" / ".prefect")
from prefect import flow, task

from src.config import (
    ARCHIVE_DIR,
    CRAWLER_QUEUE_FILTER,
    DEFAULT_SEED_NAME,
    DEFAULT_SEED_PUUID,
    DEFAULT_SEED_REGION,
    DEFAULT_SEED_TAG,
    HENRIK_API_KEY,
    MATCHES_DIR,
    RAW_JSON_DIR,
    S3_BUCKET,
    S3_PREFIX,
    STATE_FILE,
    VISITED_FILE,
)


def _mirror_to_s3(payload: dict, filename: str) -> None:
    """Optionally upload raw match JSON to date-partitioned S3 Bronze prefix via IAM Role."""
    if not S3_BUCKET:
        return
    try:
        import boto3

        date_part = datetime.utcnow().strftime("%Y-%m-%d")
        key = f"{S3_PREFIX}/dt={date_part}/{filename}" if S3_PREFIX else f"dt={date_part}/{filename}"
        boto3.client("s3").put_object(
            Bucket=S3_BUCKET,
            Key=key,
            Body=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            ContentType="application/json",
        )
    except Exception as exc:
        print(f"Warning: S3 mirror failed for {filename} ({exc}); local file preserved.")


def _atomic_write_json(path: Path, payload: object, *, indent: int | None = None) -> None:
    """Write JSON atomically via temp file + os.replace to avoid corrupted state files."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
            json.dump(payload, tmp_file, ensure_ascii=False, indent=indent)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def _default_seed() -> dict:
    if not DEFAULT_SEED_PUUID:
        raise RuntimeError(
            "No crawler state found and DEFAULT_SEED_PUUID is not set in environment."
        )
    return {
        "last_seed_puuid": DEFAULT_SEED_PUUID,
        "last_seed_name": DEFAULT_SEED_NAME or "seed",
        "last_seed_tag": DEFAULT_SEED_TAG or "0000",
        "last_region": DEFAULT_SEED_REGION,
        "updated_at": datetime.now().isoformat(),
    }


def _parse_retry_after(value: str | None, fallback: int = 30) -> int:
    if not value:
        return fallback
    try:
        seconds = int(value)
    except ValueError:
        return fallback
    return max(1, min(300, seconds))


@task(log_prints=True)
def get_seed_puuid() -> tuple[str, str]:
    """Read the last crawler seed PUUID from state file or env default."""
    RAW_JSON_DIR.mkdir(parents=True, exist_ok=True)

    if STATE_FILE.exists() and STATE_FILE.stat().st_size > 0:
        try:
            with STATE_FILE.open("r", encoding="utf-8") as sf:
                state = json.load(sf)
            puuid = state.get("last_seed_puuid")
            region = state.get("last_region") or DEFAULT_SEED_REGION
            if puuid:
                print(
                    f"Loaded seed from state: {state.get('last_seed_name')}#"
                    f"{state.get('last_seed_tag')} (PUUID: {puuid})"
                )
                return puuid, region
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Warning: state file corrupted ({exc}); falling back to default seed.")

    seed = _default_seed()
    print(f"Using default seed from environment (PUUID: {seed['last_seed_puuid']})")
    return seed["last_seed_puuid"], seed["last_region"]


@task(log_prints=True)
def fetch_and_save_matches(puuid: str, region: str) -> dict:
    """Fetch matches from Henrik API, save new match JSON files, and choose next seed."""
    if not HENRIK_API_KEY:
        raise RuntimeError("HENRIK_API is not set in environment.")

    MATCHES_DIR.mkdir(parents=True, exist_ok=True)
    visited_puuids: set[str] = set()
    if VISITED_FILE.exists() and VISITED_FILE.stat().st_size > 0:
        try:
            with VISITED_FILE.open("r", encoding="utf-8") as vf:
                loaded = json.load(vf)
                if isinstance(loaded, list):
                    visited_puuids = set(loaded)
        except (OSError, json.JSONDecodeError):
            print("Warning: visited_puuids.json corrupted; starting fresh.")
    visited_puuids.add(puuid)

    url = f"https://api.henrikdev.xyz/valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size=30"
    headers = {"Authorization": HENRIK_API_KEY}

    response = None
    for attempt in range(1, 4):
        print(f"Requesting Henrik API for PUUID {puuid} (attempt {attempt}/3)")
        response = requests.get(url, headers=headers, timeout=15)
        if response.status_code == 429 and attempt < 3:
            wait_seconds = _parse_retry_after(response.headers.get("Retry-After"))
            print(f"Rate limited (429). Sleeping {wait_seconds}s per Retry-After...")
            time.sleep(wait_seconds)
            continue
        if response.status_code >= 500 and attempt < 3:
            wait_seconds = 5 * attempt
            print(f"Server error ({response.status_code}). Retrying in {wait_seconds}s...")
            time.sleep(wait_seconds)
            continue
        break

    assert response is not None
    if response.status_code == 404:
        print(f"Player PUUID {puuid} not found (404); resetting to default seed if configured.")
        return _default_seed() if DEFAULT_SEED_PUUID else {}
    if response.status_code in (400, 401, 403):
        raise RuntimeError(f"Non-retryable API error: HTTP {response.status_code}")
    if response.status_code != 200:
        raise RuntimeError(f"API error: HTTP {response.status_code}")

    data = response.json()
    matches = data.get("data", [])
    if not matches:
        print("No matches returned for this player.")
        return {}

    unvisited_players: dict[str, dict] = {}
    for match in matches:
        for player in match.get("players", []):
            p_uuid = player.get("puuid")
            if p_uuid and p_uuid not in visited_puuids:
                unvisited_players[p_uuid] = player

    next_seed: dict = {}
    candidates = list(unvisited_players.values()) or (matches[0].get("players", []) if matches else [])
    if candidates:
        chosen = random.choice(candidates)
        next_seed = {
            "last_seed_puuid": chosen.get("puuid"),
            "last_seed_name": chosen.get("name"),
            "last_seed_tag": chosen.get("tag"),
            "last_region": region,
            "updated_at": datetime.now().isoformat(),
        }
        label = "new" if unvisited_players else "fallback"
        print(
            f"Selected next {label} seed: {next_seed['last_seed_name']}#"
            f"{next_seed['last_seed_tag']}"
        )

    saved_count = 0
    sel_cols = ("metadata", "players", "teams", "rounds", "kills")
    for item in matches:
        queue_id = str(item.get("metadata", {}).get("queue", {}).get("id") or "").lower()
        if CRAWLER_QUEUE_FILTER and queue_id != CRAWLER_QUEUE_FILTER:
            continue

        match_id = item.get("metadata", {}).get("match_id")
        if not match_id:
            continue

        filename = f"matches_{match_id}.json"
        target_path = MATCHES_DIR / filename
        archive_path = ARCHIVE_DIR / filename
        if target_path.exists() or archive_path.exists():
            continue

        filtered = {col: item[col] for col in sel_cols if col in item}
        filtered["create_date"] = datetime.now().isoformat()
        _atomic_write_json(target_path, filtered, indent=4)
        _mirror_to_s3(filtered, filename)
        saved_count += 1

    print(f"Saved {saved_count} new match JSON files.")
    _atomic_write_json(VISITED_FILE, sorted(visited_puuids), indent=4)
    return next_seed


@task(log_prints=True)
def update_state(next_seed: dict) -> None:
    """Persist the next crawler seed atomically."""
    if next_seed:
        _atomic_write_json(STATE_FILE, next_seed)
        print(
            f"Updated state: {next_seed['last_seed_name']}#{next_seed['last_seed_tag']}"
        )


@flow(name="Valorant DWH Crawler Flow", log_prints=True)
def valorant_crawler_flow() -> None:
    """Main crawler flow."""
    puuid, region = get_seed_puuid()
    next_seed = fetch_and_save_matches(puuid, region)
    update_state(next_seed)


if __name__ == "__main__":
    valorant_crawler_flow()
