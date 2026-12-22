"""Centralized configuration and path definitions for the Valorant Data Warehouse."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DBT_DIR = BASE_DIR / "dbt"
DATA_DIR = BASE_DIR / "data"
RAW_JSON_DIR = DATA_DIR / "raw_json"
MATCHES_DIR = RAW_JSON_DIR / "matches"
ARCHIVE_DIR = RAW_JSON_DIR / "archive"
STATE_FILE = RAW_JSON_DIR / "crawler_state.json"
VISITED_FILE = RAW_JSON_DIR / "visited_puuids.json"

HENRIK_API_KEY = os.getenv("HENRIK_API")
DEFAULT_SEED_PUUID = os.getenv("DEFAULT_SEED_PUUID", "").strip()
DEFAULT_SEED_NAME = os.getenv("DEFAULT_SEED_NAME", "").strip()
DEFAULT_SEED_TAG = os.getenv("DEFAULT_SEED_TAG", "").strip()
DEFAULT_SEED_REGION = os.getenv("DEFAULT_SEED_REGION", "ap").strip() or "ap"
CRAWLER_QUEUE_FILTER = os.getenv("CRAWLER_QUEUE_FILTER", "").strip().lower()
S3_BUCKET = os.getenv("S3_BUCKET", "").strip()
S3_PREFIX = os.getenv("S3_PREFIX", "bronze/raw_matches").strip("/")


def get_db_params() -> dict[str, str | int]:
    """Return PostgreSQL connection parameters resolved from environment variables."""
    return {
        "host": os.getenv("POSTGRES_HOST", "localhost"),
        "port": int(os.getenv("POSTGRES_PORT", "5433")),
        "user": os.getenv("POSTGRES_USER", "postgres"),
        "password": os.getenv("POSTGRES_PASSWORD", "password"),
        "dbname": os.getenv("POSTGRES_DB", "valorant_db"),
    }
