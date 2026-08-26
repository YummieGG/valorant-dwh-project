-- models/marts/fact_match_summary.sql
-- Join matches + teams scores (เหมือน Gold Layer: pd.merge(df_matches, df_summary, on='match_id'))
{{ config(materialized='table') }}

SELECT
    m.match_id,
    m.map_id,
    m.queue_id,
    m.season_id,
    m.game_version,
    m.game_length_in_ms,
    m.started_at,
    m.is_completed,
    m.platform,
    m.cluster,
    -- date_key FK (เหมือน Gold Layer: pd.to_datetime(started_at).dt.strftime('%Y%m%d').astype(int))
    TO_CHAR(m.started_at::date, 'YYYYMMDD')::int AS date_key,
    t.blue_rounds_won,
    t.red_rounds_won
    -- Note: _loaded_date intentionally excluded (เหมือน Gold Layer: drop(columns=['_loaded_date']))
FROM {{ ref('stg_matches') }} m
LEFT JOIN {{ ref('stg_teams') }} t
    ON m.match_id = t.match_id
