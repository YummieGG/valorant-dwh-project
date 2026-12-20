import shutil
import subprocess
import sys
from pathlib import Path

from prefect import flow, task

BASE_DIR = Path(__file__).resolve().parent.parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.config import DBT_DIR
from src.crawler.prefect_crawler import valorant_crawler_flow
from src.scripts.load_bronze_to_postgres import load_json_to_db


def _resolve_dbt_command() -> list[str]:
    """Resolve the dbt CLI command from local .venv first, then system PATH."""
    venv_python = BASE_DIR / ".venv" / "bin" / "python"
    if venv_python.exists():
        return [str(venv_python), "-m", "dbt.cli.main"]

    system_dbt = shutil.which("dbt")
    if system_dbt:
        return [system_dbt]

    raise FileNotFoundError("Could not find 'dbt' in .venv or system PATH.")


@task(retries=2, retry_delay_seconds=15, log_prints=True)
def run_dbt_build() -> None:
    """Run dbt build (seeds, models, and tests in DAG order)."""
    dbt_cmd = _resolve_dbt_command()

    print(f"Running dbt build using {' '.join(dbt_cmd)}...")
    result = subprocess.run(
        [*dbt_cmd, "build", "--profiles-dir", "."],
        cwd=str(DBT_DIR),
        capture_output=True,
        text=True,
    )
    print(result.stdout)
    if result.returncode != 0:
        print(result.stderr)
        raise RuntimeError(f"dbt build failed with return code {result.returncode}")

    print("dbt build completed successfully.")


@flow(name="Valorant Auto Orchestration Flow", log_prints=True)
def main_orchestration_flow() -> None:
    print("Starting Automated Orchestration Pipeline...")

    # 1. Extract: Fetch raw match JSON payloads from API
    print("== Step 1: Extract ==")
    valorant_crawler_flow()

    # 2. Load: Upsert JSON into PostgreSQL (bronze.raw_matches)
    print("== Step 2: Load ==")
    load_json_to_db()

    # 3. Transform & Test: Run dbt build (seeds -> staging -> intermediate -> marts + tests)
    print("== Step 3: Transform & Test ==")
    run_dbt_build()

    print("Pipeline completed successfully!")


if __name__ == "__main__":
    print("Running initial execution right now...")
    main_orchestration_flow()

    print("Starting scheduler for future runs...")
    main_orchestration_flow.serve(
        name="valorant-daily-elt",
        cron="0 0 * * *",
    )
