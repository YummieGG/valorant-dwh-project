-- models/marts/fact_player_match_performance.sql
-- Player match performance fact table sourced from int_player_match_outcomes
{{ config(materialized='table') }}

SELECT
    match_id,
    puuid,
    party_id,
    team_id,
    agent_id,
    tier_id,
    session_playtime_in_ms,
    stats_score,
    stats_kills,
    stats_deaths,
    stats_assists,
    stats_headshots,
    stats_bodyshots,
    stats_legshots,
    stats_damage_dealt,
    stats_damage_received,
    ability_casts_grenade,
    ability_casts_ability1,
    ability_casts_ability2,
    ability_casts_ultimate,
    behavior_afk_rounds,
    behavior_friendly_fire_incoming,
    behavior_friendly_fire_outgoing,
    behavior_rounds_in_spawn,
    team_rounds_won,
    opponent_rounds_won,
    match_outcome,
    is_winner,
    kda_ratio,
    headshot_pct
FROM {{ ref('int_player_match_outcomes') }}
