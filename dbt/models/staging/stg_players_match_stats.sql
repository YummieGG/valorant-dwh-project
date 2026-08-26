-- models/staging/stg_players_match_stats.sql
-- Source: NB 04_players_matches_stats
-- Extracts per-match player performance stats
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

unnested_players AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'players') AS p
    FROM raw
),

all_stats AS (
    SELECT
        match_id,
        p ->> 'puuid' AS puuid,
        p ->> 'team_id' AS team_id,
        p ->> 'party_id' AS party_id,
        (p ->> 'session_playtime_in_ms')::bigint AS session_playtime_in_ms,
        
        -- Agent
        p -> 'agent' ->> 'id' AS agent_id,
        p -> 'agent' ->> 'name' AS agent_name,
        
        -- Stats
        (p -> 'stats' ->> 'score')::int AS stats_score,
        (p -> 'stats' ->> 'kills')::int AS stats_kills,
        (p -> 'stats' ->> 'deaths')::int AS stats_deaths,
        (p -> 'stats' ->> 'assists')::int AS stats_assists,
        (p -> 'stats' ->> 'headshots')::int AS stats_headshots,
        (p -> 'stats' ->> 'bodyshots')::int AS stats_bodyshots,
        (p -> 'stats' ->> 'legshots')::int AS stats_legshots,
        (p -> 'stats' -> 'damage' ->> 'dealt')::int AS stats_damage_dealt,
        (p -> 'stats' -> 'damage' ->> 'received')::int AS stats_damage_received,
        
        -- Ability casts
        (p -> 'ability_casts' ->> 'grenade')::int AS ability_casts_grenade,
        (p -> 'ability_casts' ->> 'ability1')::int AS ability_casts_ability1,
        (p -> 'ability_casts' ->> 'ability2')::int AS ability_casts_ability2,
        (p -> 'ability_casts' ->> 'ultimate')::int AS ability_casts_ultimate,
        
        -- Tier
        (p -> 'tier' ->> 'id')::int AS tier_id,
        p -> 'tier' ->> 'name' AS tier_name,
        
        -- Behavior
        (p -> 'behavior' ->> 'afk_rounds')::numeric AS behavior_afk_rounds,
        (p -> 'behavior' -> 'friendly_fire' ->> 'incoming')::numeric AS behavior_friendly_fire_incoming,
        (p -> 'behavior' -> 'friendly_fire' ->> 'outgoing')::numeric AS behavior_friendly_fire_outgoing,
        (p -> 'behavior' ->> 'rounds_in_spawn')::numeric AS behavior_rounds_in_spawn,
        
        -- Economy
        (p -> 'economy' -> 'spent' ->> 'overall')::int AS economy_spent_overall,
        (p -> 'economy' -> 'spent' ->> 'average')::int AS economy_spent_average,
        (p -> 'economy' -> 'loadout_value' ->> 'overall')::int AS economy_loadout_value_overall,
        (p -> 'economy' -> 'loadout_value' ->> 'average')::int AS economy_loadout_value_average
    FROM unnested_players
)

-- Dedup (เหมือน Pandas: drop_duplicates(subset=["match_id", "puuid"]))
SELECT DISTINCT ON (match_id, puuid) *
FROM all_stats
WHERE match_id IS NOT NULL AND puuid IS NOT NULL
ORDER BY match_id, puuid
