-- models/staging/stg_kill_locations.sql
-- Source: NB 11_kills_location
-- Extracts player locations at moment of each kill
{{ config(materialized='view') }}

WITH kills AS (
    SELECT
        match_id,
        round_id,
        time_in_match_in_ms,
        player_locations_json
    FROM {{ ref('stg_kills') }}
    WHERE player_locations_json IS NOT NULL
      AND jsonb_array_length(player_locations_json) > 0
),

-- Unnest player_locations array
unnested_locations AS (
    SELECT
        match_id,
        round_id,
        time_in_match_in_ms,
        jsonb_array_elements(player_locations_json) AS loc_json
    FROM kills
)

SELECT DISTINCT
    match_id,
    round_id,
    loc_json -> 'player' ->> 'puuid' AS player_puuid,
    time_in_match_in_ms,
    (loc_json ->> 'view_radians')::numeric AS view_radians,
    (loc_json -> 'location' ->> 'x')::int AS location_x,
    (loc_json -> 'location' ->> 'y')::int AS location_y
FROM unnested_locations
-- dropna(subset=["player_puuid"]) (เหมือน Pandas)
WHERE loc_json -> 'player' ->> 'puuid' IS NOT NULL
