-- models/marts/dim_agent.sql
-- Enriched with agent_role mapping (เหมือน Gold Layer: AGENT_ROLES dictionary)
{{ config(materialized='table') }}

WITH agents AS (
    SELECT DISTINCT
        agent_id,
        agent_name
    FROM {{ ref('stg_players_match_stats') }}
    WHERE agent_id IS NOT NULL AND agent_name IS NOT NULL
)

SELECT
    agent_id,
    agent_name,
    -- CASE WHEN mapping (เหมือน Pandas: df_agent['agent_role'] = df_agent['agent_name'].map(AGENT_ROLES).fillna('Unknown'))
    CASE agent_name
        WHEN 'Jett' THEN 'Duelist'
        WHEN 'Raze' THEN 'Duelist'
        WHEN 'Phoenix' THEN 'Duelist'
        WHEN 'Reyna' THEN 'Duelist'
        WHEN 'Yoru' THEN 'Duelist'
        WHEN 'Neon' THEN 'Duelist'
        WHEN 'Iso' THEN 'Duelist'
        WHEN 'Waylay' THEN 'Duelist'
        WHEN 'Brimstone' THEN 'Controller'
        WHEN 'Viper' THEN 'Controller'
        WHEN 'Omen' THEN 'Controller'
        WHEN 'Astra' THEN 'Controller'
        WHEN 'Harbor' THEN 'Controller'
        WHEN 'Clove' THEN 'Controller'
        WHEN 'Sova' THEN 'Initiator'
        WHEN 'Breach' THEN 'Initiator'
        WHEN 'Skye' THEN 'Initiator'
        WHEN 'KAY/O' THEN 'Initiator'
        WHEN 'Fade' THEN 'Initiator'
        WHEN 'Gekko' THEN 'Initiator'
        WHEN 'Tejo' THEN 'Initiator'
        WHEN 'Miks' THEN 'Initiator'
        WHEN 'Sage' THEN 'Sentinel'
        WHEN 'Cypher' THEN 'Sentinel'
        WHEN 'Killjoy' THEN 'Sentinel'
        WHEN 'Chamber' THEN 'Sentinel'
        WHEN 'Deadlock' THEN 'Sentinel'
        WHEN 'Vyse' THEN 'Sentinel'
        WHEN 'Veto' THEN 'Sentinel'
        ELSE 'Unknown'
    END AS agent_role
FROM agents
