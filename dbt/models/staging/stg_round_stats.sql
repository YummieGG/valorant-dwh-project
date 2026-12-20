-- models/staging/stg_round_stats.sql
-- Source: NB 07_rounds_stats
-- Extracts per-player round stats (economy, score, loadout)
{{ config(materialized='view') }}

WITH rounds AS (
    SELECT match_id, round_id, stats_json
    FROM {{ ref('stg_rounds') }}
),

-- Unnest stats array per round (nested 2 levels deep)
unnested_stats AS (
    SELECT
        match_id,
        round_id,
        jsonb_array_elements(stats_json) AS stat_json
    FROM rounds
    WHERE stats_json IS NOT NULL
),

all_stats AS (
    SELECT
        match_id,
        round_id,
        stat_json -> 'player' ->> 'puuid' AS attacker_puuid,
        (stat_json -> 'stats' ->> 'score')::int AS attacker_score,
        (stat_json -> 'stats' ->> 'kills')::int AS attacker_kills,
        (stat_json ->> 'stayed_in_spawn')::boolean AS stayed_in_spawn,
        (stat_json ->> 'received_penalty')::boolean AS received_penalty,
        (stat_json ->> 'was_afk')::boolean AS was_afk,
        (stat_json -> 'economy' ->> 'loadout_value')::int AS loadout_value,
        (stat_json -> 'economy' ->> 'remaining')::int AS money_remaining,
        -- fillna: armor_id → '0' (เหมือน Pandas: fillna("0"))
        COALESCE(stat_json -> 'economy' -> 'armor' ->> 'id', '0') AS armor_id
    FROM unnested_stats
)

SELECT DISTINCT ON (match_id, round_id, attacker_puuid) *
FROM all_stats
WHERE match_id IS NOT NULL AND round_id IS NOT NULL AND attacker_puuid IS NOT NULL
ORDER BY match_id, round_id, attacker_puuid
