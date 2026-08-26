-- models/marts/dim_player.sql
{{ config(materialized='table') }}

SELECT
    puuid,
    name,
    tag,
    platform,
    account_level,
    card,
    title,
    preferred_level_border
FROM {{ ref('stg_players') }}
