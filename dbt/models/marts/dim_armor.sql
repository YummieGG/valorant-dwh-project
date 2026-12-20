-- models/marts/dim_armor.sql
{{ config(materialized='table') }}

SELECT '0' AS armor_id, 'No Armor' AS armor_name
UNION ALL
SELECT '4dec83d5-4902-9ab3-bed6-a7a390761157', 'Light Armor'
UNION ALL
SELECT '822bcab2-40a2-324e-c137-e09195ad7692', 'Heavy Armor'
UNION ALL
SELECT 'b1b9086d-41bd-a516-5d29-e3b34a6f1644', 'Regen Shield'
