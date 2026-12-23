# คู่มือ Deploy บน AWS Free Account Plan (Single EC2 + Docker Compose)

> **เป้าหมาย:** ทดลอง deploy ระบบจริงบน AWS เพื่อเรียนรู้ Cloud Operations และเก็บผลงานใส่ Resume โดย **คุมงบ 0 บาท/เดือน** (ห้ามอัปเกรดเป็น Paid Plan)  
> **อ้างอิง:** [VALORANT_WRAPPED_PLAN.md](./VALORANT_WRAPPED_PLAN.md)

---

## 1. Pre-flight Checklist (ก่อนสร้างเครื่อง)

- [ ] ใช้ **AWS Free Account Plan** เท่านั้น *(เมื่อครบ 6 เดือนหรือเครดิตหมด บัญชีปิดอัตโนมัติ)*
- [ ] หากผู้ใช้อายุต่ำกว่า 18 ปี ต้องเปิดและดูแลบัญชีร่วมกับผู้ปกครอง/ผู้ดูแลตาม AWS Privacy Notice
- [ ] ตั้ง **AWS Budgets / Cost Alert** แจ้งเตือนทางอีเมล *(เป็นสัญญาณเตือน ไม่ใช่ hard spending limit)*
- [ ] เลือก Region: ใช้ **`ap-south-1` (Mumbai)** ซึ่งเป็น region ที่ AWS Free Plan ผูกไว้ให้ *(โซน `ap-southeast-1` ถูกล็อกบน Free Plan เว้นแต่อัปเกรด)*
- [ ] **จดวัน Export / Teardown ล่วงหน้า** อย่างน้อย 7 วันก่อน Free Plan หมดอายุ

---

## 2. การตั้งค่า EC2 Instance

| รายการ | ค่าแนะนำ |
|---|---|
| **OS Image (AMI)** | Ubuntu Server 24.04 LTS (HVM) **Arm64** (`ami-0209a4f7d15e83b70`) |
| **Instance Type** | **`t4g.micro`** (Arm64 Graviton, 2 vCPU / 1 GiB RAM, `$0.0056/hr` — ใช้เครดิต 6 เดือนราว `~$34` รวม EBS) |
| **Storage (EBS)** | **20 GB gp3** (เพียงพอสำหรับ Docker images + PostgreSQL + backups) |
| **Key Pair** | สร้าง `.pem` ใหม่และ `chmod 400 valorant-key.pem` ในเครื่องตัวเอง |
| **Swap (ถ้า RAM 1 GB)** | แนะนำสร้าง swap 1–2 GB เพื่อกัน OOM ตอน `docker compose build` |

### Security Group (Inbound Rules — Least Privilege)

| Port | Protocol | Source | หมายเหตุ |
|---|---|---|---|
| `22` | TCP | **My IP** | SSH เข้าไปดูแลเครื่องเท่านั้น |
| `80` / `443` | TCP | `0.0.0.0/0` | เปิดเฉพาะตอนตั้ง Caddy/Nginx หรือเปิดเว็บให้ HR เข้าดู |
| **`5432` / `5433` / `5050`** | — | **ห้ามเปิด** | PostgreSQL อยู่ภายใน Docker network เท่านั้น |

### IAM Role (ทางเลือก — เฉพาะกรณีอยาก Backup ขึ้น S3)

สร้าง IAM Role ผูกเข้า EC2 (ไม่ต้องวาง AWS Access Key ใน `.env`) ด้วยสิทธิ์แคบที่สุด:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket"],
      "Resource": [
        "arn:aws:s3:::<YOUR_BUCKET_NAME>",
        "arn:aws:s3:::<YOUR_BUCKET_NAME>/backups/*"
      ]
    }
  ]
}
```

---

## 3. ติดตั้ง Docker & Deploy โปรเจกต์บน EC2

SSH เข้าเครื่อง EC2:

```bash
ssh -i /path/to/valorant-key.pem ubuntu@<EC2_PUBLIC_IP>
```

ติดตั้ง Docker Engine & Docker Compose plugin:

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 git gzip
sudo usermod -aG docker "$USER"
# ออกจาก SSH แล้วเข้าใหม่เพื่อให้สิทธิ์ docker ทำงาน
```

(แนะนำถ้า RAM 1 GB) สร้าง swap 2 GB:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Clone repo และตั้ง `.env`:

```bash
git clone https://github.com/YummieGG/valorant-dwh-project.git
cd valorant-dwh-project
cp .env.example .env
nano .env
```

ค่าที่ **ต้องตั้งจริง** ใน `.env` บน EC2:
- `POSTGRES_USER` (เช่น `valorant_admin`)
- `POSTGRES_PASSWORD` (ตั้งรหัสผ่านสุ่มยาวๆ ห้ามใช้ `password`!)
- `POSTGRES_DB=valorant_db`
- `HENRIK_API=<your_key>` (ถ้าจะรัน crawler)
- `BACKUP_S3_BUCKET=<your_bucket>` (ทางเลือก ถ้าผูก IAM Role + ติดตั้ง `awscli`)

เปิดระบบ (`postgres` + `wrapped-web`):

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

ทดสอบหน้าเว็บผ่าน SSH Tunnel จากเครื่องตัวเอง (ปลอดภัยสุด ยังไม่ต้องเปิด port 80/443):

```bash
ssh -i /path/to/valorant-key.pem -L 8000:127.0.0.1:8000 ubuntu@<EC2_PUBLIC_IP>
# เปิดเบราว์เซอร์ที่ http://127.0.0.1:8000
```

---

## 4. รัน Pipeline (`load` + `dbt build`) แบบประหยัด RAM

`pipeline` ใช้ `profiles: ["pipeline"]` จึงไม่เปิดค้าง 24 ชม. เพื่อประหยัด RAM บน EC2 เครื่องเล็ก:

```bash
# Build image ครั้งแรก
docker compose -f docker-compose.prod.yml --profile pipeline build pipeline

# รันโหลดข้อมูล + dbt build
docker compose -f docker-compose.prod.yml --profile pipeline run --rm pipeline \
  sh -c "python src/scripts/load_bronze_to_postgres.py --include-archive && cd dbt && dbt build --profiles-dir ."

# (ถ้าต้องการรัน crawler ด้วย)
docker compose -f docker-compose.prod.yml --profile pipeline run --rm pipeline \
  sh -c "python src/crawler/prefect_crawler.py && python src/scripts/load_bronze_to_postgres.py && cd dbt && dbt build --profiles-dir ."
```

ตั้งเวลารันอัตโนมัติรายวันด้วย `crontab -e` (เวลา 20:00 UTC = **03:00 น. เวลาไทย**):

```cron
0 20 * * * /home/ubuntu/valorant-dwh-project/scripts/run_daily_pipeline.sh >> /home/ubuntu/valorant-dwh-project/logs/cron.log 2>&1
```

> สคริปต์ `scripts/run_daily_pipeline.sh` มี `flock` กันรันซ้อน, bootstrap `crawler_state.json` อัตโนมัติจาก `marts.dim_player` ถ้ายังไม่มี, รัน `prefect_crawler.py` → `load_bronze_to_postgres.py` → `dbt build` → `backup_postgres.sh`, และเก็บ backup ล่าสุดไว้ 7 ไฟล์อัตโนมัติเพื่อไม่ให้ EBS เต็ม

---

## 5. เปิดเว็บผ่าน HTTPS ฟรี (Caddy Reverse Proxy)

- **Automatic HTTPS ใน `docker-compose.prod.yml`:** container `caddy` (`caddy:2-alpine`) ใช้ [Caddyfile](../Caddyfile) ออกใบรับรอง TLS อัตโนมัติ (Let's Encrypt / ZeroSSL) และส่งต่อทราฟฟิกไปยัง `wrapped-web:8000` ภายใน Docker network พร้อมบังคับ header `Strict-Transport-Security`
  1. ตั้งค่าใน `.env` บน EC2:
     - `WRAPPED_DOMAIN=13-202-139-134.sslip.io` *(ฟรี 0 บาท ไม่ต้องสมัครเพิ่ม — หรือสลับเป็น DuckDNS ฟรี เช่น `valorant-wrapped.duckdns.org` หรือโดเมนส่วนตัวได้ทันที)*
     - `WRAPPED_BIND=127.0.0.1` *(ไม่เปิด port `8000` ออกภายนอกโดยตรง)*
  2. Security Group: เปิด inbound **TCP `80`** และ **TCP `443`** (`0.0.0.0/0`) และ **ปิด TCP `8000`** (คง `22` เฉพาะ My IP และห้ามเปิด `5432`/`5433`/`5050`)
  3. รัน `docker compose -f docker-compose.prod.yml up -d --build` แล้วเข้าผ่าน `https://<WRAPPED_DOMAIN>` *(จำเป็นตอนเชื่อม **Riot Sign On (RSO)** จริง)*
- **S3 Bronze Data Lake (`S3_BUCKET`):** โค้ด `load_bronze_to_postgres.py` และ `prefect_crawler.py` รองรับการเก็บและอ่าน Raw JSON จาก S3 ผ่าน EC2 IAM Role แล้ว *(หมายเหตุ: บัญชี AWS Starter Free Plan บางบัญชีล็อกหน้า S3 Console ทำให้ระบบ fallback ไปใช้ local/EBS storage อัตโนมัติเมื่อ `S3_BUCKET` ว่าง)*
- **เชื่อมต่อ Wrapped กับ PostgreSQL (`WRAPPED_DATA_SOURCE`):** `src/wrapped/postgres_repository.py` พร้อมสลับอ่านจาก `marts.*` + `marts.wrapped_opt_in_profiles` เมื่อตั้ง `WRAPPED_DATA_SOURCE=postgres` (ค่าเริ่มต้นคือ `sample` ระหว่างรอ Riot Production Key & RSO)

### 5.1 Automated CD (Pull-Based, CI-Gated GitOps — ไร้ SSH Key & ไร้ Static Key)

เพราะ AWS Starter Free Plan ล็อกการสร้าง IAM OIDC Identity Provider ระบบจึงใช้ท่า **Pull-Based GitOps CD** (หลักการเดียวกับ ArgoCD/Flux) แทนการเปิด SSH หรือฝาก AWS Access Key ไว้ใน GitHub Secrets:

```cron
*/5 * * * * /home/ubuntu/valorant-dwh-project/scripts/gitops_cd_sync.sh >> /home/ubuntu/valorant-dwh-project/logs/cd.log 2>&1
```

- **การทำงาน:** ทุก 5 นาที `scripts/gitops_cd_sync.sh` เทียบ `HEAD` กับ `origin/main` (ใช้ `flock` กันรันซ้อน และไม่เรียก GitHub API ถ้า commit ตรงกันอยู่แล้ว)
- **CI-Gated Safety:** หากพบ commit ใหม่ จะเช็กสถานะ GitHub Actions workflow **`CI`** ผ่าน GitHub API และจะรัน `scripts/deploy_prod.sh` (`git pull` + `docker compose up -d --build` + healthcheck) **เฉพาะเมื่อ `CI` ผ่าน `success` เท่านั้น**
- **Security & Cost:** งบ **0 บาท/เดือน**, ไม่ต้องเปิด inbound SSH port `22`, ไม่เก็บ AWS/SSH key ค้างไว้บน GitHub และดู log ได้ที่ `logs/cd.log`

---

## 6. Backup, Restore & Teardown (ก่อน Free Plan หมด)

### สำรองฐานข้อมูล (Local หรือ S3)
```bash
./scripts/backup_postgres.sh
```

### กู้คืนฐานข้อมูล
```bash
./scripts/restore_postgres.sh backups/<filename>.sql.gz
```

### Export กลับเครื่องตัวเอง + ปิดระบบ (Phase 6 Exit Checklist)
1. รัน `./scripts/backup_postgres.sh`
2. ดึงไฟล์ backup กลับเครื่องด้วย `scp`:
   ```bash
   scp -i /path/to/valorant-key.pem ubuntu@<EC2_PUBLIC_IP>:~/valorant-dwh-project/backups/*.sql.gz ./
   ```
3. เก็บ screenshot / architecture diagram ไว้ใส่ README และ Resume
4. ปิด container:
   ```bash
   docker compose -f docker-compose.prod.yml down -v
   ```
5. เข้า **AWS Console** เพื่อ:
   - **Terminate** EC2 instance + ตรวจว่า **EBS volume** ถูกลบแล้ว
   - ลบ **S3 bucket** (ถ้าสร้างไว้) และ **Elastic IP** (ถ้าเคยผูกไว้)
   - ย้ายลิงก์ Resume ไปยัง hosting ฟรีถาวร (เช่น Render Free) หรือ GitHub repo
