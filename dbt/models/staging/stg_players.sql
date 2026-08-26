-- models/staging/stg_players.sql
-- Source: NB 02_players + NB 03_players_metadata
-- Extracts unique player dimension data
{{ config(materialized='view') }}

WITH raw AS (
    SELECT * FROM {{ source('bronze', 'raw_matches') }}
),

-- Unnest players array (เหมือน Pandas: explode("players"))
unnested_players AS (
    SELECT 
        match_id,
        jsonb_array_elements(match_data -> 'players') AS player_json
    FROM raw
),

all_players AS (
    SELECT
        player_json ->> 'puuid' AS puuid,
        player_json ->> 'name' AS name,
        player_json ->> 'tag' AS tag,
        player_json ->> 'platform' AS platform,
        (player_json ->> 'account_level')::int AS account_level,
        player_json -> 'customization' ->> 'card' AS card,
        player_json -> 'customization' ->> 'title' AS title,
        -- fillna("Unknown") for preferred_level_border
        COALESCE(player_json -> 'customization' ->> 'preferred_level_border', 'Unknown') AS preferred_level_border
    FROM unnested_players
)

-- Dedup by puuid (เหมือน Pandas: drop_duplicates(subset="puuid"))
SELECT DISTINCT ON (puuid)
    puuid,
    name,
    tag,
    platform,
    account_level,
    card,
    title,
    preferred_level_border
FROM all_players
WHERE puuid IS NOT NULL
ORDER BY puuid
