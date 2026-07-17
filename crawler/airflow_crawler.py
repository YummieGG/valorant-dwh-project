from airflow import DAG
from airflow.operators.python import PythonOperator
from datetime import datetime
from dotenv import load_dotenv
import os
import requests
import json

load_dotenv()
api_key = os.getenv("HENRIK_API")

# --- ฟังก์ชันแต่ละขั้นตอน ---
def get_init_puuid(**context):
    state_file = "data/crawler_state.json"
    
    if os.path.exists(state_file):
        # ⚡️ อ่านจากไฟล์สถานะไฟล์เดียวเลย เร็วที่สุด!
        with open(state_file, 'r') as sf:
            state = json.load(sf)
        init_puuid = state.get("last_seed_puuid")
        init_region = state.get("last_region")
    else:
        # ถ้าไม่มีไฟล์สถานะ (รันครั้งแรก) ให้ใช้ Default Seed
        init_name = "Yummee"
        init_tag = "7545"
        init_region = "ap"
        
    context['ti'].xcom_push(key='name', value=init_puuid)
    context['ti'].xcom_push(key='tag', value=init_tag)
    context['ti'].xcom_push(key='region', value=init_region)



def get_puuid(**context):
    # โค้ดจาก crawler.py บรรทัดที่ 11-26
    name = context['ti'].xcom_pull(key='name')
    tag = context['ti'].xcom_pull(key='tag')
    url = f"https://api.henrikdev.xyz/valorant/v1/account/{name}/{tag}"
    header ={"Authorization":api_key}

    response = requests.get(url,headers=header)

    if(response.status_code == 200):
        data = response.json()
        init_puuid = data["data"]["puuid"]
        init_region = data["data"]["region"]
        print("Success")

    else:
        data = response.json()
        print("Not Success")
    # ส่งค่าต่อไปให้ task ถัดไปผ่าน XCom
    context['ti'].xcom_push(key='puuid', value=init_puuid)
    context['ti'].xcom_push(key='region', value=init_region)

def fetch_matches(**context):
    puuid = context['ti'].xcom_pull(key='puuid')
    region = context['ti'].xcom_pull(key='region')
    # โค้ด fetch matches
    url = f"https://api.henrikdev.xyz/valorant/v4/by-puuid/matches/{region}/pc/{puuid}"
    header = {"Authorization" : api_key}
    response = requests.get(url,headers=header)

    if(response.status_code == 200):
        data = response.json()
        chosen_player_name = data["data"][len(data["data"])]["metadata"]["players"][0]["name"]
        chosen_player_tag = data["data"][len(data["data"])]["metadata"]["players"][0]["tag"]
        sel_cols = ['metadata', 'players', 'teams', 'rounds', 'kills']
        for item in data["data"]:
            filter_cols = {}
            for col in sel_cols:
                if col in item:
                    filter_cols[col] = item[col]
            if item["metadata"]["queue"]["id"] == 'competitive':
                filename = f"data/matches/matches_{item["metadata"]["match_id"]}.json"
                with open(filename,'w',encoding='utf-8') as file:
                    json.dump(filter_cols,file, ensure_ascii=False, indent=4)
        print("โหลด file สำเร็จ")
        state = {
            "last_seed_name": chosen_player_name,
            "last_seed_tag": chosen_player_tag,
            "last_region": region,
            "updated_at": datetime.now().isoformat()
        }
        with open("data/crawler_state.json", "w") as sf:
            json.dump(state, sf)

# --- DAG Definition ---
with DAG(
    dag_id='valorant_crawler',
    schedule_interval='@daily',   # รันทุกวัน
    start_date=datetime(2024, 1, 1),
    catchup=False,                 # ไม่ backfill ย้อนหลัง
) as dag:

    task_get_puuid = PythonOperator(
        task_id='get_puuid',
        python_callable=get_puuid,
    )

    task_fetch_matches = PythonOperator(
        task_id='fetch_matches',
        python_callable=fetch_matches,
    )

    # กำหนดลำดับการทำงาน
    task_get_puuid >> task_fetch_matches