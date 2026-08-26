# Valorant Data Warehouse 🎮

An end-to-end data engineering project that extracts Valorant match data, loads it into a local data warehouse, and transforms it into a Star Schema for analytics, BI dashboards, and web applications.

## 🛠️ Tech Stack

- **Data Ingestion & Orchestration:** Python, Prefect
- **Data Warehouse:** PostgreSQL
- **Data Transformation:** dbt (Data Build Tool)
- **Infrastructure:** Docker & Docker Compose
- **Legacy Processing (Reference):** Pandas, Jupyter Notebook

## 🏗️ Data Architecture (Medallion Architecture)

The data pipeline follows the Medallion Architecture pattern:

1. **Bronze Layer (Raw):** Python crawler fetches match data from the Henrik API and saves them as raw JSON files.
2. **Silver Layer (Staging):** A Python script loads the JSON files into a PostgreSQL `raw_matches` table. `dbt` then cleanses, flattens, casts data types, and standardizes the data.
3. **Gold Layer (Marts):** `dbt` transforms the cleansed data into a **Star Schema** consisting of **9 Dimension tables** (e.g., Maps, Agents, Players, Weapons) and **6 Fact tables** (e.g., Match Summaries, Kill/Assist Events, Damage Events).

## 📂 File Structure

```text
valorant/
├── data/                             # Local data storage (Ignored in git)
│   ├── raw_json/                     # Raw JSON payloads from the API (Bronze)
│   ├── pandas_silver_csv/            # Legacy Silver layer CSVs
│   └── pandas_gold_csv/              # Legacy Gold layer CSVs
│
├── dbt/                              # dbt project for modern data transformation
│   ├── models/
│   │   ├── staging/                  # Silver Layer (Data cleansing & flattening)
│   │   └── marts/                    # Gold Layer (Star Schema: Facts & Dimensions)
│   ├── dbt_project.yml
│   └── profiles.yml
│
├── src/                              # Source code
│   ├── crawler/                      # Prefect script for fetching Valorant API
│   ├── scripts/                      # ELT scripts (load_bronze_to_postgres.py)
│   └── pandas_pipeline_legacy/       # Archived Pandas notebooks (For reference)
│       ├── silver_notebooks/         
│       └── gold_notebooks/           
│
├── docker-compose.yml                # PostgreSQL & pgAdmin infrastructure
└── README.md
```

## 🚀 How to Run

**1. Start the Infrastructure**
Spin up PostgreSQL and pgAdmin using Docker:
```bash
docker compose up -d
```

**2. Load Raw Data (Bronze -> Database)**
Load the locally saved JSON match data into the PostgreSQL raw table:
```bash
python src/scripts/load_bronze_to_postgres.py
```

**3. Transform Data (Silver & Gold Layers)**
Run dbt to build the staging views and mart tables:
```bash
cd dbt
dbt run --profiles-dir .
dbt test --profiles-dir .
```

**4. View Data Lineage**
Generate and serve the dbt documentation to visualize the data DAG:
```bash
dbt docs generate --profiles-dir .
dbt docs serve --profiles-dir .
```
