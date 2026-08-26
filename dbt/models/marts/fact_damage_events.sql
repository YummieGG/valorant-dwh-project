-- models/marts/fact_damage_events.sql
-- Fix Unknown weapon_id → UUID placeholder (เหมือน Gold Layer)
-- คงชื่อคอลัมน์เดิม deal_headshots, deal_bodyshots, deal_legshots ตรงตาม Notebook
{{ config(materialized='table') }}

SELECT
    match_id,
    round_id,
    attacker_puuid,
    victim_puuid,
    -- Replace Unknown weapon_id with UUID placeholder
    CASE 
        WHEN weapon_id = 'Unknown' THEN '00000000-0000-0000-0000-000000000000'
        ELSE weapon_id
    END AS weapon_id,
    deal_headshots,
    deal_bodyshots,
    deal_legshots,
    damage
FROM {{ ref('stg_round_damage_events') }}
