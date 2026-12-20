-- models/marts/dim_agent.sql
-- Enriched with agent_role mapping via dbt seed (seed_agent_roles)
{{ config(materialized='table') }}

WITH agents AS (
    SELECT DISTINCT
        agent_id,
        agent_name
    FROM {{ ref('stg_players_match_stats') }}
    WHERE agent_id IS NOT NULL AND agent_name IS NOT NULL
)

SELECT
    a.agent_id,
    a.agent_name,
    COALESCE(r.agent_role, 'Unknown') AS agent_role
FROM agents a
LEFT JOIN {{ ref('seed_agent_roles') }} r
    ON a.agent_name = r.agent_name
