import os
import json
import time
import requests
from datetime import datetime
from dotenv import load_dotenv
import random

os.environ["PREFECT_HOME"] = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".prefect")
from prefect import flow, task

load_dotenv()
api_key = os.getenv("HENRIK_API")

# กำหนด Path สำหรับเก็บข้อมูลภายในโปรเจกต์
BASE_DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "data", "raw_json")
STATE_FILE = os.path.join(BASE_DATA_DIR, "crawler_state.json")
MATCHES_DIR = os.path.join(BASE_DATA_DIR, "matches")
VISITED_FILE = os.path.join(BASE_DATA_DIR, "visited_puuids.json")

@task(retries=3, retry_delay_seconds=5, log_prints=True)
def get_seed_puuid() -> tuple:
    """ดึง PUUID ตั้งต้นที่จะใช้ขุดข้อมูล"""
    os.makedirs(BASE_DATA_DIR, exist_ok=True)
    
    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, 'r') as sf:
            state = json.load(sf)
        puuid = state.get("last_seed_puuid")
        region = state.get("last_region")
        print(f"ดึง Seed ล่าสุดจาก State: {state.get('last_seed_name')}#{state.get('last_seed_tag')} (PUUID: {puuid})")
    else:
        # Default Seed หากไม่มีไฟล์สถานะ (คุณ Yummee)
        puuid = "6ffb4bf1-16b9-5925-a01c-62823e078c5e"
        region = "ap"
        print(f"ไม่พบไฟล์สถานะ ใช้ Default Seed (PUUID: {puuid})")
        
    return puuid, region

@task(retries=3, retry_delay_seconds=10, log_prints=True)
def fetch_and_save_matches(puuid: str, region: str) -> dict:
    """ดึงข้อมูล Match และทำการเซฟไฟล์ พร้อมกับหา Seed ผู้เล่นคนถัดไป"""
    os.makedirs(MATCHES_DIR, exist_ok=True)
    visited_puuids = set()
    if os.path.exists(VISITED_FILE) and os.path.getsize(VISITED_FILE) > 0:
        try:
            with open(VISITED_FILE, 'r') as vf:
                visited_puuids = set(json.load(vf))
        except json.JSONDecodeError:
            print("คำเตือน: ไฟล์ visited_puuids.json โครงสร้างเสียหาย จะรีเซ็ตรายการใหม่")
    visited_puuids.add(puuid)
    
    url = f"https://api.henrikdev.xyz/valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size=30"
    header = {"Authorization" : api_key}
    
    print(f"กำลังส่ง Request ไปยัง Henrik API สำหรับ PUUID: {puuid}")
    response = requests.get(url, headers=header)
    
    if response.status_code != 200:
        print(f"ดึงข้อมูลล้มเหลว Status code: {response.status_code}")
        if response.status_code == 404:
            print(f"ไม่พบผู้เล่น PUUID {puuid} (404) ทำการรีเซ็ตไปใช้ Default Seed เพื่อป้องกันการติดลูป")
            return {
                "last_seed_puuid": "6ffb4bf1-16b9-5925-a01c-62823e078c5e",
                "last_seed_name": "Yummee",
                "last_seed_tag": "123",
                "last_region": "ap",
                "updated_at": datetime.now().isoformat()
            }
        if response.status_code == 429:
            print("ชน Rate Limit! กำลังพัก 30 วินาที...")
            time.sleep(30)
        raise Exception(f"API Error: Status {response.status_code}")
        
    data = response.json()
    matches = data.get("data", [])
    
    if not matches:
        print("ไม่พบแมตช์ใหม่สำหรับผู้เล่นคนนี้")
        return {}
        
    # ค้นหา Seed คนถัดไปจากผู้เล่นทั้งหมดใน 30 แมตช์ล่าสุด
    unvisited_players = {}
    for match in matches:
        for p in match.get("players", []):
            p_uuid = p.get("puuid")
            if p_uuid and p_uuid not in visited_puuids:
                unvisited_players[p_uuid] = p
                
    unvisited_list = list(unvisited_players.values())
    
    next_seed = {}
    if unvisited_list:
        # สุ่มเลือกจากกลุ่มผู้เล่นใหม่ที่ไม่เคยขุดเลยจากทั้ง 30 แมตช์
        chosen_player = random.choice(unvisited_list)
        next_seed = {
            "last_seed_puuid": chosen_player.get("puuid"),
            "last_seed_name": chosen_player.get("name"),
            "last_seed_tag": chosen_player.get("tag"),
            "last_region": region,
            "updated_at": datetime.now().isoformat()
        }
        print(f"พบ Seed คนถัดไป: {next_seed['last_seed_name']}#{next_seed['last_seed_tag']} (จากตัวเลือกใหม่ {len(unvisited_list)} คน)")
    else:
        # หากทุกคนใน 30 แมตช์เคยขุดหมดแล้ว (ยากมากๆ)
        print("คำเตือน: ผู้เล่นทุกคนในประวัติถูกขุดไปหมดแล้ว จะใช้การสุ่มคนซ้ำเพื่อประคองระบบ")
        fallback_players = matches[0].get("players", []) if matches else []
        if fallback_players:
            chosen_player = random.choice(fallback_players)
            next_seed = {
                "last_seed_puuid": chosen_player.get("puuid"),
                "last_seed_name": chosen_player.get("name"),
                "last_seed_tag": chosen_player.get("tag"),
                "last_region": region,
                "updated_at": datetime.now().isoformat()
            }
        else:
            print("ไม่พบผู้เล่นใดๆ เลยในประวัติ")

    # บันทึกข้อมูลแมตช์ที่เป็นโหมด Competitive
    saved_count = 0
    sel_cols = ['metadata', 'players', 'teams', 'rounds', 'kills']
    for item in matches:
        # 1. เช็คโหมดตั้งแต่แรกสุด ถ้าไม่ใช่โหมดแข่งขันจริง (Competitive) ให้ข้ามทันที
        if item.get("metadata", {}).get("queue", {}).get("id") != 'competitive':
            continue
            
        # 2. ฟิลเตอร์คอลัมน์ข้อมูลเฉพาะแมตช์ที่เราจะนำไปใช้จริง
        filter_cols = {}
        for col in sel_cols:
            if col in item:
                filter_cols[col] = item[col]
        filter_cols["create_date"] = datetime.now().isoformat()
        
        # 3. ตรวจสอบการซ้ำและเซฟไฟล์
        match_id = item["metadata"]["match_id"]
        filename = os.path.join(MATCHES_DIR, f"matches_{match_id}.json")
        if os.path.exists(filename):
            continue
            
        with open(filename, 'w', encoding='utf-8') as file:
            json.dump(filter_cols, file, ensure_ascii=False, indent=4)
        saved_count += 1
            
    print(f"บันทึกไฟล์แมตช์ Competitive สำเร็จทั้งหมด {saved_count} ไฟล์")
    # 4. บันทึกรายชื่อผู้เล่นที่ถูกขุดแล้วลงไฟล์ json
    with open(VISITED_FILE, 'w') as vf:
        json.dump(list(visited_puuids), vf, indent=4)

    return next_seed

@task(log_prints=True)
def update_state(next_seed: dict):
    """อัปเดตไฟล์สถานะด้วยข้อมูลผู้เล่นใหม่"""
    if next_seed:
        with open(STATE_FILE, "w") as sf:
            json.dump(next_seed, sf)
        print(f"อัปเดตไฟล์สถานะเรียบร้อย: {next_seed['last_seed_name']}#{next_seed['last_seed_tag']}")

@flow(name="Valorant DWH Crawler Flow", log_prints=True)
def valorant_crawler_flow():
    """Flow หลักของระบบขุดข้อมูล"""
    puuid, region = get_seed_puuid()
    next_seed = fetch_and_save_matches(puuid, region)
    update_state(next_seed)

if __name__ == "__main__":

    LOOP_DELAY_SECONDS = 3
    
    print("==================================================")
    print("  เริ่มทำงานบอทขุดข้อมูล Valorant (Prefect Version)")
    print(f"  รอบการขุด: วนลูปทุกๆ {LOOP_DELAY_SECONDS} วินาที")
    print("  วิธีกดหยุด: กดปุ่ม Ctrl + C ที่หน้าจอ Terminal")
    print("==================================================")
    
    try:
        while True:
            try:
                valorant_crawler_flow()
            except Exception as e:
                print(f"[!] เกิดข้อผิดพลาดใน Flow หลัก (เช่น เน็ตหลุด หรือ API ล่ม): {e}")
                print("--- จะพยายามเริ่มใหม่ในอีก 10 วินาที ---")
                time.sleep(10)
                continue
                
            print(f"--- พักเครื่อง {LOOP_DELAY_SECONDS} วินาทีเพื่อรอเริ่มรอบถัดไป ---")
            time.sleep(LOOP_DELAY_SECONDS)
    except KeyboardInterrupt:
        print("\n[!] ได้รับคำสั่งหยุดระบบ... ปิดบอทขุดข้อมูลเรียบร้อย!")
