-- models/staging/stg_defuse_events.sql
-- Source: NB 08_rounds_pd_players_locations
-- Extracts spike defuse events from rounds
{{ config(materialized='view') }}

WITH rounds AS (
    SELECT
        match_id,
        round_id,
        defuse_round_time_in_ms,
        defuse_location_x,
        defuse_location_y,
        defuse_player_puuid
    FROM {{ ref('stg_rounds') }}
    -- dropna(subset=['defuse_round_time_in_ms']) (เหมือน Pandas)
    WHERE defuse_round_time_in_ms IS NOT NULL
)

SELECT DISTINCT
    match_id,
    round_id,
    defuse_round_time_in_ms,
    defuse_location_x,
    defuse_location_y,
    defuse_player_puuid
FROM rounds
