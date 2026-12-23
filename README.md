# Valorant Data Warehouse & Wrapped

[![CI](https://github.com/YummieGG/valorant-dwh-project/actions/workflows/ci.yml/badge.svg)](https://github.com/YummieGG/valorant-dwh-project/actions/workflows/ci.yml)

An end-to-end data engineering project that extracts Valorant match data, loads it into PostgreSQL with schema isolation, transforms it via `dbt` into a layered Star Schema (`bronze` → `seeds` → `staging` → `intermediate` → `marts`), and pairs it with a Riot-policy-compliant **Valorant Wrapped** web prototype deployed on AWS EC2.

> **Live Demo (AWS EC2 Free Plan — `ap-south-1`, Caddy HTTPS):** https://13-202-139-134.sslip.io *(Health: `/api/v1/health`)*  
> **Plans & Docs:** [Architecture Plan (`PLAN.md`)](./PLAN.md) · [Product Plan (`docs/VALORANT_WRAPPED_PLAN.md`)](./docs/VALORANT_WRAPPED_PLAN.md) · [AWS Deploy Guide (`docs/AWS_DEPLOY_GUIDE.md`)](./docs/AWS_DEPLOY_GUIDE.md) · [Wrapped Docs (`src/wrapped/README.md`)](./src/wrapped/README.md) · [Artwork (`src/wrapped/ARTWORK.md`)](./src/wrapped/ARTWORK.md)

## Tech Stack

- **Data Ingestion & Orchestration:** Python, Prefect 3
- **Data Warehouse:** PostgreSQL 15 (schema-isolated layers)
- **Data Transformation & Quality:** `dbt-postgres` (`dbt build`, seeds, source freshness, FK `relationships`, singular SQL tests)
- **Web Prototype:** FastAPI, Uvicorn, Vanilla JS/CSS, Canvas PNG export, Web Audio API
- **Infrastructure & CI/CD:** Docker & Docker Compose, Caddy (automatic Let's Encrypt / ZeroSSL HTTPS), AWS EC2 (`t4g.micro` Arm64 Graviton, Free Plan, cloud-init User Data, Security Groups), GitHub Actions CI + Pull-Based GitOps CD (CI-gated, zero-SSH, zero static keys)
- **Legacy Reference:** Pandas, Jupyter Notebook (`src/pandas_pipeline_legacy/`)

## Architecture Overview

### 1. Data Warehouse (Layered Medallion Pipeline)

```text
API (Henrik v4 / future Riot VAL-MATCH-V1)
  └─▶ Prefect Crawler (atomic state, Retry-After, configurable queue filter)
        └─▶ Transactional Bronze Loader (commit-before-archive, per-file error isolation)
              └─▶ PostgreSQL: bronze.raw_matches
                    └─▶ dbt build
                          ├── seeds.*         (seed_agent_roles, seed_seasons)
                          ├── staging.*       (13 views + source freshness check)
                          ├── intermediate.*  (int_player_match_outcomes: win/loss, KDA, HS%)
                          └── marts.*         (9 dims + 6 facts + FK & singular tests)
```

### 2. Valorant Wrapped Prototype (`src/wrapped/`)

A read-only, mobile-first 8-slide recap prototype currently backed by synthetic sample data until Riot production API access and RSO are approved:

- **Riot-Compliant Opt-In Lookup:** `POST /api/v1/profiles/lookup` accepts `Name#Tag` (out of URL logs) and resolves **only** opted-in public accounts. Private and unknown IDs return a uniform `403` Private Profile Gate (anti-enumeration), rate-limited to `20 req / 60s` per IP with bounded memory pruning.
- **Security Hardening:** Strict `Content-Security-Policy` (`default-src 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, non-root `appuser`, and `read_only: true` Compose container.
- **Interactive 8-Slide Story:** Cover lineup, signature agent, map rotation, 24h play rhythm clock, volume & win rate, **KDA & dynamic Peak Rank** showcase (color-matched glow), Mode/Agent/Map leaderboard, and collector share cards (`1200×630` post & `1080×1920` story PNGs).
- **Custom Card Art Picker:** Local-only assets across 4 categories — **Agents (30)**, **Maps (7)**, **Weapon Skins (15)**, and **In-Game Gimmicks & Full Rank Ladder (17)** — plus selectable backdrops (Obsidian, Armory, Night, or any map) behind transparent weapons/emblems.

## Project Structure

```text
valorant-dwh-project/
├── .github/workflows/ci.yml     # GitHub Actions CI (API tests, JS check, dbt parse, Compose & script checks)
├── .env.example                 # Environment variable template
├── Makefile                     # Developer shortcuts (up, load, dbt-build, wrapped)
├── PLAN.md                      # Data Engineering architecture refactoring plan
├── Caddyfile                    # Automatic HTTPS reverse proxy config (configurable via WRAPPED_DOMAIN)
├── Dockerfile.pipeline          # Container image for Prefect crawler, loader & dbt build
├── docker-compose.yml           # Local PostgreSQL 15 (+ healthcheck) & pgAdmin
├── docker-compose.wrapped.yml   # Hardened local container for Wrapped prototype
├── docker-compose.prod.yml      # Single-EC2 production Compose (postgres + wrapped-web + caddy + pipeline)
├── requirements.txt             # Pipeline dependencies
├── scripts/
│   ├── backup_postgres.sh       # Gzipped pg_dump + optional S3 upload via IAM Role
│   ├── deploy_prod.sh           # Flock-locked EC2 deploy script with healthcheck polling
│   ├── gitops_cd_sync.sh        # Pull-based, CI-gated GitOps CD cron watcher (zero-SSH)
│   ├── restore_postgres.sh      # Restore dump + verify bronze/marts row counts
│   └── run_daily_pipeline.sh    # Flock-protected daily EC2 cron runner (crawl -> load -> dbt -> backup)
├── tests/
│   └── test_wrapped_api.py      # FastAPI TestClient, anti-enumeration, rate-limit & asset tests
├── docs/
│   ├── AWS_DEPLOY_GUIDE.md      # Step-by-step AWS Free Plan EC2 deploy, backup & teardown guide
│   ├── VALORANT_WRAPPED_PLAN.md # Product roadmap & AWS Free Plan guardrails
│   └── riot-production-application-draft.md
├── dbt/
│   ├── dbt_project.yml          # Per-layer schema config (seeds/staging/intermediate/marts)
│   ├── profiles.yml             # env_var()-based dev/prod targets
│   ├── macros/                  # generate_schema_name.sql
│   ├── seeds/                   # seed_agent_roles.csv, seed_seasons.csv, schema.yml
│   ├── models/
│   │   ├── staging/             # 13 views + sources.yml (freshness SLA)
│   │   ├── intermediate/        # int_player_match_outcomes.sql + schema.yml
│   │   └── marts/               # 9 dim_* & 6 fact_* tables + FK relationship tests
│   └── tests/                   # Singular SQL data quality assertions
└── src/
    ├── config.py                # Centralized paths, API & DB env configuration
    ├── crawler/                 # prefect_crawler.py
    ├── scripts/                 # load_bronze_to_postgres.py
    ├── orchestration/           # main_flow.py (Extract -> Load -> dbt build)
    ├── wrapped/                 # FastAPI app, metrics, RiotMatchSource adapter, static UI & local art
    └── pandas_pipeline_legacy/  # Archived Pandas reference notebooks
```

## Quick Start

### 1. Configure Environment

```bash
cp .env.example .env
# Edit .env with your HENRIK_API key and optional crawler/DB overrides
```

### 2. Data Warehouse Pipeline

```bash
make up             # Start PostgreSQL 15 (port 5433) and pgAdmin (port 5050)
make load           # Load new JSON matches into bronze.raw_matches (commit-before-archive)
make load-archive   # Also re-upsert files already in data/raw_json/archive/
make dbt-build      # Run seeds, staging, intermediate, marts, and all 103 checks
make dbt-freshness  # Check bronze.raw_matches freshness SLA
make dbt-docs       # Generate and serve dbt lineage docs
```

Run the full scheduled orchestration flow:

```bash
python src/orchestration/main_flow.py
```

### 3. Valorant Wrapped Web Prototype

Run locally:

```bash
python -m pip install -r src/wrapped/requirements.txt
make wrapped
```

Or run in a hardened container:

```bash
docker compose -f docker-compose.wrapped.yml up --build
```

Open <http://127.0.0.1:8000> (API docs at <http://127.0.0.1:8000/docs>).

- Sample opted-in Riot IDs: `OrbitOne#SEA`, `VALKYRIE#BKK`, `KuroSentinel#TH1`
- Sample private Riot ID (blocked by `403` Private Profile Gate): `HiddenPilot#0000`
