-- models/marts/dim_armor.sql
{{ config(materialized='table') }}

WITH round_stats AS (
    SELECT * FROM {{ ref('stg_round_stats') }}
),

rounds_data AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

-- Extract armor info from round stats JSON
unnested_rounds AS (
    SELECT
        jsonb_array_elements(match_data -> 'rounds') AS round_json
    FROM rounds_data
),

unnested_stats AS (
    SELECT
        jsonb_array_elements(round_json -> 'stats') AS stat_json
    FROM unnested_rounds
),

armors AS (
    SELECT DISTINCT
        COALESCE(stat_json -> 'economy' ->> 'armor_id', '0') AS armor_id,
        COALESCE(stat_json -> 'economy' ->> 'armor_name', 'No Armor') AS armor_name
    FROM unnested_stats
)

SELECT *
FROM armors
WHERE armor_id IS NOT NULL
