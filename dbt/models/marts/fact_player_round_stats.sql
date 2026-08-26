-- models/marts/fact_player_round_stats.sql
-- Pass-through from staging (เหมือน Gold Layer: save_gold(df_round_stats, ...))
-- ไม่มีการ rename คอลัมน์ — ตรงตาม Notebook เป๊ะ
{{ config(materialized='table') }}

SELECT
    match_id,
    round_id,
    attacker_puuid,
    attacker_score,
    attacker_kills,
    stayed_in_spawn,
    received_penalty,
    was_afk,
    loadout_value,
    money_remaining,
    armor_id
FROM {{ ref('stg_round_stats') }}
