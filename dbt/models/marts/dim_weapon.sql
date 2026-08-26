-- models/marts/dim_weapon.sql
-- Fix Unknown weapon_id → UUID placeholder (เหมือน Gold Layer: .replace('Unknown', UNKNOWN_UUID))
{{ config(materialized='table') }}

WITH weapons AS (
    SELECT DISTINCT
        CASE 
            WHEN weapon_id = 'Unknown' THEN '00000000-0000-0000-0000-000000000000'
            ELSE weapon_id
        END AS weapon_id,
        weapon_name,
        weapon_type
    FROM {{ ref('stg_kills') }}
    WHERE weapon_id IS NOT NULL
)

-- ใช้ DISTINCT ON เพื่อให้แน่ใจว่า weapon_id ไม่ซ้ำกัน (เช่น กรณี Unknown หลายประเภทถูกแปลงเป็น UUID เดียวกัน)
SELECT DISTINCT ON (weapon_id)
    weapon_id,
    weapon_name,
    weapon_type
FROM weapons
ORDER BY weapon_id, weapon_name
