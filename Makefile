.PHONY: up down load load-archive dbt-build dbt-freshness dbt-docs wrapped

up:
	docker compose up -d

down:
	docker compose down

load:
	.venv/bin/python src/scripts/load_bronze_to_postgres.py

load-archive:
	.venv/bin/python src/scripts/load_bronze_to_postgres.py --include-archive

dbt-build:
	cd dbt && ../.venv/bin/python -m dbt.cli.main build --profiles-dir .

dbt-freshness:
	cd dbt && ../.venv/bin/python -m dbt.cli.main source freshness --profiles-dir .

dbt-docs:
	cd dbt && ../.venv/bin/python -m dbt.cli.main docs generate --profiles-dir . && ../.venv/bin/python -m dbt.cli.main docs serve --profiles-dir .

wrapped:
	uvicorn wrapped.app:app --app-dir src --reload
