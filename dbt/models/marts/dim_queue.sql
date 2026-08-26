-- models/marts/dim_queue.sql
{{ config(materialized='table') }}

SELECT DISTINCT
    queue_id,
    queue_name,
    queue_mode_type
FROM {{ ref('stg_matches') }}
WHERE queue_id IS NOT NULL
