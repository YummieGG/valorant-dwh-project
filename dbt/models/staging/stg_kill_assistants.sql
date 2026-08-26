-- models/staging/stg_kill_assistants.sql
-- Source: NB 10_kills_assistants
-- Extracts kill assistant relationships
{{ config(materialized='view') }}

WITH kills AS (
    SELECT
        match_id,
        round_id,
        time_in_match_in_ms,
        victim_puuid,
        assistants_json
    FROM {{ ref('stg_kills') }}
    WHERE assistants_json IS NOT NULL
      AND jsonb_array_length(assistants_json) > 0
),

-- Unnest assistants array
unnested_assistants AS (
    SELECT
        match_id,
        round_id,
        time_in_match_in_ms,
        victim_puuid,
        jsonb_array_elements(assistants_json) AS assist_json
    FROM kills
)

SELECT DISTINCT
    match_id,
    round_id,
    time_in_match_in_ms,
    assist_json ->> 'puuid' AS assistants_puuid,
    victim_puuid
FROM unnested_assistants
WHERE assist_json ->> 'puuid' IS NOT NULL
  -- Validate: victim ≠ assistant (เหมือน Pandas validation)
  AND assist_json ->> 'puuid' != victim_puuid
