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

from src.config import ARCHIVE_DIR, MATCHES_DIR, S3_BUCKET, S3_PREFIX, get_db_params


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


def _upsert_match_payload(cur, data: object, label: str, *, source_system: str = "henrik_v4") -> bool:
    """Validate and upsert a single decoded match JSON object into bronze.raw_matches."""
    if not isinstance(data, dict):
        print(f"Skipping {label}: Expected JSON object")
        return False

    match_id = data.get("metadata", {}).get("match_id")
    if not match_id:
        print(f"Skipping {label}: No match_id found")
        return False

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
    return True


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

        if _upsert_match_payload(cur, data, entry.name, source_system=source_system):
            upserted_count += 1
            if move_to_dir is not None:
                pending_moves.append((entry, move_to_dir / entry.name))

    return upserted_count, pending_moves


def _upsert_s3_prefix(
    cur,
    bucket: str,
    prefix: str,
    *,
    source_system: str = "henrik_v4",
    include_archive: bool = False,
    s3_client=None,
) -> tuple[int, list[tuple[str, str]]]:
    """Upsert valid JSON match objects from S3 and return count plus pending S3 archive moves."""
    if s3_client is None:
        import boto3

        s3_client = boto3.client("s3")

    normalized_prefix = prefix.strip("/")
    list_prefix = f"{normalized_prefix}/" if normalized_prefix else ""
    archive_prefix = f"{list_prefix}archive/"

    paginator = s3_client.get_paginator("list_objects_v2")
    upserted_count = 0
    pending_s3_moves: list[tuple[str, str]] = []

    for page in paginator.paginate(Bucket=bucket, Prefix=list_prefix):
        for obj in page.get("Contents", []):
            key = obj.get("Key", "")
            if not key.endswith(".json"):
                continue
            is_archived = key.startswith(archive_prefix)
            if is_archived and not include_archive:
                continue

            try:
                resp = s3_client.get_object(Bucket=bucket, Key=key)
                raw_bytes = resp["Body"].read()
                data = json.loads(raw_bytes.decode("utf-8"))
            except Exception as exc:
                print(f"Skipping corrupted S3 object s3://{bucket}/{key}: {exc}")
                continue

            if _upsert_match_payload(cur, data, f"s3://{bucket}/{key}", source_system=source_system):
                upserted_count += 1
                if not is_archived:
                    pending_s3_moves.append((key, f"{archive_prefix}{Path(key).name}"))

    return upserted_count, pending_s3_moves


@task(retries=3, retry_delay_seconds=10, log_prints=True)
def load_json_to_db(
    include_archive: bool = False,
    source_system: str = "henrik_v4",
    s3_bucket: str | None = None,
    s3_prefix: str | None = None,
) -> int:
    """Load raw match JSON files into bronze.raw_matches using commit-before-archive.

    Supports both local/EBS directories and AWS S3 (via EC2 IAM Role when S3_BUCKET is set).
    """
    resolved_bucket = (s3_bucket if s3_bucket is not None else S3_BUCKET).strip()
    resolved_prefix = (s3_prefix if s3_prefix is not None else S3_PREFIX).strip("/")

    has_matches = MATCHES_DIR.exists()
    has_archive = include_archive and ARCHIVE_DIR.exists()
    os.makedirs(ARCHIVE_DIR, exist_ok=True)

    conn = get_db_connection()
    files_loaded = 0
    s3_client = None
    try:
        create_table_if_not_exists(conn)
        pending_moves: list[tuple[Path, Path]] = []
        pending_s3_moves: list[tuple[str, str]] = []
        archive_count = 0
        matches_count = 0
        s3_count = 0

        with conn.cursor() as cur:
            if resolved_bucket:
                import boto3

                s3_client = boto3.client("s3")
                s3_count, pending_s3_moves = _upsert_s3_prefix(
                    cur,
                    resolved_bucket,
                    resolved_prefix,
                    source_system=source_system,
                    include_archive=include_archive,
                    s3_client=s3_client,
                )
            else:
                if has_archive:
                    archive_count, _ = _upsert_directory(
                        cur, ARCHIVE_DIR, source_system=source_system, move_to_dir=None
                    )
                if has_matches:
                    matches_count, pending_moves = _upsert_directory(
                        cur, MATCHES_DIR, source_system=source_system, move_to_dir=ARCHIVE_DIR
                    )

            # Commit database transaction first; only archive files/objects after commit succeeds.
            conn.commit()

        for src_path, dst_path in pending_moves:
            shutil.move(str(src_path), str(dst_path))

        if s3_client and pending_s3_moves:
            for src_key, dst_key in pending_s3_moves:
                s3_client.copy_object(
                    Bucket=resolved_bucket,
                    CopySource={"Bucket": resolved_bucket, "Key": src_key},
                    Key=dst_key,
                )
                s3_client.delete_object(Bucket=resolved_bucket, Key=src_key)

        files_loaded = matches_count + archive_count + s3_count
        archived_total = len(pending_moves) + len(pending_s3_moves)
        source_label = f"s3://{resolved_bucket}/{resolved_prefix}" if resolved_bucket else str(MATCHES_DIR)
        print(
            f"Successfully committed {files_loaded} matches from {source_label} "
            f"into bronze.raw_matches ({archived_total} newly archived)."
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
        help="Also re-upsert JSON files already stored in archive/.",
    )
    parser.add_argument(
        "--source-system",
        default="henrik_v4",
        help="Value recorded in bronze.raw_matches.source_system (default: henrik_v4).",
    )
    parser.add_argument(
        "--s3-bucket",
        default=None,
        help="Optional S3 bucket name to load from (defaults to S3_BUCKET env var).",
    )
    args = parser.parse_args()

    load_json_to_db.fn(
        include_archive=args.include_archive,
        source_system=args.source_system,
        s3_bucket=args.s3_bucket,
    )
