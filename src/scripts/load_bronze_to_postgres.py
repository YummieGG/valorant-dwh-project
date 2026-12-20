import argparse
import json
import os
import shutil
import sys
from pathlib import Path

import psycopg2
from psycopg2.extras import Json
from prefect import task

BASE_DIR = Path(__file__).resolve().parent.parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.config import ARCHIVE_DIR, MATCHES_DIR, get_db_params


def get_db_connection():
    """Open a PostgreSQL connection using centralized configuration."""
    return psycopg2.connect(**get_db_params())


def create_table_if_not_exists(conn) -> None:
    """Ensure the bronze schema and raw_matches table exist."""
    with conn.cursor() as cur:
        cur.execute("CREATE SCHEMA IF NOT EXISTS bronze;")
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS bronze.raw_matches (
                match_id VARCHAR(255) PRIMARY KEY,
                source_system VARCHAR(64) NOT NULL DEFAULT 'henrik_v4',
                match_data JSONB NOT NULL,
                loaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
    conn.commit()


def _upsert_directory(
    cur,
    source_dir: Path,
    *,
    source_system: str = "henrik_v4",
    move_to_dir: Path | None = None,
) -> tuple[int, list[tuple[Path, Path]]]:
    """Upsert valid JSON match files from source_dir and return count plus pending moves."""
    if not source_dir.exists():
        return 0, []

    upserted_count = 0
    pending_moves: list[tuple[Path, Path]] = []
    for entry in sorted(source_dir.iterdir()):
        if not (entry.is_file() and entry.suffix == ".json"):
            continue

        try:
            with entry.open("r", encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Skipping corrupted file {entry.name}: {exc}")
            continue

        if not isinstance(data, dict):
            print(f"Skipping {entry.name}: Expected JSON object")
            continue

        match_id = data.get("metadata", {}).get("match_id")
        if not match_id:
            print(f"Skipping {entry.name}: No match_id found")
            continue

        cur.execute(
            """
            INSERT INTO bronze.raw_matches (match_id, source_system, match_data, loaded_at)
            VALUES (%s, %s, %s, CURRENT_TIMESTAMP)
            ON CONFLICT (match_id) DO UPDATE
            SET source_system = EXCLUDED.source_system,
                match_data = EXCLUDED.match_data,
                loaded_at = CURRENT_TIMESTAMP;
            """,
            (match_id, source_system, Json(data)),
        )
        upserted_count += 1
        if move_to_dir is not None:
            pending_moves.append((entry, move_to_dir / entry.name))

    return upserted_count, pending_moves


@task(retries=3, retry_delay_seconds=10, log_prints=True)
def load_json_to_db(include_archive: bool = False, source_system: str = "henrik_v4") -> int:
    """Load raw match JSON files into bronze.raw_matches using commit-before-archive."""
    has_matches = MATCHES_DIR.exists()
    has_archive = include_archive and ARCHIVE_DIR.exists()
    if not has_matches and not has_archive:
        print(f"Directory {MATCHES_DIR} does not exist. Skipping load.")
        return 0

    os.makedirs(ARCHIVE_DIR, exist_ok=True)
    conn = get_db_connection()
    files_loaded = 0
    try:
        create_table_if_not_exists(conn)
        pending_moves: list[tuple[Path, Path]] = []
        archive_count = 0
        matches_count = 0

        with conn.cursor() as cur:
            if has_archive:
                archive_count, _ = _upsert_directory(
                    cur, ARCHIVE_DIR, source_system=source_system, move_to_dir=None
                )

            if has_matches:
                matches_count, pending_moves = _upsert_directory(
                    cur, MATCHES_DIR, source_system=source_system, move_to_dir=ARCHIVE_DIR
                )

            # Commit database transaction first; only archive files after commit succeeds.
            conn.commit()

        for src_path, dst_path in pending_moves:
            shutil.move(str(src_path), str(dst_path))

        files_loaded = matches_count + archive_count
        print(
            f"Successfully committed {files_loaded} matches into bronze.raw_matches "
            f"({len(pending_moves)} newly archived)."
        )
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return files_loaded


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Load raw JSON matches into bronze.raw_matches.")
    parser.add_argument(
        "--include-archive",
        action="store_true",
        help="Also re-upsert JSON files already stored in data/raw_json/archive/.",
    )
    parser.add_argument(
        "--source-system",
        default="henrik_v4",
        help="Value recorded in bronze.raw_matches.source_system (default: henrik_v4).",
    )
    args = parser.parse_args()

    load_json_to_db.fn(include_archive=args.include_archive, source_system=args.source_system)
