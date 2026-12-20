-- models/intermediate/int_player_match_outcomes.sql
-- Joins player match stats with match completion and team round scores to compute
-- outcome (Win/Loss/Draw/Incomplete), KDA ratio, and headshot percentage.
{{ config(materialized='view') }}

WITH player_stats AS (
    SELECT * FROM {{ ref('stg_players_match_stats') }}
),

matches AS (
    SELECT
        match_id,
        is_completed
    FROM {{ ref('stg_matches') }}
),

teams AS (
    SELECT
        match_id,
        blue_rounds_won,
        red_rounds_won
    FROM {{ ref('stg_teams') }}
),

joined AS (
    SELECT
        ps.match_id,
        ps.puuid,
        ps.party_id,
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
        ps.behavior_rounds_in_spawn,
        m.is_completed,
        CASE
            WHEN ps.team_id = 'Blue' THEN t.blue_rounds_won
            WHEN ps.team_id = 'Red' THEN t.red_rounds_won
            ELSE NULL
        END AS team_rounds_won,
        CASE
            WHEN ps.team_id = 'Blue' THEN t.red_rounds_won
            WHEN ps.team_id = 'Red' THEN t.blue_rounds_won
            ELSE NULL
        END AS opponent_rounds_won
    FROM player_stats ps
    LEFT JOIN matches m
        ON ps.match_id = m.match_id
    LEFT JOIN teams t
        ON ps.match_id = t.match_id
)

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
    CASE
        WHEN NOT COALESCE(is_completed, FALSE) THEN 'Incomplete'
        WHEN team_rounds_won IS NULL OR opponent_rounds_won IS NULL THEN 'Unknown'
        WHEN team_rounds_won > opponent_rounds_won THEN 'Win'
        WHEN team_rounds_won < opponent_rounds_won THEN 'Loss'
        ELSE 'Draw'
    END AS match_outcome,
    CASE
        WHEN NOT COALESCE(is_completed, FALSE) THEN NULL
        WHEN team_rounds_won IS NULL OR opponent_rounds_won IS NULL THEN NULL
        WHEN team_rounds_won > opponent_rounds_won THEN TRUE
        WHEN team_rounds_won < opponent_rounds_won THEN FALSE
        ELSE NULL
    END AS is_winner,
    ROUND(
        (stats_kills + stats_assists)::numeric / GREATEST(stats_deaths, 1),
        2
    ) AS kda_ratio,
    CASE
        WHEN (stats_headshots + stats_bodyshots + stats_legshots) > 0 THEN
            ROUND(
                stats_headshots::numeric * 100.0
                / (stats_headshots + stats_bodyshots + stats_legshots),
                2
            )
        ELSE 0.0
    END AS headshot_pct
FROM joined
