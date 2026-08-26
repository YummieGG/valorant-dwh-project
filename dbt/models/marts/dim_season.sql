-- models/marts/dim_season.sql
-- Enriched with season_full_name, start_date, end_date (เหมือน Gold Layer Notebook)
{{ config(materialized='table') }}

WITH seasons AS (
    SELECT DISTINCT
        season_id,
        season_short
    FROM {{ ref('stg_matches') }}
    WHERE season_id IS NOT NULL
)

SELECT
    season_id,
    season_short,
    -- CASE WHEN mapping (เหมือน Pandas: SEASON_INFO.get(x, {}).get('season_full_name', 'Unknown'))
    CASE season_short
        WHEN 'e11a4' THEN 'Episode 11 Act 4'
        WHEN 'e10a3' THEN 'Episode 10 Act 3'
        ELSE 'Unknown'
    END AS season_full_name,
    CASE season_short
        WHEN 'e11a4' THEN '2026-06-24'::date
        WHEN 'e10a3' THEN '2025-04-22'::date
        ELSE NULL
    END AS start_date,
    CASE season_short
        WHEN 'e11a4' THEN '2026-08-18'::date
        WHEN 'e10a3' THEN '2025-06-10'::date
        ELSE NULL
    END AS end_date
FROM seasons
