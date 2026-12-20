-- models/marts/dim_season.sql
-- Enriched with season metadata via dbt seed (seed_seasons)
{{ config(materialized='table') }}

WITH seasons AS (
    SELECT DISTINCT
        season_id,
        season_short
    FROM {{ ref('stg_matches') }}
    WHERE season_id IS NOT NULL
)

SELECT
    s.season_id,
    s.season_short,
    COALESCE(ss.season_full_name, 'Unknown') AS season_full_name,
    NULLIF(ss.start_date::text, '')::date AS start_date,
    NULLIF(ss.end_date::text, '')::date AS end_date
FROM seasons s
LEFT JOIN {{ ref('seed_seasons') }} ss
    ON s.season_short = ss.season_short
