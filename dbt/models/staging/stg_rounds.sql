-- models/staging/stg_rounds.sql
-- Source: NB 06_rounds
-- Extracts round-level data from matches
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

unnested_rounds AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'rounds') AS round_json
    FROM raw
)

SELECT
    match_id,
    (round_json ->> 'id')::int AS round_id,
    round_json ->> 'result' AS result,
    round_json ->> 'ceremony' AS ceremony,
    round_json ->> 'winning_team' AS winning_team,
    
    -- Plant event data
    (round_json -> 'plant' ->> 'round_time_in_ms')::int AS plant_round_time_in_ms,
    round_json -> 'plant' ->> 'site' AS plant_site,
    (round_json -> 'plant' -> 'location' ->> 'x')::int AS plant_location_x,
    (round_json -> 'plant' -> 'location' ->> 'y')::int AS plant_location_y,
    round_json -> 'plant' -> 'player' ->> 'puuid' AS plant_player_puuid,
    
    -- Defuse event data
    (round_json -> 'defuse' ->> 'round_time_in_ms')::int AS defuse_round_time_in_ms,
    (round_json -> 'defuse' -> 'location' ->> 'x')::int AS defuse_location_x,
    (round_json -> 'defuse' -> 'location' ->> 'y')::int AS defuse_location_y,
    round_json -> 'defuse' -> 'player' ->> 'puuid' AS defuse_player_puuid,
    
    -- Keep nested arrays for downstream models
    round_json -> 'stats' AS stats_json,
    round_json -> 'plant' -> 'player_locations' AS plant_player_locations_json,
    round_json -> 'defuse' -> 'player_locations' AS defuse_player_locations_json
FROM unnested_rounds
