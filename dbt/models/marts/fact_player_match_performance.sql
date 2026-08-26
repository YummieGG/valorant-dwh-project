-- models/marts/fact_player_match_performance.sql
-- Player match performance with team_id as degenerate dimension
-- (เหมือน Gold Layer: df_perf['team_id'] = df_perf['party_id'].map(party_to_team).fillna('Unknown'))
{{ config(materialized='table') }}

WITH player_stats AS (
    SELECT * FROM {{ ref('stg_players_match_stats') }}
)

SELECT
    ps.match_id,
    ps.puuid,
    ps.party_id,
    -- team_id as degenerate dimension (fillna('Unknown'))
    COALESCE(ps.team_id, 'Unknown') AS team_id,
    ps.agent_id,
    ps.tier_id,
    ps.session_playtime_in_ms,
    ps.stats_score,
    ps.stats_kills,
    ps.stats_deaths,
    ps.stats_assists,
    ps.stats_headshots,
    ps.stats_bodyshots,
    ps.stats_legshots,
    ps.stats_damage_dealt,
    ps.stats_damage_received,
    ps.ability_casts_grenade,
    ps.ability_casts_ability1,
    ps.ability_casts_ability2,
    ps.ability_casts_ultimate,
    ps.behavior_afk_rounds,
    ps.behavior_friendly_fire_incoming,
    ps.behavior_friendly_fire_outgoing,
    ps.behavior_rounds_in_spawn
FROM player_stats ps
