# mt5-sync

สคริปต์ Python ที่ดึงประวัติการเทรดจาก MetaTrader 5 บนคอมเครื่องนี้ แล้วส่งขึ้น Supabase
(โปรเจกต์ `supabase-seed-data`, schema `trading`) ให้หน้าเว็บ `/trades` แสดงผล

ออเดอร์ที่เปิดจากแอป MT5 บนมือถือจะถูกเก็บไว้ที่เซิร์ฟเวอร์โบรกเกอร์ พอล็อกอินบัญชีเดียวกันใน MT5
บนคอม สคริปต์นี้จะเห็นประวัติครบทุกออเดอร์

## ตั้งค่าครั้งแรก

### 1. เปิด schema `trading` ให้หน้าเว็บเข้าถึงได้ (ทำครั้งเดียว)

ไปที่ Supabase dashboard ของโปรเจกต์ `supabase-seed-data` → **Project Settings → Data API**
(หรือเปิดลิงก์ <https://supabase.com/dashboard/project/xfafvwecxcpidoliuqpg/settings/api>)
แล้วเพิ่ม `trading` ในช่อง **Exposed schemas** จากนั้นกด Save

ตาราง trading เปิดให้เฉพาะคนที่ล็อกอินแล้วและอยู่ในรายชื่อ `trading.viewers` เท่านั้น
คนที่ไม่ได้ล็อกอินและผู้ใช้คนอื่นของระบบโบสถ์จะไม่เห็นข้อมูลเทรด

### 2. สร้างบัญชีสำหรับล็อกอินหน้าเว็บ

ไปที่ **Authentication → Users → Add user → Create new user** กรอกอีเมลกับรหัสผ่าน
แล้วติ๊ก Auto Confirm User (ถ้ามีบัญชีในโปรเจกต์นี้อยู่แล้วจะใช้บัญชีเดิมก็ได้)

### 3. ให้สิทธิ์บัญชีนั้นดูข้อมูลเทรด

เปิด **SQL Editor** แล้วรัน (เปลี่ยนอีเมลเป็นของคุณ):

```sql
insert into trading.viewers (user_id, note)
select id, 'owner' from auth.users where email = 'you@example.com';
```

### 4. ลง MT5 บนคอม

ดาวน์โหลด MetaTrader 5 แบบ desktop จากเว็บโบรกเกอร์ แล้วล็อกอินบัญชีเทรดหนึ่งครั้ง
แนะนำให้ล็อกอินด้วย **investor password** ซึ่งดูได้อย่างเดียว เปิดหรือปิดออเดอร์ไม่ได้
ถ้ายังไม่มี ขอจากโบรกเกอร์ หรือตั้งเองใน MT5 desktop ที่เมนู
Tools → Options → Server → Change แล้วเลือกเปลี่ยน investor password

### 5. ติดตั้ง Python และไลบรารี

ลง Python 3.12 จาก python.org (ติ๊ก "Add python.exe to PATH") แล้วเปิด Command Prompt:

```bat
cd C:\code\dashboard-trading-shadcn\mt5-sync
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
notepad .env
```

กรอกค่าใน `.env`:

- `MT5_LOGIN`, `MT5_PASSWORD`, `MT5_SERVER` คือเลขบัญชี รหัส (investor) และชื่อเซิร์ฟเวอร์ตามที่เห็นในแอป MT5
- `SUPABASE_EMAIL`, `SUPABASE_PASSWORD` คืออีเมลและรหัสเดียวกับที่ใช้ล็อกอินหน้าเว็บ (บัญชีจากขั้นที่ 2)
- `BROKER_TZ` ปล่อยเป็น `ny` ไว้ก่อน แล้วค่อยเช็กในขั้นถัดไป

ไฟล์ `.env` เก็บรหัสผ่าน ห้ามส่งให้ใครหรือ commit ขึ้น git (ตั้ง .gitignore ไว้แล้ว)

### 6. ทดสอบ

```bat
run_sync.bat --check-time
run_sync.bat
```

- `--check-time` ใช้เช็กว่าตั้ง `BROKER_TZ` ถูกไหม ต้องรันตอนตลาดเปิด ถ้าสคริปต์เตือนว่าไม่ตรง ให้แก้ตามที่บอก
- รอบแรกสคริปต์จะดึงประวัติทั้งหมดของบัญชี รอบต่อไปจะดึงเฉพาะดีลใหม่ (ย้อนหลังจากดีลล่าสุด `LOOKBACK_DAYS` วัน)
- ถ้าเปลี่ยน `BROKER_TZ` ภายหลัง ให้รัน `run_sync.bat --full` เพื่อคำนวณเวลาใหม่ทั้งหมด

### 7. ตั้งให้รันเองทุกชั่วโมง (ตอนเปิดคอม)

```bat
schtasks /create /tn "MT5 Sync" /sc hourly /tr "C:\code\dashboard-trading-shadcn\mt5-sync\run_sync.bat"
```

หรือตั้งผ่าน Task Scheduler → Create Basic Task ก็ได้ งานนี้ต้องรันตอนล็อกอิน Windows อยู่
เพราะสคริปต์ต้องเปิดโปรแกรม MT5 ขึ้นมา

## ข้อมูลที่เก็บ

| ที่เก็บ | มีอะไร |
| --- | --- |
| `trading.accounts` | ข้อมูลบัญชี เช่น โบรกเกอร์ สกุลเงิน balance และเวลา sync ล่าสุด |
| `trading.deals` | ทุกดีลจาก MT5 (เข้า ออก ฝาก ถอน) เวลาเก็บไว้ทั้งแบบเวลาเซิร์ฟเวอร์และ UTC |
| `trading.positions` (view) | รวมดีลเป็นรายเทรด พร้อมกำไรสุทธิ, RR ที่ตั้งไว้ และ R ที่ได้ |

R ที่ได้ = ระยะราคาที่ได้ ÷ ระยะ SL ตอนเปิดออเดอร์ (ยังไม่หักค่าคอม)
ระบบจะคำนวณได้เฉพาะเทรดที่ตั้ง SL ไว้ตอนส่งคำสั่ง ถ้าตั้ง SL ทีหลัง ช่องนี้จะว่าง

## ถ้ามีปัญหา

ดูข้อความล่าสุดได้ในไฟล์ `sync.log` ในโฟลเดอร์นี้

| ข้อความ | ต้องทำอะไร |
| --- | --- |
| ยังไม่ได้เพิ่ม schema 'trading' ใน Exposed schemas | ทำขั้นที่ 1 |
| บัญชี Supabase นี้ยังไม่มีสิทธิ์ | ทำขั้นที่ 3 |
| ล็อกอิน Supabase ไม่ผ่าน | เช็ก `SUPABASE_EMAIL` / `SUPABASE_PASSWORD` |
| เปิด/ล็อกอิน MT5 ไม่สำเร็จ | เช็กเลขบัญชี รหัส ชื่อเซิร์ฟเวอร์ และถ้าลง MT5 ไว้หลายตัวให้ใส่ `MT5_PATH` |
