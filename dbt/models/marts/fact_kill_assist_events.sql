-- models/marts/fact_kill_assist_events.sql
-- Unpivot assistants + victims into long format (เหมือน Gold Layer)
{{ config(materialized='table') }}

WITH kills AS (
    SELECT * FROM {{ ref('stg_kills') }}
),

assistants AS (
    SELECT * FROM {{ ref('stg_kill_assistants') }}
),

locations AS (
    SELECT * FROM {{ ref('stg_kill_locations') }}
),

-- 1. Assistants (event_type = 'Assistant')
assistant_events AS (
    SELECT
        a.match_id,
        a.round_id,
        a.time_in_match_in_ms,
        a.assistants_puuid AS player_puuid,
        'Assistant' AS event_type,
        a.victim_puuid AS target_puuid
    FROM assistants a
),

-- 2. Victims (event_type = 'Victim', target_puuid = NULL)
-- Source from kills (not assistants) so solo kills without assists are preserved.
victim_events AS (
    SELECT DISTINCT
        k.match_id,
        k.round_id,
        k.time_in_match_in_ms,
        k.victim_puuid AS player_puuid,
        'Victim' AS event_type,
        NULL::text AS target_puuid
    FROM kills k
    WHERE k.victim_puuid IS NOT NULL
),

-- Union all events
all_events AS (
    SELECT * FROM assistant_events
    UNION ALL
    SELECT * FROM victim_events
)

-- Left join with locations (เหมือน Gold Layer: pd.merge(..., how='left'))
SELECT
    e.match_id,
    e.round_id,
    e.time_in_match_in_ms,
    e.player_puuid,
    e.event_type,
    COALESCE(e.target_puuid, 'Unknown') AS target_puuid,
    COALESCE(CAST(l.location_x AS TEXT), 'Unknown') AS location_x,
    COALESCE(CAST(l.location_y AS TEXT), 'Unknown') AS location_y
FROM all_events e
LEFT JOIN locations l
    ON e.match_id = l.match_id
    AND e.round_id = l.round_id
    AND e.time_in_match_in_ms = l.time_in_match_in_ms
    AND e.player_puuid = l.player_puuid
