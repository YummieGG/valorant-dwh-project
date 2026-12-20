"""Pure aggregation logic for a single profile and report year."""

from collections import Counter
from datetime import datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


WEEKDAYS = ("จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์")
TIME_PERIODS = (
    ("กลางคืน", 0, 6),
    ("เช้า", 6, 12),
    ("บ่าย", 12, 18),
    ("ค่ำ", 18, 24),
)
PERIOD_ORDER = {name: idx for idx, (name, _, _) in enumerate(TIME_PERIODS)}
RANK_TIERS: dict[int, str] = {
    3: "Iron 1", 4: "Iron 2", 5: "Iron 3",
    6: "Bronze 1", 7: "Bronze 2", 8: "Bronze 3",
    9: "Silver 1", 10: "Silver 2", 11: "Silver 3",
    12: "Gold 1", 13: "Gold 2", 14: "Gold 3",
    15: "Platinum 1", 16: "Platinum 2", 17: "Platinum 3",
    18: "Diamond 1", 19: "Diamond 2", 20: "Diamond 3",
    21: "Ascendant 1", 22: "Ascendant 2", 23: "Ascendant 3",
    24: "Immortal 1", 25: "Immortal 2", 26: "Immortal 3",
    27: "Radiant",
}


def _rank_icon_file(rank_name: str) -> str:
    family = rank_name.split()[0].lower()
    if family == "radiant":
        return "tier-radiant.png"
    return f"tier-{family}-3.png"


def _local_datetime(value: str, timezone_name: str) -> datetime:
    try:
        local_zone = ZoneInfo(timezone_name)
    except ZoneInfoNotFoundError:
        local_zone = ZoneInfo("Asia/Bangkok")

    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(local_zone)


def _ranked_counts(counter: Counter[str], total: int) -> list[dict[str, Any]]:
    return [
        {
            "name": name,
            "matches": count,
            "share_pct": round(count / total * 100, 1) if total else 0.0,
        }
        for name, count in sorted(counter.items(), key=lambda item: (-item[1], item[0]))
    ]


def build_wrapped(profile: dict[str, Any], year: int) -> dict[str, Any]:
    """Aggregate a public profile without exposing its match-level records."""
    timezone_name = profile.get("timezone", "Asia/Bangkok")
    local_matches = []
    for match in profile.get("matches", []):
        try:
            played_at = _local_datetime(match["played_at"], timezone_name)
        except (KeyError, TypeError, ValueError):
            continue
        if played_at.year == year:
            local_matches.append((match, played_at))

    total_matches = len(local_matches)
    agents: Counter[str] = Counter()
    maps: Counter[str] = Counter()
    modes: Counter[str] = Counter()
    weekdays: Counter[int] = Counter()
    hours: Counter[int] = Counter()
    months: Counter[int] = Counter()
    agent_results: Counter[tuple[str, bool]] = Counter()
    map_results: Counter[tuple[str, bool]] = Counter()
    periods: Counter[str] = Counter()
    active_days: set[str] = set()
    total_minutes = 0.0
    uses_estimated_duration = False
    total_kills = total_deaths = total_assists = 0
    completed_results: list[bool] = []
    peak_tier_id: int | None = None

    for match, played_at in local_matches:
        agent = match.get("agent") or "Unknown"
        map_name = match.get("map") or "Unknown"
        mode = match.get("mode") or match.get("queue_id") or "Unknown"
        agents[agent] += 1
        maps[map_name] += 1
        modes[mode] += 1
        weekdays[played_at.weekday()] += 1
        hours[played_at.hour] += 1
        months[played_at.month] += 1
        active_days.add(played_at.date().isoformat())

        for period_name, start_hour, end_hour in TIME_PERIODS:
            if start_hour <= played_at.hour < end_hour:
                periods[period_name] += 1
                break

        player_minutes = match.get("player_playtime_minutes")
        if player_minutes is None:
            player_minutes = match.get("match_duration_minutes")
            uses_estimated_duration = uses_estimated_duration or player_minutes is not None
        if isinstance(player_minutes, (int, float)) and player_minutes > 0:
            total_minutes += player_minutes

        if match.get("completed") and isinstance(match.get("won"), bool):
            completed_results.append(match["won"])
            agent_results[agent, match["won"]] += 1
            map_results[map_name, match["won"]] += 1
        if match.get("completed"):
            total_kills += int(match.get("kills") or 0)
            total_deaths += int(match.get("deaths") or 0)
            total_assists += int(match.get("assists") or 0)

        tier_id = match.get("rank_tier_id")
        if isinstance(tier_id, int) and tier_id in RANK_TIERS:
            if peak_tier_id is None or tier_id > peak_tier_id:
                peak_tier_id = tier_id

    agent_breakdown = _ranked_counts(agents, total_matches)
    map_breakdown = _ranked_counts(maps, total_matches)
    mode_breakdown = _ranked_counts(modes, total_matches)
    for rows, outcomes in ((agent_breakdown, agent_results), (map_breakdown, map_results)):
        for row in rows:
            won = outcomes[row["name"], True]
            decided = won + outcomes[row["name"], False]
            row["win_rate_pct"] = round(won / decided * 100, 1) if decided else None
    wins = sum(completed_results)
    losses = len(completed_results) - wins

    sorted_dates = sorted(active_days)
    coverage = dict(profile.get("coverage") or {})
    if coverage.get("year") != year:
        if sorted_dates:
            coverage = {
                "year": year,
                "from": sorted_dates[0],
                "to": sorted_dates[-1],
                "last_synced_at": coverage.get("last_synced_at"),
                "complete": False,
                "note": "ข้อมูลจำลองเพื่อแสดงต้นแบบ ไม่ใช่ประวัติจริงของบัญชีผู้เล่น",
            }
        else:
            coverage = {
                "year": year,
                "from": None,
                "to": None,
                "last_synced_at": None,
                "complete": False,
                "note": "ยังไม่มีข้อมูลตัวอย่างสำหรับปีนี้",
            }
    else:
        coverage.setdefault("from", sorted_dates[0] if sorted_dates else None)
        coverage.setdefault("to", sorted_dates[-1] if sorted_dates else None)

    busiest_weekday = (
        WEEKDAYS[min(weekdays, key=lambda idx: (-weekdays[idx], idx))]
        if weekdays
        else None
    )
    favorite_period = (
        min(periods, key=lambda name: (-periods[name], PERIOD_ORDER.get(name, 99)))
        if periods
        else None
    )

    return {
        "profile": {
            "slug": profile["slug"],
            "display_name": profile["display_name"],
            "region": profile.get("region", "SEA"),
            "is_sample": bool(profile.get("is_sample", False)),
        },
        "year": year,
        "timezone": timezone_name,
        "coverage": {
            "year": coverage.get("year", year),
            "from": coverage.get("from"),
            "to": coverage.get("to"),
            "last_synced_at": coverage.get("last_synced_at"),
            "complete": bool(coverage.get("complete", False)),
            "note": coverage.get("note"),
            "retrieved_match_count": total_matches,
        },
        "totals": {
            "matches": total_matches,
            "active_days": len(active_days),
            "playtime_minutes": round(total_minutes),
            "playtime_hours": round(total_minutes / 60, 1),
            "playtime_is_estimated": uses_estimated_duration,
        },
        "highlights": {
            "top_agent": agent_breakdown[0] if agent_breakdown else None,
            "top_map": map_breakdown[0] if map_breakdown else None,
            "top_mode": mode_breakdown[0] if mode_breakdown else None,
            "busiest_weekday": busiest_weekday,
            "favorite_play_period": favorite_period,
            "peak_rank": (
                {
                    "tier_id": peak_tier_id,
                    "name": RANK_TIERS[peak_tier_id],
                    "icon": f"/static/art/gimmicks/{_rank_icon_file(RANK_TIERS[peak_tier_id])}",
                }
                if peak_tier_id is not None
                else None
            ),
        },
        "results": {
            "decided_matches": len(completed_results),
            "wins": wins,
            "losses": losses,
            "win_rate_pct": round(wins / len(completed_results) * 100, 1)
            if completed_results
            else None,
            "kills": total_kills,
            "deaths": total_deaths,
            "assists": total_assists,
            "completed_matches": sum(bool(m.get("completed")) for m, _ in local_matches),
            "kda_ratio": round((total_kills + total_assists) / total_deaths, 2)
            if total_deaths
            else None,
        },
        "breakdowns": {
            "agents": agent_breakdown,
            "maps": map_breakdown,
            "modes": mode_breakdown,
            "weekdays": [weekdays[i] for i in range(7)],
            "hours": [hours[i] for i in range(24)],
            "months": [months[i] for i in range(1, 13)],
            "periods": dict(periods),
        },
    }
