-- models/marts/dim_weapon.sql
{{ config(materialized='table') }}

WITH weapons AS (
    SELECT DISTINCT
        COALESCE(stat_json -> 'economy' -> 'weapon' ->> 'id', '00000000-0000-0000-0000-000000000000') AS weapon_id,
        COALESCE(stat_json -> 'economy' -> 'weapon' ->> 'name', 'Unknown') AS weapon_name,
        COALESCE(stat_json -> 'economy' -> 'weapon' ->> 'type', 'Unknown') AS weapon_type
    FROM (
        SELECT jsonb_array_elements(match_data -> 'rounds') -> 'stats' AS stats_array
        FROM {{ source('bronze', 'raw_matches') }}
    ) r,
    jsonb_array_elements(r.stats_array) AS stat_json
    WHERE stat_json -> 'economy' -> 'weapon' ->> 'id' IS NOT NULL
)

SELECT DISTINCT ON (weapon_id)
    weapon_id,
    weapon_name,
    weapon_type
FROM weapons
UNION ALL
SELECT '00000000-0000-0000-0000-000000000000', 'Unknown', 'Unknown'
WHERE NOT EXISTS (SELECT 1 FROM weapons WHERE weapon_id = '00000000-0000-0000-0000-000000000000')
ORDER BY weapon_id, weapon_name
