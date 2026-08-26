-- models/staging/stg_kills.sql
-- Source: NB 09_kills
-- Extracts kill events with weapon and location data
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

-- Unnest kills array
unnested_kills AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'kills') AS kill_json
    FROM raw
)

SELECT DISTINCT
    match_id,
    (kill_json ->> 'time_in_round_in_ms')::int AS time_in_round_in_ms,
    (kill_json ->> 'time_in_match_in_ms')::int AS time_in_match_in_ms,
    (kill_json ->> 'round')::int AS round_id,
    (kill_json ->> 'secondary_fire_mode')::boolean AS secondary_fire_mode,
    
    -- Killer → Attacker (เหมือน Pandas: columns.str.replace("killer_","attacker_"))
    kill_json -> 'killer' ->> 'puuid' AS attacker_puuid,
    kill_json -> 'killer' ->> 'name' AS attacker_name,
    kill_json -> 'killer' ->> 'tag' AS attacker_tag,
    kill_json -> 'killer' ->> 'team' AS attacker_team,
    
    -- Victim
    kill_json -> 'victim' ->> 'puuid' AS victim_puuid,
    kill_json -> 'victim' ->> 'name' AS victim_name,
    kill_json -> 'victim' ->> 'tag' AS victim_tag,
    kill_json -> 'victim' ->> 'team' AS victim_team,
    
    -- Location
    (kill_json -> 'location' ->> 'x')::int AS location_x,
    (kill_json -> 'location' ->> 'y')::int AS location_y,
    
    -- Weapon (fillna logic เหมือน Pandas)
    COALESCE(kill_json -> 'weapon' ->> 'id', 'Unknown') AS weapon_id,
    -- Custom fill_weapon_name logic from Pandas
    CASE
        WHEN kill_json -> 'weapon' ->> 'name' IS NOT NULL THEN kill_json -> 'weapon' ->> 'name'
        WHEN LOWER(COALESCE(kill_json -> 'weapon' ->> 'type', '')) = 'melee' THEN 'Melee'
        WHEN LOWER(COALESCE(kill_json -> 'weapon' ->> 'type', '')) = 'ability' THEN 'Unknown Ability'
        WHEN LOWER(COALESCE(kill_json -> 'weapon' ->> 'type', '')) = 'bomb' THEN 'Bomb'
        ELSE 'Unknown'
    END AS weapon_name,
    COALESCE(kill_json -> 'weapon' ->> 'type', 'Unknown') AS weapon_type,
    
    -- Keep nested arrays for downstream models
    kill_json -> 'assistants' AS assistants_json,
    kill_json -> 'player_locations' AS player_locations_json
FROM unnested_kills
