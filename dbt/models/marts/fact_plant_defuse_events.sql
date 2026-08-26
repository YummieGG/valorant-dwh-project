-- models/marts/fact_plant_defuse_events.sql
-- UNION plant + defuse events (เหมือน Gold Layer: pd.concat([df_p, df_d]))
{{ config(materialized='table') }}

-- Plant events
SELECT
    match_id,
    round_id,
    plant_round_time_in_ms AS event_time_in_ms,
    plant_player_puuid AS player_puuid,
    'Plant' AS event_type,
    plant_site AS site,
    plant_location_x AS location_x,
    plant_location_y AS location_y
FROM {{ ref('stg_plant_events') }}

UNION ALL

-- Defuse events (site = NULL, เหมือน Gold Layer: df_d['site'] = None)
SELECT
    match_id,
    round_id,
    defuse_round_time_in_ms AS event_time_in_ms,
    defuse_player_puuid AS player_puuid,
    'Defuse' AS event_type,
    NULL AS site,
    defuse_location_x AS location_x,
    defuse_location_y AS location_y
FROM {{ ref('stg_defuse_events') }}
