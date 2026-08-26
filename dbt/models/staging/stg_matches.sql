-- models/staging/stg_matches.sql
-- Source: NB 01_metadata_matches
-- Extracts match metadata from raw_matches JSONB
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
)

SELECT DISTINCT ON (match_id)
    match_id,
    
    -- Timezone conversion: started_at → Asia/Bangkok (เหมือน Pandas: dt.tz_convert('Asia/Bangkok').dt.tz_localize(None))
    ((match_data -> 'metadata' ->> 'started_at')::timestamptz AT TIME ZONE 'Asia/Bangkok') AS started_at,
    
    -- loaded_at as _loaded_date
    loaded_at AS _loaded_date,
    
    -- Map info
    match_data -> 'metadata' -> 'map' ->> 'id' AS map_id,
    match_data -> 'metadata' -> 'map' ->> 'name' AS map_name,
    
    -- Game info
    match_data -> 'metadata' ->> 'game_version' AS game_version,
    (match_data -> 'metadata' ->> 'game_length_in_ms')::bigint AS game_length_in_ms,
    (match_data -> 'metadata' ->> 'is_completed')::boolean AS is_completed,
    
    -- Queue info
    match_data -> 'metadata' -> 'queue' ->> 'id' AS queue_id,
    match_data -> 'metadata' -> 'queue' ->> 'name' AS queue_name,
    match_data -> 'metadata' -> 'queue' ->> 'mode_type' AS queue_mode_type,
    
    -- Season info
    match_data -> 'metadata' -> 'season' ->> 'id' AS season_id,
    match_data -> 'metadata' -> 'season' ->> 'short' AS season_short,
    
    -- Other metadata
    match_data -> 'metadata' ->> 'platform' AS platform,
    match_data -> 'metadata' ->> 'region' AS region,
    
    -- fillna("Unknown") for cluster (เหมือน Pandas: metadata_matches_df["cluster"].fillna("Unknown"))
    COALESCE(match_data -> 'metadata' ->> 'cluster', 'Unknown') AS cluster
    
    -- Note: 'premier' column is intentionally excluded (เหมือน Pandas: drop(columns=["premier"]))
FROM raw
