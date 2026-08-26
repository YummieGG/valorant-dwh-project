-- models/marts/dim_map.sql
{{ config(materialized='table') }}

SELECT DISTINCT
    map_id,
    map_name
FROM {{ ref('stg_matches') }}
WHERE map_id IS NOT NULL
