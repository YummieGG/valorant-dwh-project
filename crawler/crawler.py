import pandas as pd
from dotenv import load_dotenv
import os
import requests
import json
from datetime import datetime

# Get Puuid for Start
load_dotenv()
api_key = os.getenv("HENRIK_API")

init_name = "Yummee"
init_tag = "7545"
url = f"https://api.henrikdev.xyz/valorant/v1/account/{init_name}/{init_tag}"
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

# Get Match Stats
url = f"https://api.henrikdev.xyz/valorant/v4/by-puuid/matches/{init_region}/pc/{init_puuid}"
header = {"Authorization" : api_key}
response = requests.get(url,headers=header)

if(response.status_code == 200):
    data = response.json()
    sel_cols = ['metadata', 'players', 'teams', 'rounds', 'kills']
    for item in data["data"]:
        filter_cols = {}
        for col in sel_cols:
            if col in item:
                filter_cols[col] = item[col]
        filter_cols["create_date"] = datetime.now().isoformat()
        if item["metadata"]["queue"]["id"] == 'competitive':
            filename = f"data/matches/matches_{item["metadata"]["match_id"]}.json"
            with open(filename,'w',encoding='utf-8') as file:
                json.dump(filter_cols,file, ensure_ascii=False, indent=4)
    print("โหลด file สำเร็จ")

