-- models/marts/dim_date.sql
-- Generated date dimension (เหมือน Gold Layer Notebook)
{{ config(materialized='table') }}

WITH match_dates AS (
    SELECT DISTINCT
        started_at::date AS date_val
    FROM {{ ref('stg_matches') }}
    WHERE started_at IS NOT NULL
)

SELECT
    TO_CHAR(date_val, 'YYYYMMDD')::int AS date_key,
    date_val AS date,
    EXTRACT(YEAR FROM date_val)::int AS year,
    EXTRACT(MONTH FROM date_val)::int AS month,
    EXTRACT(DAY FROM date_val)::int AS day,
    EXTRACT(ISODOW FROM date_val)::int AS day_of_week,  -- 1=Mon, 7=Sun
    TO_CHAR(date_val, 'FMDay') AS day_name,
    CASE WHEN EXTRACT(ISODOW FROM date_val) >= 6 THEN 1 ELSE 0 END AS is_weekend,
    EXTRACT(QUARTER FROM date_val)::int AS quarter
FROM match_dates
ORDER BY date_key
