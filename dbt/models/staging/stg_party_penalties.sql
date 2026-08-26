-- models/staging/stg_party_penalties.sql
-- Source: NB 12_party_penaltys
-- Extracts party RR penalties and joins with team_id
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

-- Unnest party_rr_penaltys array
unnested_penalties AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'metadata' -> 'party_rr_penaltys') AS penalty_json
    FROM raw
    WHERE match_data -> 'metadata' -> 'party_rr_penaltys' IS NOT NULL
),

penalties AS (
    SELECT DISTINCT
        match_id,
        penalty_json ->> 'party_id' AS party_id,
        (penalty_json ->> 'penalty')::numeric AS penalty
    FROM unnested_penalties
),

-- Get team_id from players (เหมือน Pandas: merge with players_stats_matches for team_id)
party_teams AS (
    SELECT DISTINCT
        match_id,
        party_id,
        team_id
    FROM {{ ref('stg_players_match_stats') }}
    WHERE match_id IS NOT NULL AND party_id IS NOT NULL
)

-- Left join to get team_id (เหมือน Pandas: pd.merge on ['match_id', 'party_id'])
SELECT DISTINCT
    pt.match_id,
    pt.party_id,
    pt.team_id,
    COALESCE(p.penalty, 0) AS penalty
FROM party_teams pt
LEFT JOIN penalties p
    ON pt.match_id = p.match_id
    AND pt.party_id = p.party_id
