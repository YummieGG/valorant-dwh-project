-- models/staging/stg_teams.sql
-- Source: NB 05_teams
-- Extracts team scores and pivots to match summary
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

-- Unnest teams array
unnested_teams AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'teams') AS team_json
    FROM raw
),

team_rows AS (
    SELECT
        match_id,
        team_json ->> 'team_id' AS team_id,
        (team_json -> 'rounds' ->> 'won')::int AS rounds_won,
        (team_json -> 'rounds' ->> 'lost')::int AS rounds_lost
    FROM unnested_teams
)

-- Pivot: Blue/Red → columns (เหมือน Pandas: pivot(index='match_id', columns='team_id', values='rounds_won'))
SELECT
    match_id,
    MAX(CASE WHEN team_id = 'Blue' THEN rounds_won END) AS blue_rounds_won,
    MAX(CASE WHEN team_id = 'Red' THEN rounds_won END) AS red_rounds_won
FROM team_rows
GROUP BY match_id
