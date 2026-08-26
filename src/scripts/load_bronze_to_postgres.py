import os
import json
import psycopg2
from psycopg2.extras import Json

# การตั้งค่าการเชื่อมต่อฐานข้อมูล
DB_PARAMS = {
    "host": "localhost",
    "port": 5433,
    "user": "postgres",
    "password": "password",
    "dbname": "valorant_db"
}

BRONZE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "data", "raw_json", "data_sample")

def get_db_connection():
    return psycopg2.connect(**DB_PARAMS)

def create_table_if_not_exists(conn):
    with conn.cursor() as cur:
        cur.execute("""
            CREATE TABLE IF NOT EXISTS raw_matches (
                match_id VARCHAR(255) PRIMARY KEY,
                match_data JSONB NOT NULL,
                loaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
    conn.commit()

def load_json_to_db():
    conn = get_db_connection()
    create_table_if_not_exists(conn)
    
    files_loaded = 0
    with conn.cursor() as cur:
        for filename in os.listdir(BRONZE_DIR):
            if filename.endswith(".json"):
                filepath = os.path.join(BRONZE_DIR, filename)
                with open(filepath, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    match_id = data.get("metadata", {}).get("match_id")
                    
                    if not match_id:
                        print(f"Skipping {filename}: No match_id found")
                        continue
                        
                    # ใช้ UPSERT: ถ้ามี match_id อยู่แล้วให้ทำการอัปเดตข้อมูล
                    cur.execute("""
                        INSERT INTO raw_matches (match_id, match_data, loaded_at)
                        VALUES (%s, %s, CURRENT_TIMESTAMP)
                        ON CONFLICT (match_id) DO UPDATE 
                        SET match_data = EXCLUDED.match_data,
                            loaded_at = CURRENT_TIMESTAMP;
                    """, (match_id, Json(data)))
                    files_loaded += 1
                    
        conn.commit()
    conn.close()
    print(f"✅ Successfully loaded {files_loaded} matches into raw_matches table.")

if __name__ == "__main__":
    # ตรวจสอบว่ารันจากโฟลเดอร์ scripts หรือไม่ เพื่อให้ relative path (../) ทำงานได้ถูกต้อง
    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)
    load_json_to_db()
