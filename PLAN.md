# แผนปรับปรุงสถาปัตยกรรม Data Engineering (Valorant Data Warehouse)

> **สถานะ:** อยู่ระหว่างดำเนินการปรับปรุง (Architecture Refactoring)  
> **แผนผลิตภัณฑ์ Valorant Wrapped:** ดูรายละเอียดเต็มได้ที่ [docs/VALORANT_WRAPPED_PLAN.md](./docs/VALORANT_WRAPPED_PLAN.md)

---

## 1. แหล่งอ้างอิงจากภายนอก (Industry References)

1. **dbt Labs Official Best Practices — *"How we structure our dbt projects"* (`docs.getdbt.com`)**
   - แบ่งโครงสร้างโมเดลเป็น 3 ชั้นชัดเจน: `staging` (`stg_`, view 1:1 กับ source) → `intermediate` (`int_`, business logic/joins ที่ใช้ซ้ำ) → `marts` (`dim_`/`fact_`, table สำหรับปลายทาง)
   - แยก schema ตาม layer ด้วย `generate_schema_name` แทนการกองรวมกันใน schema เดียว
   - ใช้ `seeds/` สำหรับ static lookup/mapping tables แทนการ hardcode `CASE WHEN` ใน SQL
   - กำหนด `freshness` ใน `sources.yml` และทดสอบ referential integrity (`relationships`)

2. **GitLab Data Team Analytics Architecture (`handbook.gitlab.com` / `gitlab-data/analytics`)**
   - แยก environment `dev` / `prod` และห้าม hardcode credentials ใน repo (ใช้ `env_var()` ทั้งหมด)
   - โครงสร้าง repository แบบ modular แยกส่วน ingestion, transformation, tests, macros และ documentation
   - บังคับให้มี schema tests + documentation อยู่ใน `.yml` ข้างโมเดล

3. **Prefect + dbt + PostgreSQL Production Blueprint (Modern Data Stack Monorepo)**
   - รวมศูนย์ configuration และ path resolution ไว้จุดเดียว (`src/config.py` + `.env.example`)
   - Loader แบบ idempotent และ transactional: **commit ฐานข้อมูลให้สำเร็จก่อน** จึงย้ายไฟล์เข้า archive พร้อมเก็บ metadata `source_system`
   - ใช้ `dbt build` ใน orchestration เพื่อรัน seeds + models + tests ตามลำดับ DAG ในคำสั่งเดียว พร้อม `healthcheck` ใน Docker และ `Makefile` สำหรับนักพัฒนา

---

## 2. การเปรียบเทียบงานปัจจุบันกับมาตรฐาน (Gap Analysis)

| มิติ | สถานะเดิมในโปรเจกต์ | มาตรฐานอุตสาหกรรม / ปัญหาที่พบ | แนวทางปรับปรุงเป้าหมาย |
|---|---|---|---|
| **Schema Isolation** | ทุกตารางและ view กองอยู่ใน `public` | ปนกันระหว่าง raw, staging และ marts คุมสิทธิ์และติดตาม lineage ยาก | แยก schema: `bronze`, `seeds`, `staging`, `intermediate`, `marts` ผ่าน `generate_schema_name` |
| **Credentials & Config** | hardcode ใน `dbt/profiles.yml` และ `load_bronze_to_postgres.py` + แยกคำนวณ path ซ้ำซ้อน | เสี่ยงทำ secret รั่วไหล และเปลี่ยน environment (`dev`/`prod`) ลำบาก | รวมศูนย์ใน `src/config.py`, เพิ่ม `.env.example`, ใช้ `env_var()` ใน `profiles.yml` |
| **Static Reference Data** | hardcode `CASE WHEN` ยาวใน `dim_agent.sql` และ `dim_season.sql` | แก้ไข/เพิ่มข้อมูลต้องแก้โค้ด SQL และไม่มี test กำกับ | ย้ายไป `dbt/seeds/` (`seed_agent_roles.csv`, `seed_seasons.csv`) พร้อม `schema.yml` |
| **Intermediate Layer** | ข้ามจาก `staging/` ไป `marts/` โดยตรง | business logic (ผลแพ้/ชนะ, KDA, HS%) กระจายหรือขาดหายไปจาก fact | เพิ่ม `dbt/models/intermediate/int_player_match_outcomes.sql` + `schema.yml` |
| **Data Quality Tests** | มีเฉพาะ `not_null` / `unique` ระดับคอลัมน์เดี่ยว และไม่มี source freshness | ไม่ตรวจ FK ข้ามตาราง, ไม่ตรวจ source lag และไม่ตรวจ grain/ค่าติดลบ | เพิ่ม `freshness` ใน `sources.yml`, FK `relationships` ใน `marts/schema.yml` และ singular tests ใน `dbt/tests/` |
| **Loader Reliability** | `load_bronze_to_postgres.py` ย้ายไฟล์เข้า `archive/` ก่อน `conn.commit()` | หาก commit ล้มเหลว ไฟล์ถูกย้ายไปแล้วและข้อมูลไม่เข้า DB (เสี่ยงข้อมูลหาย) | ทำ commit-before-archive, รองรับ `--include-archive`, เพิ่ม `source_system`, ปิด connection ใน `finally` |
| **Orchestration & DX** | `main_flow.py` hardcode `.venv/bin/dbt` และแยก `dbt run`/`dbt test`, ไม่มี `Makefile` | ไม่รัน seeds อัตโนมัติ, ไม่รองรับ portable PATH และคำสั่ง dev ยาว | ใช้ `dbt build` + dynamic dbt path lookup, เพิ่ม `healthcheck` ใน Docker และสร้าง `Makefile` |

---

## 3. สถาปัตยกรรมเป้าหมาย (Target Architecture)

```mermaid
flowchart LR
    API[Henrik / Riot API] --> C[Prefect Crawler]
    C -->|JSON| RAW[(data/raw_json/matches)]
    RAW -->|Transactional Upsert + Commit-before-Archive| BRZ[(PostgreSQL: bronze.raw_matches)]
    SEEDS[(dbt/seeds/*.csv)] -->|dbt build| SDS[(PostgreSQL: seeds)]
    BRZ -->|dbt source freshness| STG[staging.* views]
    STG --> INT[intermediate.* views]
    INT --> MRT[marts.* dim/fact tables]
    SDS --> MRT
    MRT -->|FK + Singular Tests| DQ{dbt build pass?}
    DQ -->|Yes| BI[BI / Valorant Wrapped App]
```

### โครงสร้างหลักหลังปรับปรุง

```text
valorant/
├── .env.example                 # Template environment variables
├── Makefile                     # คำสั่งมาตรฐาน (up, load, dbt-build, wrapped)
├── docker-compose.yml           # PostgreSQL 15 (+ healthcheck) & pgAdmin
├── PLAN.md                      # แผนสถาปัตยกรรม Data Engineering นี้
├── docs/
│   └── VALORANT_WRAPPED_PLAN.md # แผนผลิตภัณฑ์ Valorant Wrapped (ย้ายมาจาก PLAN.md เดิม)
├── src/
│   ├── config.py                # Centralized config & DB connection params
│   ├── crawler/                 # Prefect crawler (ใช้ config กลาง + HTTP timeout)
│   ├── scripts/                 # Transactional Bronze loader (bronze.raw_matches)
│   ├── orchestration/           # Prefect main_flow (รัน dbt build)
│   └── wrapped/                 # Prototype web/API (ไม่แตะพฤติกรรมหลัก)
└── dbt/
    ├── macros/                  # generate_schema_name.sql
    ├── seeds/                   # seed_agent_roles.csv, seed_seasons.csv, schema.yml
    ├── models/
    │   ├── staging/             # schema: staging + sources.yml (freshness)
    │   ├── intermediate/        # schema: intermediate (int_player_match_outcomes)
    │   └── marts/               # schema: marts + FK relationship tests
    └── tests/                   # Singular SQL data quality tests
```

---

## 4. รายการปรับปรุง (Refactoring Checklist)

- [x] สำรองแผน Valorant Wrapped ไปยัง `docs/VALORANT_WRAPPED_PLAN.md` และจัดทำ `PLAN.md` ใหม่
- [x] สร้าง `.env.example`, `src/config.py`, อัปเดต `docker-compose.yml` (healthcheck) และ `dbt/profiles.yml` (`env_var`)
- [x] ปรับ `src/scripts/load_bronze_to_postgres.py` (schema `bronze`, commit-before-archive, `--include-archive`) และ `src/crawler/prefect_crawler.py`
- [x] เพิ่ม `dbt/macros/generate_schema_name.sql` และตั้งค่าแยก schema ใน `dbt/dbt_project.yml` + `sources.yml` freshness
- [x] สร้าง `dbt/seeds/` (`seed_agent_roles.csv`, `seed_seasons.csv`, `schema.yml`) และปรับ `dim_agent.sql` / `dim_season.sql`
- [x] สร้าง `dbt/models/intermediate/int_player_match_outcomes.sql` + `schema.yml` และเชื่อมเข้า `fact_player_match_performance.sql`
- [x] เพิ่ม `relationships` tests ใน `dbt/models/marts/schema.yml` และ singular tests ใน `dbt/tests/`
- [x] ปรับ `src/orchestration/main_flow.py` ให้ใช้ `dbt build` และสร้าง `Makefile`
- [x] ทดสอบ End-to-End (`docker compose up` → `load-archive` → `dbt build` → ตรวจตารางและ Wrapped app)
