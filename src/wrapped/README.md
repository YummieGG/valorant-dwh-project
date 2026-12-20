# Wrapped prototype

This folder contains a local, read-only prototype backed only by synthetic sample data. It does not sign in to Riot, call Henrik, make Riot API requests, or expose real player accounts. The opt-in dialog is a consent-flow preview only.

The recap is a mobile-first, 8-slide tactical-editorial story (`Obsidian #0F1923` · `Alabaster #ECE8E1` · `Radianite Red #FF4655`). Use the progress bar, previous/next controls, left/right arrow keys, or swipe gestures to move between slides. Start the story to auto-advance through the chapters (including automatic Mode → Agent → Map leaderboard cycling on slide seven). Pause or resume with the play control or `Space`, or browse manually with the arrows. With reduced motion enabled, slides advance manually and particle/kinetic VFX pause automatically.

The interface and generated share cards use locally hosted IBM Plex Sans (including condensed display widths) and IBM Plex Sans Thai fonts. Bundled font licenses are in `src/wrapped/static/fonts/`. See [Artwork](ARTWORK.md) for local illustration and asset details.

## Explore the story

- **Sample profiles & URL state:** Use the profile button to switch between sample SEA profiles (`Orbit One`, `VALKYRIE`, `KuroSentinel` — while `unlisted-pilot` with `opted_in: false` remains hidden from public endpoints) and report years (`2026`, `2025`), reflected in `?profile=<slug>&year=<year>`.
- **Tactical sound engine:** Audio is off by default and synthesized locally with Web Audio after explicit opt-in, including chapter-tuned ambient sub-drones during playback, dual-layer kinetic shutter transitions, and data-driven pitch sonification across weekday/monthly bars and the outward-radiating 24-hour polar radar clock.
- **Collector share cards:** Slide eight offers **Radianite**, **Alabaster**, and **Protocol** collector themes. Tap the card to preview a `1200 × 630` landscape post or a `1080 × 1920` 9:16 story with auto-fitted display names and a segmented win-rate bar, then download the PNG locally or share directly via the native Web Share API on supported mobile/desktop browsers.

## Run locally

From the repository root:

```bash
python -m pip install -r src/wrapped/requirements.txt
uvicorn wrapped.app:app --app-dir src --reload
```

Open <http://127.0.0.1:8000>. The API documentation is at <http://127.0.0.1:8000/docs>.

## Run in a container

From the repository root:

```bash
docker compose -f docker-compose.wrapped.yml up --build
```

Open <http://127.0.0.1:8000>. Stop the prototype with `docker compose -f docker-compose.wrapped.yml down`.

## Read-only prototype endpoints

- `GET /api/v1/health`
- `GET /api/v1/profiles`
- `POST /api/v1/profiles/lookup` (accepts `{"riot_id": "Name#Tag"}`; resolves **only** opted-in public accounts, never returns `riot_id` or match rows, and returns a uniform `403` `profile_private_or_not_opted_in` response for both private and unknown IDs to prevent account enumeration; rate-limited to 20 requests/60s per IP with `Retry-After`)
- `GET /api/v1/profiles/{slug}`
- `GET /api/v1/profiles/{slug}/wrapped/{year}`

### Security hardening

- **Private Profile Gate:** Sample opted-in Riot IDs are `OrbitOne#SEA`, `VALKYRIE#BKK`, and `KuroSentinel#TH1`. `HiddenPilot#0000` (`opted_in: false`) and unknown IDs are both blocked with the same `403` Private Profile Gate and prompt to preview the RSO opt-in flow.
- **POST lookup:** Keeps `Name#Tag` out of URL query strings, browser history, and access logs.
- **HTTP security headers:** Strict `Content-Security-Policy` (`default-src 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- **Container hardening:** Non-root `appuser` in `Dockerfile`, plus `read_only: true`, `tmpfs: [/tmp]`, and `no-new-privileges:true` in `docker-compose.wrapped.yml`.

`riot_match_source.py` contains the server-side `VAL-MATCH-V1` transport adapter. It reads `RIOT_API_KEY` only in the server process and is intentionally not wired into the sample endpoints until Riot production access and RSO consent are approved.
