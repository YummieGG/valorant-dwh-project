"""Read-only PostgreSQL repository for opted-in Valorant Wrapped profiles.

Activated only when WRAPPED_DATA_SOURCE=postgres. Strictly enforces the Riot
Games opt-in boundary by serving ONLY profiles present in
marts.wrapped_opt_in_profiles with is_public = TRUE and opted_in = TRUE, and
never exposing puuid or riot_id in public responses.
"""

from __future__ import annotations

import os
from datetime import timezone
from typing import Any

from .sample_repository import parse_riot_id


def _db_params() -> dict[str, str | int]:
    return {
        "host": os.getenv("POSTGRES_HOST", "localhost"),
        "port": int(os.getenv("POSTGRES_PORT", "5433")),
        "user": os.getenv("POSTGRES_USER", "postgres"),
        "password": os.getenv("POSTGRES_PASSWORD", "password"),
        "dbname": os.getenv("POSTGRES_DB", "valorant_db"),
    }


def _connect():
    import psycopg2

    return psycopg2.connect(**_db_params())


def _safe_metadata_from_row(row: tuple[Any, ...]) -> dict[str, Any]:
    slug, display_name, region, last_synced_at = row[:4]
    synced_iso = None
    if last_synced_at is not None:
        synced_iso = (
            last_synced_at.astimezone(timezone.utc).isoformat()
            if getattr(last_synced_at, "tzinfo", None)
            else last_synced_at.isoformat()
        )
    return {
        "slug": slug,
        "display_name": display_name,
        "region": region or "SEA",
        "is_sample": False,
        "coverage": {
            "last_synced_at": synced_iso,
            "complete": False,
            "note": "สรุปจากแมตช์ที่ดึงได้ในคลังข้อมูล PostgreSQL สำหรับบัญชีที่ยินยอม",
        },
    }


def public_profiles(*, conn=None) -> list[dict[str, Any]]:
    """Return opted-in, public profile metadata only (never puuid, riot_id, or match rows)."""
    owned = conn is None
    conn = conn or _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT slug, display_name, region, last_synced_at
                FROM marts.wrapped_opt_in_profiles
                WHERE is_public = TRUE AND opted_in = TRUE
                ORDER BY display_name ASC;
                """
            )
            return [_safe_metadata_from_row(row) for row in cur.fetchall()]
    finally:
        if owned:
            conn.close()


def lookup_public_profile_by_riot_id(riot_id: str, *, conn=None) -> dict[str, Any] | None:
    """Resolve a Riot ID (Name#Tag) ONLY if the account is public and opted-in."""
    normalized = parse_riot_id(riot_id)
    if normalized is None:
        return None
    canonical = f"{normalized[0]}#{normalized[1]}"

    owned = conn is None
    conn = conn or _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT slug, display_name, region, last_synced_at
                FROM marts.wrapped_opt_in_profiles
                WHERE is_public = TRUE
                  AND opted_in = TRUE
                  AND LOWER(TRIM(riot_id)) = %s
                LIMIT 1;
                """,
                (canonical,),
            )
            row = cur.fetchone()
            return _safe_metadata_from_row(row) if row else None
    finally:
        if owned:
            conn.close()


def public_profile(slug: str, *, conn=None) -> dict[str, Any] | None:
    """Return one opted-in public profile with internal match rows for yearly aggregation."""
    owned = conn is None
    conn = conn or _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT slug, display_name, region, timezone, last_synced_at, puuid
                FROM marts.wrapped_opt_in_profiles
                WHERE slug = %s AND is_public = TRUE AND opted_in = TRUE
                LIMIT 1;
                """,
                (slug,),
            )
            row = cur.fetchone()
            if row is None:
                return None

            p_slug, display_name, region, tz_name, last_synced_at, puuid = row
            cur.execute(
                """
                SELECT
                    f.match_id,
                    m.started_at,
                    m.queue_id,
                    COALESCE(q.queue_name, m.queue_id, 'Unknown') AS mode_name,
                    COALESCE(mp.map_name, 'Unknown') AS map_name,
                    COALESCE(a.agent_name, 'Unknown') AS agent_name,
                    ROUND(m.game_length_in_ms / 60000.0, 2) AS match_duration_minutes,
                    CASE
                        WHEN f.session_playtime_in_ms IS NOT NULL
                        THEN ROUND(f.session_playtime_in_ms / 60000.0, 2)
                        ELSE NULL
                    END AS player_playtime_minutes,
                    f.stats_kills,
                    f.stats_deaths,
                    f.stats_assists,
                    f.is_winner,
                    m.is_completed,
                    f.tier_id
                FROM marts.fact_player_match_performance f
                JOIN marts.fact_match_summary m ON f.match_id = m.match_id
                LEFT JOIN marts.dim_agent a ON f.agent_id = a.agent_id
                LEFT JOIN marts.dim_map mp ON m.map_id = mp.map_id
                LEFT JOIN marts.dim_queue q ON m.queue_id = q.queue_id
                WHERE f.puuid = %s
                ORDER BY m.started_at ASC;
                """,
                (puuid,),
            )
            matches = []
            for mrow in cur.fetchall():
                (
                    match_id,
                    started_at,
                    queue_id,
                    mode_name,
                    map_name,
                    agent_name,
                    match_duration_minutes,
                    player_playtime_minutes,
                    kills,
                    deaths,
                    assists,
                    is_winner,
                    is_completed,
                    tier_id,
                ) = mrow
                if started_at is None:
                    continue
                played_iso = (
                    started_at.isoformat()
                    if getattr(started_at, "tzinfo", None)
                    else f"{started_at.isoformat()}+07:00"
                )
                matches.append(
                    {
                        "match_id": match_id,
                        "played_at": played_iso,
                        "queue_id": queue_id,
                        "mode": mode_name,
                        "map": map_name,
                        "agent": agent_name,
                        "match_duration_minutes": float(match_duration_minutes) if match_duration_minutes is not None else None,
                        "player_playtime_minutes": float(player_playtime_minutes) if player_playtime_minutes is not None else None,
                        "kills": kills or 0,
                        "deaths": deaths or 0,
                        "assists": assists or 0,
                        "won": is_winner,
                        "completed": bool(is_completed),
                        "rank_tier_id": tier_id,
                    }
                )

            meta = _safe_metadata_from_row((p_slug, display_name, region, last_synced_at))
            meta["timezone"] = tz_name or "Asia/Bangkok"
            meta["matches"] = matches
            return meta
    finally:
        if owned:
            conn.close()
