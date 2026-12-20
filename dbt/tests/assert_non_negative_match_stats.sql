-- Singular test: ensure core player match combat metrics are never negative
SELECT
    match_id,
    puuid,
    stats_kills,
    stats_deaths,
    stats_assists,
    stats_damage_dealt
FROM {{ ref('fact_player_match_performance') }}
WHERE stats_kills < 0
   OR stats_deaths < 0
   OR stats_assists < 0
   OR stats_damage_dealt < 0
