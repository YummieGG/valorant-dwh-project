-- Singular test: ensure unique (match_id, puuid) grain in fact_player_match_performance
SELECT
    match_id,
    puuid,
    COUNT(*) AS row_count
FROM {{ ref('fact_player_match_performance') }}
GROUP BY match_id, puuid
HAVING COUNT(*) > 1
