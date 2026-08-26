-- models/staging/stg_plant_events.sql
-- Source: NB 08_rounds_pd_players_locations
-- Extracts spike plant events from rounds
{{ config(materialized='view') }}

WITH rounds AS (
    SELECT
        match_id,
        round_id,
        plant_round_time_in_ms,
        plant_site,
        plant_location_x,
        plant_location_y,
        plant_player_puuid
    FROM {{ ref('stg_rounds') }}
    -- dropna(subset=['plant_round_time_in_ms']) (เหมือน Pandas)
    WHERE plant_round_time_in_ms IS NOT NULL
)

SELECT DISTINCT
    match_id,
    round_id,
    plant_round_time_in_ms,
    plant_site,
    plant_location_x,
    plant_location_y,
    plant_player_puuid
FROM rounds
