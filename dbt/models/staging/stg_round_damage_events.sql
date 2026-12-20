-- models/staging/stg_round_damage_events.sql
-- Source: NB 07_rounds_stats (damage_events)
-- Extracts damage events (nested 3 levels: rounds → stats → damage_events)
{{ config(materialized='view') }}

WITH rounds AS (
    SELECT match_id, round_id, stats_json
    FROM {{ ref('stg_rounds') }}
),

-- Level 1: Unnest stats per round
unnested_stats AS (
    SELECT
        match_id,
        round_id,
        jsonb_array_elements(stats_json) AS stat_json
    FROM rounds
    WHERE stats_json IS NOT NULL
),

-- Level 2: Unnest damage_events per player-round
unnested_damage AS (
    SELECT
        match_id,
        round_id,
        stat_json -> 'player' ->> 'puuid' AS attacker_puuid,
        COALESCE(stat_json -> 'economy' -> 'weapon' ->> 'id', 'Unknown') AS weapon_id,
        jsonb_array_elements(stat_json -> 'damage_events') AS dmg_json
    FROM unnested_stats
    WHERE stat_json -> 'damage_events' IS NOT NULL
      AND jsonb_array_length(stat_json -> 'damage_events') > 0
)

SELECT DISTINCT
    match_id,
    round_id,
    attacker_puuid,
    -- victim info
    COALESCE(dmg_json -> 'player' ->> 'puuid', 'Unknown') AS victim_puuid,
    weapon_id,
    -- fillna(0) for shots and damage (เหมือน Pandas: fillna(0.0))
    COALESCE((dmg_json ->> 'headshots')::int, 0) AS deal_headshots,
    COALESCE((dmg_json ->> 'bodyshots')::int, 0) AS deal_bodyshots,
    COALESCE((dmg_json ->> 'legshots')::int, 0) AS deal_legshots,
    COALESCE((dmg_json ->> 'damage')::int, 0) AS damage
FROM unnested_damage
WHERE match_id IS NOT NULL
  AND attacker_puuid IS NOT NULL
