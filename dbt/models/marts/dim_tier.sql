-- models/marts/dim_tier.sql
{{ config(materialized='table') }}

SELECT DISTINCT
    tier_id,
    tier_name
FROM {{ ref('stg_players_match_stats') }}
WHERE tier_id IS NOT NULL AND tier_name IS NOT NULL
