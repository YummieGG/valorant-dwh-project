"""Read the public sample profiles used by the prototype."""

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any


SAMPLE_FILE = Path(__file__).with_name("sample_profiles.json")
_TAG_LINE_RE = re.compile(r"^[A-Za-z0-9]{2,5}$")


def parse_riot_id(raw: str) -> tuple[str, str] | None:
    """Validate and normalize a Riot ID (Name#Tag) for case-insensitive matching."""
    if not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if cleaned.count("#") != 1:
        return None
    game_name, tag_line = cleaned.split("#", 1)
    game_name = game_name.strip()
    tag_line = tag_line.strip()
    if not (1 <= len(game_name) <= 16):
        return None
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in game_name):
        return None
    if not _TAG_LINE_RE.match(tag_line):
        return None
    return (game_name.casefold(), tag_line.casefold())


def _safe_public_metadata(profile: dict[str, Any]) -> dict[str, Any]:
    """Return safe public metadata only; never expose riot_id, puuid, or match rows."""
    return {
        "slug": profile["slug"],
        "display_name": profile["display_name"],
        "region": profile["region"],
        "is_sample": profile.get("is_sample", False),
        "coverage": profile.get("coverage", {}),
    }


def _profiles() -> tuple[dict[str, Any], ...]:
    return _read_profiles(SAMPLE_FILE, SAMPLE_FILE.stat().st_mtime_ns)


@lru_cache(maxsize=1)
def _read_profiles(path: Path, _revision: int) -> tuple[dict[str, Any], ...]:
    with path.open(encoding="utf-8") as file:
        payload = json.load(file)
    return tuple(payload.get("profiles", ()))


def public_profiles() -> list[dict[str, Any]]:
    """Return only opted-in, public profile metadata, never riot_id or match rows."""
    return [
        _safe_public_metadata(profile)
        for profile in _profiles()
        if profile.get("is_public") and profile.get("opted_in")
    ]


def lookup_public_profile_by_riot_id(riot_id: str) -> dict[str, Any] | None:
    """Resolve a Riot ID ONLY when the account is both opted_in and public."""
    normalized = parse_riot_id(riot_id)
    if normalized is None:
        return None
    for profile in _profiles():
        if not (profile.get("is_public") is True and profile.get("opted_in") is True):
            continue
        profile_riot_id = parse_riot_id(profile.get("riot_id", ""))
        if profile_riot_id == normalized:
            return _safe_public_metadata(profile)
    return None


def public_profile(slug: str) -> dict[str, Any] | None:
    """Return one public profile without riot_id (matches kept internal for aggregation)."""
    for profile in _profiles():
        if (
            profile.get("slug") == slug
            and profile.get("is_public")
            and profile.get("opted_in")
        ):
            return {
                "slug": profile["slug"],
                "display_name": profile["display_name"],
                "region": profile["region"],
                "timezone": profile.get("timezone", "Asia/Bangkok"),
                "is_sample": profile.get("is_sample", False),
                "coverage": profile.get("coverage", {}),
                "matches": profile.get("matches", []),
            }
    return None
