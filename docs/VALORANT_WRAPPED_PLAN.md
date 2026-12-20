# แผนโครงการ Valorant Wrapped

> สถานะ: implementation in progress — prototype ข้อมูลตัวอย่างและ Wrapped story UI 8 สไลด์  
> ปรับปรุงล่าสุด: 14 ธันวาคม 2026  
> รูปแบบ: เว็บแอปสาธารณะสำหรับผู้เล่นที่เชื่อมบัญชีและ opt in ผ่าน Riot

## 1. เป้าหมาย

สร้างเว็บแอปสรุปการเล่น VALORANT รายปีในรูปแบบเล่าเรื่อง คล้าย Wrapped โดยใช้ข้อมูลจาก Riot API ที่ผู้เล่นอนุญาตให้ใช้ แอปเปิดให้ผู้เล่นในเอเชียตะวันออกเฉียงใต้ก่อน ผู้เล่นจะเห็นสรุปจากข้อมูลที่ดึงได้จริง พร้อมระบุช่วงเวลาที่ข้อมูลครอบคลุมอย่างชัดเจน

โปรเจกต์นี้มีเป้าหมายด้านการเรียนรู้ Cloud Engineering ด้วย AWS ควบคู่กับการต่อยอด data pipeline ปัจจุบัน โดยจำกัดค่า AWS หลังเครดิตฟรีหมดไว้ที่ 0 บาทต่อเดือน

## 2. การตัดสินใจที่ล็อกแล้ว

- **กลุ่มผู้ใช้ v1:** ผู้เล่นในเอเชียตะวันออกเฉียงใต้
- **บัญชี:** ผู้เล่นหนึ่งคนเชื่อมบัญชี Riot ของตัวเองผ่าน Riot Sign On (RSO)
- **การแสดงสถิติ:** โปรไฟล์ของผู้เล่นที่ opt in แสดงในไดเรกทอรีสาธารณะของแอป เพื่อให้ผู้เล่นดูโปรไฟล์ของกันและกันได้
- **ชื่อที่แสดง:** ใช้ชื่อแสดงผลที่ผู้เล่นตั้งเอง และซ่อน Riot ID จากหน้าสาธารณะ
- **แหล่งข้อมูลจริง:** ใช้ Riot API หลังได้รับ production API key และ RSO เท่านั้น
- **ข้อมูลระหว่างพัฒนา:** ใช้ข้อมูลตัวอย่าง/ข้อมูลสังเคราะห์ระหว่างทำต้นแบบและรอ Riot พิจารณา
- **โหมดเกม:** เก็บทุก queue/mode ที่ Riot API ส่งกลับมาและแอปมีสิทธิ์ใช้ ไม่กรองเฉพาะ Competitive
- **การซิงก์:** ซิงก์อัตโนมัติวันละครั้ง พร้อมปุ่มสั่งซิงก์เอง
- **Wrapped ที่ข้อมูลไม่ครบ:** แสดงสรุปจากข้อมูลที่มี บอกช่วงข้อมูลให้ชัด และปรับปรุงได้เมื่อมีแมตช์เพิ่ม
- **แนวเล่าเรื่อง:** เน้น agent, map, mode และรูปแบบการเล่น โดยมีอัตราชนะหรือ K/D/A เป็นข้อมูลประกอบ
- **การแชร์:** ผู้เล่นเลือกสร้าง/แชร์การ์ดสรุปได้ โปรไฟล์สาธารณะยังค้นพบได้จากไดเรกทอรี
- **AWS:** คง pipeline ปัจจุบันและแพ็กเป็น container เพื่อทดลอง deploy บน AWS Free account plan; ไม่อัปเกรดเป็น Paid plan
- **ค่าใช้จ่ายหลังเครดิตหมด:** 0 บาทต่อเดือน เมื่อ Free plan ใช้ต่อไม่ได้ให้ส่งออกข้อมูลและปิดระบบ

## 3. ขอบเขตผลิตภัณฑ์ v1

### ผู้เล่น

1. ผู้เล่นลงทะเบียนเว็บและเชื่อมบัญชีผ่าน RSO
2. แอปแสดงคำอธิบายการ opt in และการเปิดเผยข้อมูลสถิติในไดเรกทอรี
3. ผู้เล่นตั้งชื่อแสดงผลของตัวเอง โดย Riot ID ไม่ปรากฏบนหน้าโปรไฟล์สาธารณะ
4. แอปดึงประวัติแมตช์ที่ Riot API ส่งให้ และเริ่มเก็บข้อมูลใหม่อย่างต่อเนื่อง
5. ผู้เล่นเปิดดู Wrapped รายปีจากข้อมูลที่เก็บได้
6. ผู้เล่นเลือกสร้างการ์ดสรุปสำหรับแชร์ได้
7. ผู้เล่นยกเลิกการเชื่อมบัญชีได้ การยกเลิกต้องหยุดการซิงก์และซ่อนโปรไฟล์; นโยบายการลบข้อมูลถาวรต้องกำหนดก่อนเปิดจริง

### ผู้ชมโปรไฟล์

- ค้นหาผู้เล่นจากชื่อแสดงผลในไดเรกทอรี
- ดูสถิติได้เฉพาะโปรไฟล์ที่ผ่านการ opt in
- ไม่แสดง Riot ID, PUUID, token, ข้อมูลเข้าสู่ระบบ หรือสถิติของผู้เล่นที่ยังไม่ได้ opt in
- การสร้างการ์ดแชร์เป็นการกระทำแยกจากการเปิดโปรไฟล์สาธารณะ

### รูปแบบประสบการณ์

v1 ใช้เว็บแบบ mobile-first ที่เล่า Wrapped ผ่าน 8 สไลด์เต็มจอ: หน้าปก, agent หลัก, map/mode, ช่วงเวลาเล่น, จำนวนแมตช์และวัน active, K/D/A, การหมุนเวียน agent/mode/map และหน้าปิดสำหรับดาวน์โหลดการ์ด สไลด์เปลี่ยนได้ด้วยปุ่ม, แถบความคืบหน้า, ลูกศรคีย์บอร์ด และการปัดบนจอสัมผัส แสดงช่วงข้อมูลไว้ใต้สตอรี่ทุกหน้า ส่วนการเลือกโปรไฟล์และปีอยู่ในแผงควบคุมที่เปิดได้

ต้นแบบใช้ข้อมูลสังเคราะห์และแสดงคำเตือนอย่างชัดเจน ฟอนต์ทั้ง UI และการ์ดแชร์ใช้ IBM Plex Sans พร้อม glyph ภาษาไทยที่โหลดจากไฟล์ภายในโปรเจกต์และมีไฟล์ OFL กำกับ

หน้าปกแสดงเอเจนต์ที่เล่นบ่อยสูงสุดสามคน หน้าที่สองเปิดให้เลือกดูสถิติของแต่ละคนที่เล่นในปีนั้น หน้าสุดท้ายแสดงการ์ด PNG ที่เลือกภาพเอเจนต์ได้โดยไม่เปลี่ยนตัวเลขสรุป ปุ่มโปรไฟล์ด้านบนเปิดตัวเลือกผู้เล่นและปี ส่วนแถบใต้สไลด์แสดงช่วงข้อมูลและเปิดตัวอย่างการยินยอมได้

เมื่อกดเริ่มดู ระบบจะเปิดหน้าเอเจนต์คู่ใจด้วยวงกลมและเล่นต่อเนื่อง สไลด์ถัดไปใช้เส้นเฉียงตามทิศทางการเลื่อน เมื่อเปิด prefers-reduced-motion ระบบจะข้ามเอฟเฟกต์และให้ผู้ใช้เลื่อนเอง เสียงเปลี่ยนสไลด์ปิดไว้เป็นค่าเริ่มต้น

## 4. สถิติที่อยู่ในขอบเขต

| กลุ่ม | ตัวอย่างสถิติ | วิธีคิดเบื้องต้น |
|---|---|---|
| Agent | agent ที่ใช้บ่อย, จำนวนแมตช์/เวลาเล่นแยกตาม agent | นับจาก player-match records ของผู้เล่น |
| Map | map ที่เจอบ่อย, จำนวนแมตช์และผลลัพธ์แยกตาม map | รวมตาม map ID/name |
| Mode/queue | จำนวนและสัดส่วนแมตช์แต่ละ queue/mode | เก็บค่าที่ API ส่งมา; ค่าไม่รู้จักยังเก็บและจัดเป็น Unknown/Other |
| จังหวะการเล่น | วันที่เล่นบ่อย, วันในสัปดาห์, ช่วงเวลาที่เล่น, จำนวนวัน active | คำนวณจากเวลาเริ่มแมตช์ใน timezone ของโปรไฟล์ |
| เวลาเล่น | จำนวนแมตช์และเวลาเล่นรวม | ใช้เวลาที่ผูกกับผู้เล่นเมื่อ API ให้ข้อมูล; ถ้าใช้ความยาวแมตช์ ให้ระบุว่าเป็นค่าประมาณ |
| ผลการแข่งขัน | อัตราชนะ/แพ้ | นับเฉพาะแมตช์ที่จบและมีผลทีมชัดเจน โดยเทียบทีมของผู้เล่นกับผลแมตช์ |
| สถิติผลงาน | K/D/A รวมและค่าเฉลี่ย | รวมจาก player-match stats ที่ผ่านการตรวจว่า Riot API ส่งให้ |

### หลักการคำนวณและการแสดง coverage

- ช่วงรายงานตั้งต้นคือปีปฏิทิน โดยนับปีตาม timezone ที่เลือกในโปรไฟล์
- เก็บ timestamp ภายในเป็น UTC; การ์ดแสดงวัน/เวลาใน timezone ของผู้เล่น ค่าเริ่มต้นต้นแบบคือ `Asia/Bangkok`
- ทุกสถิติต้องระบุปีรายงานและช่วงวันที่ของแมตช์ที่ดึงมาได้
- แสดงจำนวนแมตช์และเวลาที่ซิงก์ล่าสุด เพื่อให้ผู้เล่นประเมินความครบถ้วนได้
- ห้ามใช้คำว่า “ครบทั้งปี” เว้นแต่ระบบมีหลักฐานรองรับและ Riot ยืนยันขอบเขตย้อนหลัง
- เมื่อข้อมูลย้อนหลังมีเพียงบางช่วง ให้สร้าง Wrapped แบบ partial ตามที่ผู้ใช้เลือกไว้
- เกณฑ์เช่นการจัดการแมตช์ remake, แมตช์ไม่จบ, ค่า K/D เมื่อ deaths เป็นศูนย์ และการปัดเศษเปอร์เซ็นต์ ต้องกำหนดใน metric dictionary ก่อน implementation

## 5. สิ่งที่ตรวจพบใน repo ปัจจุบัน

### ระบบที่มีอยู่

- [README.md](./README.md) อธิบาย Bronze/Silver/Gold pipeline: ดึง JSON, โหลดลง PostgreSQL, แปลงด้วย dbt เป็น star schema
- [src/crawler/prefect_crawler.py](./src/crawler/prefect_crawler.py) เรียก Henrik API, เก็บ PUUID ตั้งต้น, เลือกผู้เล่นจากแมตช์มาเป็น seed ถัดไป และกรองเฉพาะ queue `competitive`
- [src/scripts/load_bronze_to_postgres.py](./src/scripts/load_bronze_to_postgres.py) โหลด JSON เข้า `raw_matches` และ upsert ด้วย `match_id`
- [dbt/models/staging/stg_matches.sql](./dbt/models/staging/stg_matches.sql) ดึงเวลาเริ่ม, map, queue, mode type, season และ region จาก JSON ปัจจุบัน
- [dbt/models/staging/stg_players_match_stats.sql](./dbt/models/staging/stg_players_match_stats.sql) ดึง agent, K/D/A, score, session playtime, tier, economy และ behavior fields
- [dbt/models/marts/fact_player_match_performance.sql](./dbt/models/marts/fact_player_match_performance.sql) มี fact สำหรับสถิติผู้เล่นต่อแมตช์
- [dbt/models/marts/fact_match_summary.sql](./dbt/models/marts/fact_match_summary.sql) มี match metadata และคะแนนรอบของทีม ใช้เป็นฐานคำนวณ win/loss
- [dbt/models/marts/dim_queue.sql](./dbt/models/marts/dim_queue.sql), [dbt/models/marts/dim_agent.sql](./dbt/models/marts/dim_agent.sql) และ [dbt/models/marts/dim_map.sql](./dbt/models/marts/dim_map.sql) มีมิติ queue, agent และ map
- [docker-compose.yml](./docker-compose.yml) มีฐาน PostgreSQL และ pgAdmin; เว็บ/API และการ deploy pipeline เต็มรูปแบบยังไม่มีใน repo

### ข้อจำกัดของข้อมูลปัจจุบัน

- Crawler ปัจจุบันไม่ได้เก็บประวัติของบัญชีที่ opt in แต่ไล่ต่อจากผู้เล่นในแมตช์
- Competitive filter ขัดกับขอบเขต “ทุก mode ที่ API ส่งกลับมา” ต้องเอาออกใน collector ใหม่
- dbt staging คาดหวังรูปแบบ JSON จาก Henrik API จึงไม่ควรป้อน Riot payload เข้าโมเดลเดิมโดยตรง ต้องมี source adapter/normalization layer
- ข้อมูลใน repo ที่สำรวจมี 53 matches และ 51 รายการอยู่ในเดือนกรกฎาคม 2026 จึงเหมาะกับต้นแบบและสำรวจ schema มากกว่าการอ้างว่าเป็น Wrapped ครบปีของผู้เล่นคนใด
- ฟิลด์ `behavior_afk_rounds`, `behavior_rounds_in_spawn` และ friendly fire มาจาก schema ของแหล่งข้อมูลเดิม; จะไม่เป็น metric v1 จนกว่าจะยืนยันว่ามีใน Riot API ที่ได้รับอนุมัติ

## 6. แหล่งข้อมูลและ ingestion design

### แหล่งข้อมูลที่อนุญาตในแผนนี้

- การยืนยันผู้เล่นและการ opt in ผ่าน Riot Sign On (RSO)
- VAL-MATCH-V1 สำหรับ matchlist ตาม PUUID และรายละเอียดแมตช์ตาม match ID
- Riot API เป็นแหล่งข้อมูลหลักของ production
- ข้อมูลตัวอย่างที่สร้าง/เตรียมไว้ใช้ระหว่างต้นแบบ โดยระบุชัดว่าไม่ใช่ข้อมูลจริงของบัญชีผู้เล่น

ไม่ใช้ Tracker Network เป็น backend, ไม่ scrape หน้าเว็บ Tracker และไม่อ่านหน่วยความจำเกมเพื่อเติมข้อมูลที่ API ไม่ส่งมา

### ลำดับ ingestion

1. รับ callback จาก RSO และใช้ account endpoint ที่ Riot ระบุเพื่อยืนยัน PUUID ของผู้เล่นที่ล็อกอิน
2. เก็บความสัมพันธ์ระหว่าง app user, PUUID, region/shard และสถานะ opt in อย่างปลอดภัย
3. เมื่อเชื่อมครั้งแรก ดึง matchlist ที่ endpoint ให้ได้ แล้วดึงรายละเอียดแมตช์ที่ยังไม่มีในฐานข้อมูล
4. บันทึก source metadata, match ID, เวลา ingest และผล sync เพื่อให้ติดตาม coverage ได้
5. ทำ normalization จาก Riot payload ไปยัง canonical schema ของ warehouse
6. ใช้ match ID สำหรับ deduplication/upsert เพื่อให้รันซ้ำได้โดยไม่เพิ่มแมตช์ซ้ำ
7. รัน scheduled sync วันละครั้งและเปิด manual refresh โดยต่อคิวคำขอและจำกัดอัตราเรียก
8. เมื่อได้ HTTP 429 ให้หยุดตาม `Retry-After`/นโยบาย backoff ที่ Riot กำหนด แล้วค่อยกลับมาซิงก์
9. สรุปข้อมูลผู้เล่นใน dbt marts และให้เว็บ/API อ่านเฉพาะ aggregate ที่อนุญาตให้แสดง

### Data contract เบื้องต้น

- **Account/Profile:** app user ID, PUUID ภายใน, region/shard, display name, opt-in status, visibility, connected/last sync timestamps
- **Match:** match ID, region, start time, duration, map, queue/mode, completion state, source, fetched timestamp
- **Player match:** PUUID ภายใน, match ID, agent, team, score, kills, deaths, assists และฟิลด์อื่นที่ยืนยันจาก approved Riot response
- **Coverage:** report year, first/last match retrieved, total matches, supported queue coverage, last successful sync และสถานะ partial/unknown
- **Privacy boundary:** match response อาจมีผู้เล่นอื่นด้วย ให้ประมวลผล/เก็บเท่าที่จำเป็น และห้ามนำข้อมูลผู้ที่ยังไม่ opt in ไปแสดงใน directory, Wrapped หรือการ์ด

ข้อกำหนดการเก็บ raw payload เต็มชุดต้องตรวจให้ตรงกับ Riot policy ก่อนเปิดจริง หากไม่จำเป็นให้จัดเก็บเฉพาะข้อมูลที่ normalize แล้วและข้อมูลของผู้เล่นที่ opt in

## 7. สถาปัตยกรรมเป้าหมาย

```mermaid
flowchart LR
    U[ผู้เล่น] -->|RSO opt in| R[RIOT RSO]
    R -->|ยืนยัน PUUID/region| W[เว็บ/API ใหม่]
    S[Daily schedule / manual sync] --> C[Python + Prefect collector]
    W --> S
    C -->|matchlist + match detail| A[RIOT VAL API]
    A --> C
    C --> N[Source adapter / normalization]
    N --> B[(Bronze raw/normalized records)]
    B --> P[(PostgreSQL)]
    P --> D[dbt marts / yearly aggregates]
    D --> W
    W --> V[ไดเรกทอรีสาธารณะและ Wrapped]
    V -->|ผู้เล่นเลือก| H[Share card]
```

### แนวทางคงของเดิม

- รักษาแนว Bronze → staging → marts และ PostgreSQL/dbt ไว้
- แยก source adapter จาก dbt marts เพื่อให้ logic รายปีไม่ผูกกับ Henrik หรือ Riot JSON โดยตรง
- แยก collector, web/API และฐานข้อมูลเป็น container ตามหน้าที่
- เพิ่มการออกแบบ user/account/profile และ RSO เพราะระบบเหล่านี้ยังไม่มีใน repo ปัจจุบัน
- ใช้บัญชี/สิทธิ์แบบ least privilege และไม่ใส่ API key, RSO secret หรือ token ใน source code, image หรือ frontend

## 8. AWS learning environment และงบ

### รูปแบบทดลอง

- เริ่มจาก Docker Compose ในเครื่องด้วยข้อมูลตัวอย่าง
- เมื่อโครงสร้าง container พร้อม ทดลองบน AWS Free account plan ด้วยสภาพแวดล้อมขนาดเล็ก เช่น EC2 instance เดียวที่รัน Docker Compose สำหรับเว็บ/API, collector, PostgreSQL และ dbt
- ใช้ VPC/security group, IAM role, logging/monitoring และสำรองข้อมูลเพื่อเรียนรู้พื้นฐาน cloud operations
- S3/ECR หรือบริการเพิ่มเติมเป็นตัวเลือกหลังตรวจบริการที่ Free plan เปิดให้ใช้และประมาณการการใช้เครดิต
- เก็บฐานข้อมูลจริงและ backup ให้ย้ายออกได้; ก่อนจบ AWS plan ส่งออกไฟล์/backup มายังพื้นที่ที่ผู้ใช้ควบคุม
- HTTPS/callback URL สำหรับ RSO เป็น dependency ที่ต้องตรวจร่วมกับ Riot และรูปแบบ hosting ก่อนเลือกบริการหน้าเว็บหรือซื้อโดเมน

### Cost guardrails

- ใช้ AWS Free account plan; เอกสาร AWS ปัจจุบันระบุว่าแผนนี้สิ้นสุดเมื่อครบ 6 เดือนหรือเครดิตหมด แล้วบัญชีปิดอัตโนมัติ
- ห้ามอัปเกรดเป็น Paid plan หากยังยึดเพดาน 0 บาทหลังเครดิตหมด
- เปิด Free Tier usage alerts/Cost alerts เป็นสัญญาณเตือน; ไม่ถือว่า Budget alert เป็น hard spending limit เพราะ AWS ระบุว่า billing/notification อาจล่าช้า
- ไม่ใช้ domain หรือบริการที่มีค่าใช้จ่ายประจำโดยไม่อนุมัติแผนงบใหม่
- กำหนดวัน archive/export ก่อนแผนหมด และตรวจ backup ด้วยข้อมูลตัวอย่างก่อนปิดระบบ
- หลัง Free plan ปิด ระบบที่อยู่บน AWS จะไม่ให้บริการต่อ; AWS แจ้งว่าจะเก็บข้อมูลต่อ 90 วันก่อนลบถาวร จึงต้อง export ล่วงหน้า ไม่รอช่วงกู้คืน
- เนื่องจากผู้ใช้โครงการนี้อายุต่ำกว่า 18 ปี การเปิด/ใช้ AWS ต้องมีผู้ปกครองหรือผู้ดูแลร่วมตาม AWS Privacy Notice

## 9. ลำดับงานและ dependency

### Phase 0 — วาง data contract

- ยืนยัน metric dictionary, timezone และปีรายงาน
- ตรวจข้อมูลตัวอย่างที่มีว่าแต่ละ field สร้าง metric ใดได้
- กำหนด canonical schema ที่รองรับ source adapter
- ระบุ privacy fields, consent, unlink/delete และ coverage metadata

**ผลลัพธ์:** metric/data contract และข้อกำหนดความเป็นส่วนตัวที่ทบทวนได้

### Phase 1 — ต้นแบบด้วยข้อมูลตัวอย่าง

- สร้างหน้า directory, profile, Wrapped story และ share-card flow
- แสดงชื่อแสดงผลแทน Riot ID
- ใส่ opt-in/disclosure flow ในต้นแบบ แม้การยืนยัน Riot จะยังเป็น mock
- สาธิตปีที่ข้อมูลไม่ครบและ coverage label

**ผลลัพธ์:** เว็บ/ต้นแบบที่อธิบาย user flow ให้ Riot ตรวจได้

### Phase 2 — Riot registration และ production approval

- ลงทะเบียน product ใน Riot Developer Portal
- เตรียม public site/prototype, Terms, Privacy Policy, RSO opt-in และคำอธิบายการเปิดเผยข้อมูล
- ขอ production API key และเริ่ม RSO integration หลังได้รับคำแนะนำ/อนุมัติจาก Riot
- ใช้ข้อมูลตัวอย่างต่อระหว่างรอการพิจารณา; Riot FAQ ระบุว่าไม่มี personal key สำหรับ VALORANT และการพิจารณาอาจใช้เวลาหลายสัปดาห์

**Gate:** ยังไม่เชื่อมบัญชีผู้เล่นจริงจนได้สิทธิ์ที่ต้องใช้

### Phase 3 — Collector และ source adapter

- เปลี่ยนจาก crawler แบบสุ่มผู้เล่นไปเป็น collector ต่อบัญชีที่ opt in
- ลบ Competitive-only filter ใน ingestion ใหม่
- ปรับ raw schema/staging adapter ให้รับ payload Riot
- ทำ sync cursor/dedup/retry/rate-limit handling และ coverage tracking
- ยืนยัน field mapping ของเวลาเล่น, agent, map, mode, outcome และ K/D/A ก่อนนำไปใช้ใน Wrapped

**ผลลัพธ์:** warehouse รับข้อมูลบัญชี opt-in และอัปเดตต่อเนื่องได้

### Phase 4 — Yearly analytics และ Wrapped

- สร้าง dbt aggregates รายปีต่อ PUUID/โปรไฟล์ โดยไม่เปิดเผย PUUID
- คำนวณ agent/map/mode preferences, play rhythm, playtime, win rate และ K/D/A
- คำนวณ coverage และซ่อน/ทำเครื่องหมาย metric ที่ข้อมูลไม่พอ
- ทำหน้า story, public profile และการ์ดแชร์ตามสิทธิ์ผู้เล่น

**ผลลัพธ์:** ผู้เล่นดู Wrapped จากข้อมูลที่มีและเห็นขอบเขตข้อมูลอย่างชัดเจน

### Phase 5 — ทดลอง deploy บน AWS

- ใส่ app/API, collector, dbt และ PostgreSQL ใน container ตามขอบเขต lab
- deploy สภาพแวดล้อมชั่วคราวใน AWS Free plan
- จัดการ credentials/permissions/logging/network และ backup
- บันทึกขั้นตอน export/teardown เพื่อทำซ้ำได้

**ผลลัพธ์:** สาธิตระบบบน AWS ได้ พร้อมวิธีนำข้อมูลและระบบกลับมาใช้ในเครื่อง

### Phase 6 — SEA opt-in beta และ lifecycle

- เปิดให้ผู้ใช้กลุ่มเล็กที่เข้าใจการ opt in ทดลองเมื่อได้ Riot approval
- ตรวจการแสดงผล public directory และการปกป้องผู้ที่ไม่ opt in
- แสดงข้อความ coverage/partial อย่างตรงไปตรงมา
- ก่อน AWS Free plan หมด ให้ export ข้อมูล, ปิดบริการ และแจ้งว่าระบบหยุดให้บริการ

**ผลลัพธ์:** v1 ทดลองใช้งานได้ในช่วง AWS plan และยุติได้โดยไม่มีบิลประจำหลังแผนหมด

## 10. นิยามความสำเร็จของ v1

- ผู้เล่นเชื่อมบัญชีผ่าน RSO ที่ Riot อนุมัติและยินยอมให้แสดงสถิติ
- เฉพาะผู้เล่นที่ opt in ปรากฏใน public directory
- หน้า public ใช้ display name และไม่เผย Riot ID/PUUID/token
- Collector เก็บ matchlist/detail ที่ API ส่งคืน โดย deduplicate แมตช์และรักษา queue/mode ที่ API ส่งมา
- Daily sync และ manual sync ไม่ทำให้จำนวน match ซ้ำ
- Wrapped สร้างจาก agent/map/mode/play pattern พร้อม win rate/K/D/A เมื่อ field รองรับ
- ทุก Wrapped ระบุ report year, ช่วงข้อมูล, จำนวนแมตช์ และเวลาซิงก์ล่าสุด
- ข้อมูล/สถิติของผู้ที่ไม่ opt in ไม่ปรากฏในหน้า public หรือการ์ด
- แผน AWS ใช้ Free account plan เท่านั้น มีขั้นตอน backup/export และปิดระบบก่อนเกิดค่าใช้จ่ายประจำ

## 11. ความเสี่ยงและวิธีรับมือ

| ความเสี่ยง | ผลกระทบ | วิธีรับมือในแผน |
|---|---|---|
| Riot ไม่อนุมัติ production key/RSO หรือใช้เวลานาน | เชื่อมบัญชีจริงไม่ได้ | ทำ prototype ด้วย sample data ก่อน ยื่นคำขอพร้อม user flow ที่ทดสอบได้ |
| Match API ไม่เปิดประวัติครบปีหรือบาง queue ไม่มีข้อมูล | Wrapped บางส่วน/ขาดบาง mode | เก็บข้อมูลต่อเนื่อง รายงาน coverage และไม่รับปาก full-year backfill |
| Riot payload ต่างจาก Henrik schema | dbt staging เดิมรันกับ source ใหม่ไม่ได้ตรง ๆ | แยก source adapter และ canonical schema ก่อน marts |
| API rate limit/ขัดข้อง | sync ล่าช้า | วันละครั้ง + manual, ต่อคิว, backoff ตาม `Retry-After` |
| Match payload มีข้อมูลของผู้เล่นที่ไม่ได้ opt in | เปิดเผยข้อมูลโดยไม่ได้ยินยอม | แสดงเฉพาะข้อมูลของบัญชี opt-in; ลด/จำกัดการเก็บข้อมูล participant อื่น |
| User account/RSO secrets รั่ว | ความเสี่ยงต่อบัญชีและข้อมูล | ไม่เก็บรหัสผ่าน Riot; เก็บ token/secret ฝั่ง server และจำกัดสิทธิ์ |
| AWS Free plan หมด/เครดิตหมด | แอปบน AWS หยุด | export ล่วงหน้า; ไม่อัปเกรดเป็น Paid plan; รักษา local deployment |
| ค่าใช้จ่าย/ข้อกำหนด account สำหรับผู้เยาว์ | ลงทะเบียนหรือทดลองใช้เองไม่ได้ | ดำเนินการ AWS โดยมีผู้ปกครอง/ผู้ดูแลร่วม และใช้ Free account plan ตามเงื่อนไข |

## 12. รายการที่ยังต้องยืนยันก่อนเชื่อมข้อมูลจริงหรือเปิด public beta

- นิยามสูตร win rate, K/D/A และ total playtime พร้อมเงื่อนไข match ที่นำมาคิด
- ปีรายงานเป็น calendar year ตาม timezone ของผู้เล่น; timezone ค่าเริ่มต้น `Asia/Bangkok` เป็นสมมติฐานสำหรับต้นแบบ
- อายุการเก็บ raw/normalized data, วิธีลบข้อมูลเมื่อ unlink และสถานะโปรไฟล์หลังยกเลิก consent
- รูปแบบ share card: ดาวน์โหลดภาพ, share URL หรือทั้งคู่
- AWS region และวิธีให้ public HTTPS/RSO callback โดยไม่เพิ่มค่าใช้จ่ายประจำ
- รายการฟิลด์ VAL-MATCH-V1 ที่ production key ส่งให้จริง รวมความครอบคลุมแต่ละ queue/mode
- ขอบเขตการเก็บ/ประมวลผล player data ที่ปรากฏใน match ของผู้เล่นอื่น ต้องเทียบ Riot policy ก่อน beta

## 13. สถานะการทำงาน

### ทำแล้วในต้นแบบ

- เพิ่มเว็บต้นแบบแบบ read-only ที่ใช้โปรไฟล์สังเคราะห์และมีป้ายกำกับข้อมูลตัวอย่าง
- เพิ่มการคำนวณ agent/map/mode, active days, weekday/time period, playtime, win rate และ K/D/A
- เพิ่ม API สำหรับ health, public profile directory และ Wrapped รายปี โดย endpoint สาธารณะไม่ส่ง match-level rows
- เพิ่มหน้าตัวอย่าง consent/opt in ที่อธิบายการมองเห็นโปรไฟล์; checkbox ในต้นแบบไม่ใช่การยินยอมจริงและไม่เชื่อม Riot
- เพิ่มการ์ด PNG ที่ผู้ใช้สั่งดาวน์โหลดเอง
- เพิ่ม Dockerfile และ Compose แยกสำหรับต้นแบบ โดย bind เฉพาะ `127.0.0.1`
- เพิ่ม `RiotMatchSource` สำหรับ matchlist/detail endpoints ซึ่งยังไม่ถูกเรียกจากเว็บต้นแบบและต้องใช้ production key เมื่อได้รับอนุมัติ
- เพิ่มการค้นหาด้วย Riot ID (`POST /api/v1/profiles/lookup`) แบบ opt-in only ตามนโยบาย Riot Games พร้อม Private Profile Gate ที่ตอบ `403` ข้อความเดียวกันทั้งบัญชีที่ไม่ยินยอมและบัญชีที่ไม่มีอยู่จริง (กัน account enumeration)
- เพิ่ม Security Hardening: HTTP security headers (strict CSP, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`), in-memory rate limiting (20 req/60s per IP), non-root `appuser` ใน Dockerfile และ `read_only: true` + `no-new-privileges:true` ใน Compose
- เตรียม [ร่างคำขอ Riot production access](./docs/riot-production-application-draft.md) โดยยังไม่ใส่ข้อมูลติดต่อ/credentials และยังไม่ยื่นคำขอ

### ยังไม่เริ่ม/ติด dependency ภายนอก

- RSO login/consent, public account linking และการอนุมัติ production API key
- ยืนยัน Riot match payload จริงและทำ source normalization adapter
- PostgreSQL repository สำหรับโปรไฟล์ opt-in และ aggregates จริง
- Daily/manual sync ที่เขียนเข้าคลังข้อมูลจริง
- Production HTTPS/callback, AWS service selection, AWS deployment และการทบทวน Privacy/Terms

ต้นแบบรอบนี้ยังไม่ได้เชื่อมบัญชีจริงและยังไม่ได้ deploy บน AWS; ห้ามใช้กับข้อมูลผู้เล่นจริงจนกว่า RSO, Riot approval, privacy flow และการจัดการ secrets จะพร้อม

## 14. ผลการค้นคว้าและแหล่งอ้างอิง

### Riot Games

- [VALORANT Developer API Policy และ API endpoints](https://developer.riotgames.com/docs/valorant) — การลงทะเบียน product, RSO opt-in, production key, matchlist/detail endpoints และข้อกำหนดการแสดงข้อมูลผู้เล่น
- [Riot Developer API FAQs](https://developer.riotgames.com/docs/faqs) — ไม่มี personal API key สำหรับ VALORANT; แอป public ต้องยื่น production access และการพิจารณาอาจใช้เวลาหลายสัปดาห์
- [Riot Developer Portal: API rate limits](https://developer.riotgames.com/docs/portal) — rate limits, HTTP 429 และแนวทางให้ client หยุดตาม `Retry-After`

### Tracker Network

- [Tracker: Important message regarding your VALORANT profile](https://tracker.gg/valorant/articles/important-message-regarding-your-valorant-profile/) — บทความปี 2020 อธิบายการเชื่อม Riot account/การใช้ Riot API ในโปรไฟล์ยุคนั้น และกล่าวถึงข้อจำกัดประวัติย้อนหลัง
- [Tracker VALORANT App](https://tracker.gg/valorant/app/) — แอป Windows ที่ใช้ Overwolf และโฆษณาความสามารถด้าน match history; เอกสารสาธารณะไม่ได้อธิบาย data flow ปัจจุบันครบถ้วน
- [Tracker Network Developer API FAQ](https://trackernetwork.freshdesk.com/support/solutions/articles/19000152565-developer-apis-faqs) — ไม่ให้ API สำหรับ VALORANT และห้าม scrape เว็บ
- [Tracker stats update discussion](https://feedback.tracker.gg/t/how-frequently-are-stats-updated-per-game/60571) — เจ้าหน้าที่อธิบายการอัปเดตแบบมี delay/cache; ไม่ควรอาศัย Tracker เป็นบริการ sync แบบ real-time

### AWS

- [AWS Free account plan](https://docs.aws.amazon.com/us_en/awsaccountbilling/latest/aboutv2/free-tier-plans.html) — Free plan, เครดิต, ระยะเวลา และการปิดบัญชีเมื่อแผนสิ้นสุด
- [AWS Free Tier FAQ](https://aws.amazon.com/free/free-tier-faqs/) — เงื่อนไขการใช้เครดิตและการเก็บข้อมูลหลัง Free plan หมด
- [AWS Budgets cost notifications](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) — แจ้งเตือนอาจล่าช้าจากเวลาใช้งาน/เวลาคิด billing
- [AWS Privacy Notice](https://aws.amazon.com/privacy/) — ผู้ใช้อายุต่ำกว่า 18 ปีต้องใช้ AWS โดยมีผู้ปกครองหรือผู้ดูแลร่วม
