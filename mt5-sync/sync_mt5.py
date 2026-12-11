"""
ดึงประวัติการเทรดจาก MetaTrader 5 บนเครื่องนี้ แล้วส่งขึ้น Supabase (schema: trading)

sync ทุกบัญชีที่เพิ่มไว้ในหน้าเว็บ (ตาราง trading.accounts ที่ยังไม่ได้กด "หยุด sync")
โดยวนล็อกอินทีละบัญชีบนโปรแกรม MT5 ตัวเดียวด้วยรหัส investor
รหัสในเว็บถูกเข้ารหัสด้วยกุญแจ sync_key.pem ที่อยู่บนคอมนี้เท่านั้น

วิธีใช้:
    python sync_mt5.py                 ดึงดีลใหม่ของทุกบัญชี (ย้อนหลังตาม LOOKBACK_DAYS จากดีลล่าสุดที่มี)
    python sync_mt5.py --full          ดึงประวัติทั้งหมดใหม่
    python sync_mt5.py --account 1234  ทำเฉพาะบัญชีนี้
    python sync_mt5.py --check-time    เช็กว่าตั้งเวลาโบรกเกอร์ถูกไหม แล้วจบ (ไม่ส่งข้อมูล)
    python sync_mt5.py --calendar-only ส่งเฉพาะปฏิทินข่าว (ไม่ล็อกอินบัญชี)
    python sync_mt5.py --candles-full  ดึงแท่งเทียนทองคำ (หน้า /gold-chart) ใหม่ทั้งหมด

ทุกรอบจะดึงแท่งเทียนทองคำจากบัญชีที่ตั้งเป็น "แหล่งราคา" ในหน้าเว็บกราฟทองคำ (ดู README)

ทุกรอบจะส่งปฏิทินข่าวที่ Service EconomicCalendarExport ใน MT5 เขียนไว้ขึ้นไปด้วย (ดู README)

ตั้งค่าอยู่ในไฟล์ .env (ดู .env.example) ส่วนรายชื่อบัญชีอยู่ในหน้าเว็บ
"""

from __future__ import annotations

import argparse
import base64
import json
import logging
import os
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
KEY_FILE = HERE / "sync_key.pem"
UTC = timezone.utc
NEW_YORK = ZoneInfo("America/New_York")
CHUNK_SIZE = 500

log = logging.getLogger("mt5-sync")


# --------------------------------------------------------------------------- #
# Broker server time -> UTC
# --------------------------------------------------------------------------- #
class BrokerClock:
    """แปลงเวลาเซิร์ฟเวอร์โบรกเกอร์ (ที่ MT5 ส่งมา) เป็น UTC

    rule:
      "ny"  = เวลานิวยอร์ก + 7 ชม. คือ GMT+2 ช่วงหน้าหนาว / GMT+3 ช่วงหน้าร้อน
              (โบรกเกอร์ส่วนใหญ่ใช้แบบนี้ ให้แท่งวันปิดตอน 17:00 นิวยอร์ก)
      ตัวเลข = ห่างจาก UTC คงที่ เช่น "2", "3", "0", "-5", "5.5"
    """

    def __init__(self, rule: str):
        self.rule = rule.strip().lower()
        if self.rule != "ny":
            try:
                self.fixed_hours = float(self.rule)
            except ValueError as exc:
                raise SystemExit(
                    f'BROKER_TZ="{rule}" ไม่ถูกต้อง ใส่ได้แค่ ny หรือตัวเลข เช่น 2, 3'
                ) from exc

    def to_utc(self, server_time: datetime) -> datetime:
        """server_time = datetime แบบไม่มี tz ตามนาฬิกาโบรกเกอร์"""
        if self.rule == "ny":
            ny_local = (server_time - timedelta(hours=7)).replace(tzinfo=NEW_YORK)
            return ny_local.astimezone(UTC)
        return (server_time - timedelta(hours=self.fixed_hours)).replace(tzinfo=UTC)

    def offset_hours_at(self, utc_time: datetime) -> float:
        if self.rule == "ny":
            ny = utc_time.astimezone(NEW_YORK)
            return ny.utcoffset().total_seconds() / 3600 + 7
        return self.fixed_hours

    def to_server(self, utc_time: datetime) -> datetime:
        hours = self.offset_hours_at(utc_time)
        return (utc_time + timedelta(hours=hours)).replace(tzinfo=None)


def server_dt_from_epoch(seconds: float) -> datetime:
    """MT5 เก็บเวลาเป็นวินาทีนับจาก 1970 แต่เป็นเวลาเซิร์ฟเวอร์ ไม่ใช่ UTC"""
    return datetime.fromtimestamp(seconds, UTC).replace(tzinfo=None)


def epoch_from_server_dt(server_time: datetime) -> int:
    return int(server_time.replace(tzinfo=UTC).timestamp())


# --------------------------------------------------------------------------- #
# Config
# --------------------------------------------------------------------------- #
@dataclass
class Config:
    mt5_login: int | None
    mt5_password: str | None
    mt5_server: str | None
    mt5_path: str | None
    broker_tz: str
    supabase_url: str
    supabase_key: str
    supabase_email: str
    supabase_password: str
    lookback_days: int
    calendar_file: Path


def default_calendar_file() -> Path:
    """โฟลเดอร์ Common\\Files ของ MT5 (ที่ Service เขียนไฟล์ด้วย FILE_COMMON)"""
    appdata = os.getenv("APPDATA") or str(Path.home() / "AppData" / "Roaming")
    return Path(appdata) / "MetaQuotes" / "Terminal" / "Common" / "Files" / "economic_calendar.json"


def load_config() -> Config:
    try:
        from dotenv import load_dotenv
    except ImportError:  # pragma: no cover
        raise SystemExit("ยังไม่ได้ติดตั้งไลบรารี ให้รัน: pip install -r requirements.txt")

    env_file = HERE / ".env"
    if not env_file.exists():
        raise SystemExit(f"ไม่พบไฟล์ {env_file} ให้ copy .env.example เป็น .env แล้วกรอกค่า")
    load_dotenv(env_file)

    def need(name: str) -> str:
        value = os.getenv(name, "").strip()
        if not value:
            raise SystemExit(f"ยังไม่ได้กรอก {name} ในไฟล์ .env")
        return value

    login = os.getenv("MT5_LOGIN", "").strip()
    return Config(
        mt5_login=int(login) if login else None,
        mt5_password=os.getenv("MT5_PASSWORD", "").strip() or None,
        mt5_server=os.getenv("MT5_SERVER", "").strip() or None,
        mt5_path=os.getenv("MT5_PATH", "").strip() or None,
        broker_tz=os.getenv("BROKER_TZ", "ny").strip() or "ny",
        supabase_url=need("SUPABASE_URL"),
        supabase_key=need("SUPABASE_PUBLISHABLE_KEY"),
        supabase_email=need("SUPABASE_EMAIL"),
        supabase_password=need("SUPABASE_PASSWORD"),
        lookback_days=int(os.getenv("LOOKBACK_DAYS", "7") or 7),
        calendar_file=Path(os.getenv("CALENDAR_FILE", "").strip() or default_calendar_file()),
    )


# --------------------------------------------------------------------------- #
# MT5 -> rows
# --------------------------------------------------------------------------- #
def _num(value: Any) -> float:
    return float(value) if value is not None else 0.0


def deal_to_row(
    deal: Any,
    login: int,
    clock: BrokerClock,
    order_sltp: dict[int, tuple[float, float]],
    digits: dict[str, int | None] | None = None,
) -> dict[str, Any]:
    """แปลง TradeDeal ของ MT5 เป็นแถวของตาราง trading.deals"""
    msc = getattr(deal, "time_msc", 0) or deal.time * 1000
    server_time = server_dt_from_epoch(msc / 1000)

    # SL/TP: ใช้ของดีลถ้า MT5 ให้มา ไม่งั้นใช้ของออเดอร์ที่ทำให้เกิดดีลนี้
    sl = _num(getattr(deal, "sl", 0))
    tp = _num(getattr(deal, "tp", 0))
    if not sl and not tp:
        sl, tp = order_sltp.get(deal.order, (0.0, 0.0))

    return {
        "account_login": login,
        "ticket": int(deal.ticket),
        "order_ticket": int(deal.order),
        "position_id": int(deal.position_id),
        "time_server": server_time.isoformat(timespec="milliseconds"),
        "time_utc": clock.to_utc(server_time).isoformat(timespec="milliseconds"),
        "type": int(deal.type),
        "entry": int(deal.entry),
        "reason": int(getattr(deal, "reason", 0)),
        "magic": int(getattr(deal, "magic", 0)),
        "symbol": deal.symbol or None,
        "volume": _num(deal.volume),
        "price": _num(deal.price),
        "sl": sl,
        "tp": tp,
        "commission": _num(deal.commission),
        "swap": _num(deal.swap),
        "profit": _num(deal.profit),
        "fee": _num(getattr(deal, "fee", 0)),
        "comment": getattr(deal, "comment", "") or None,
        "external_id": getattr(deal, "external_id", "") or None,
        "digits": (digits or {}).get(deal.symbol),
    }


def account_to_row(account: Any) -> dict[str, Any]:
    """ข้อมูลบัญชีจาก MT5 (ไม่แตะชื่อเล่น รหัส หรือเวลาโบรกเกอร์ที่ตั้งในเว็บ)"""
    return {
        "login": int(account.login),
        "server": account.server,
        "name": account.name or None,
        "company": account.company or None,
        "currency": account.currency or None,
        "leverage": int(account.leverage),
        "trade_mode": int(account.trade_mode),
        "balance": _num(account.balance),
        "equity": _num(account.equity),
        "updated_at": datetime.now(UTC).isoformat(),
    }


def chunked(items: list[dict[str, Any]], size: int) -> Iterable[list[dict[str, Any]]]:
    for i in range(0, len(items), size):
        yield items[i : i + size]


# --------------------------------------------------------------------------- #
# MT5 helpers
# --------------------------------------------------------------------------- #
def start_mt5(mt5: Any, cfg: Config) -> None:
    """เปิด/เชื่อมต่อโปรแกรม MT5 (ยังไม่ล็อกอิน ล็อกอินทีละบัญชีใน login_mt5)"""
    kwargs: dict[str, Any] = {"timeout": 60_000}
    if cfg.mt5_path:
        kwargs["path"] = cfg.mt5_path
    if not mt5.initialize(**kwargs):
        code, message = mt5.last_error()
        raise SystemExit(
            f"เปิด MT5 ไม่สำเร็จ ({code}: {message})\n"
            "เช็กว่าลงโปรแกรม MT5 บนเครื่องนี้แล้ว (ถ้าลงไว้หลายตัวให้ใส่ MT5_PATH ใน .env)"
        )


def login_mt5(mt5: Any, login: int, password: str, server: str) -> Any:
    """ล็อกอินบัญชีด้วยรหัส investor คืน account_info หรือ raise AccountError"""
    if not mt5.login(login, password=password, server=server, timeout=60_000):
        code, message = mt5.last_error()
        raise AccountError(f"ล็อกอิน MT5 ไม่ผ่าน ({code}: {message}) เช็กรหัส investor และชื่อเซิร์ฟเวอร์")
    account = mt5.account_info()
    if account is None:
        raise AccountError(f"อ่านข้อมูลบัญชีไม่ได้: {mt5.last_error()}")
    if int(account.login) != login:
        raise AccountError(f"MT5 ล็อกอินเป็นบัญชี #{account.login} แทนที่จะเป็น #{login}")
    return account


def detect_server_offset(mt5: Any) -> float | None:
    """ดูจาก tick ล่าสุดใน Market Watch ว่าตอนนี้เซิร์ฟเวอร์ห่าง UTC กี่ชม.
    คืน None ถ้าตลาดปิด (tick เก่า) เลยเดาไม่ได้"""
    symbols = mt5.symbols_get() or []
    newest = 0
    for s in symbols:
        if not getattr(s, "visible", False):
            continue
        tick = mt5.symbol_info_tick(s.name)
        if tick and tick.time > newest:
            newest = tick.time
    if not newest:
        return None
    diff = newest - datetime.now(UTC).timestamp()
    hours = round(diff / 1800) / 2
    if abs(diff - hours * 3600) > 300 or not -12 <= hours <= 14:
        return None
    return hours


def check_clock(mt5: Any, clock: BrokerClock) -> None:
    detected = detect_server_offset(mt5)
    expected = clock.offset_hours_at(datetime.now(UTC))
    if detected is None:
        log.info("ตอนนี้ตลาดปิด เช็กเวลาเซิร์ฟเวอร์ไม่ได้ (ใช้ BROKER_TZ=%s = GMT%+g)", clock.rule, expected)
    elif abs(detected - expected) < 0.01:
        log.info("เวลาเซิร์ฟเวอร์ตรงกับ BROKER_TZ=%s (GMT%+g)", clock.rule, expected)
    else:
        log.warning(
            "เวลาเซิร์ฟเวอร์ตอนนี้คือ GMT%+g แต่ BROKER_TZ=%s ให้ GMT%+g "
            "ควรแก้ BROKER_TZ ใน .env (ลอง ny หรือ %g)",
            detected, clock.rule, expected, detected,
        )


def fetch_order_sltp(mt5: Any, from_epoch: int, to_epoch: int) -> dict[int, tuple[float, float]]:
    orders = mt5.history_orders_get(from_epoch, to_epoch) or ()
    return {int(o.ticket): (_num(o.sl), _num(o.tp)) for o in orders}


def symbol_digits(mt5: Any, deals: Iterable[Any]) -> dict[str, int | None]:
    """จำนวนทศนิยมของราคาแต่ละคู่เงิน (เช่น EURUSD = 5) เอาไว้แสดงราคาให้เหมือนใน MT5"""
    result: dict[str, int | None] = {}
    for symbol in {d.symbol for d in deals if d.symbol}:
        info = mt5.symbol_info(symbol)
        result[symbol] = int(info.digits) if info is not None else None
    return result


def fill_missing_orders(mt5: Any, deals: Iterable[Any], order_sltp: dict[int, tuple[float, float]]) -> None:
    """ดีลขาเข้าที่หาออเดอร์ไม่เจอในช่วงเวลา (เช่น pending order ที่ตั้งไว้นาน) ค่อยถามทีละตัว"""
    for d in deals:
        if d.entry == 0 and d.order and d.order not in order_sltp:
            found = mt5.history_orders_get(ticket=d.order) or ()
            for o in found:
                order_sltp[int(o.ticket)] = (_num(o.sl), _num(o.tp))


# --------------------------------------------------------------------------- #
# Supabase helpers
# --------------------------------------------------------------------------- #
def explain_supabase_error(exc: Exception) -> str:
    text = str(exc)
    if "PGRST106" in text or "schema must be one of" in text:
        return "ยังไม่ได้เพิ่ม schema 'trading' ใน Exposed schemas ของ Supabase (ดู README ขั้นที่ 1)"
    if "42501" in text or "row-level security" in text or "permission denied" in text:
        return "บัญชี Supabase นี้ยังไม่มีสิทธิ์ (ต้องเพิ่ม user id ลงตาราง trading.viewers ก่อน)"
    return text


def connect_supabase(cfg: Config) -> Any:
    from supabase import ClientOptions, create_client

    client = create_client(
        cfg.supabase_url,
        cfg.supabase_key,
        options=ClientOptions(schema="trading", persist_session=False, auto_refresh_token=False),
    )
    try:
        client.auth.sign_in_with_password({"email": cfg.supabase_email, "password": cfg.supabase_password})
    except Exception as exc:
        raise SystemExit(f"ล็อกอิน Supabase ไม่ผ่าน: {exc}\nเช็ก SUPABASE_EMAIL / SUPABASE_PASSWORD ใน .env")
    return client


def latest_synced_server_time(client: Any, login: int) -> datetime | None:
    res = (
        client.table("deals")
        .select("time_server")
        .eq("account_login", login)
        .order("time_server", desc=True)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None
    # e.g. "2026-12-01T12:00:00.25" -> drop the fraction (older Pythons can't parse 2 digits)
    value = str(res.data[0]["time_server"]).replace(" ", "T").split(".")[0]
    return datetime.fromisoformat(value)


# --------------------------------------------------------------------------- #
# Password encryption (must match src/features/accounts/lib/encrypt.ts)
# --------------------------------------------------------------------------- #
class AccountError(Exception):
    """ปัญหาของบัญชีเดียว บันทึกลง sync_error แล้วไปบัญชีถัดไป"""


def _oaep() -> Any:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    return padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


def public_key_b64(private_key: Any) -> str:
    from cryptography.hazmat.primitives import serialization

    der = private_key.public_key().public_bytes(
        serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    return base64.b64encode(der).decode("ascii")


def load_or_create_key() -> tuple[Any, bool]:
    """กุญแจลับอยู่ในไฟล์ sync_key.pem บนคอมนี้เท่านั้น (ห้ามส่งให้ใครหรือ commit)"""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    if KEY_FILE.exists():
        return serialization.load_pem_private_key(KEY_FILE.read_bytes(), password=None), False
    key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    KEY_FILE.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    return key, True


def encrypt_password(private_key: Any, password: str) -> str:
    cipher = private_key.public_key().encrypt(password.encode("utf-8"), _oaep())
    return base64.b64encode(cipher).decode("ascii")


def decrypt_password(private_key: Any, password_enc: str) -> str:
    try:
        return private_key.decrypt(base64.b64decode(password_enc), _oaep()).decode("utf-8")
    except Exception as exc:
        raise AccountError(
            "ถอดรหัสผ่านไม่ได้ (กุญแจบนคอมเปลี่ยนไป) ให้ใส่รหัส investor ใหม่ในหน้าเว็บ"
        ) from exc


def publish_public_key(client: Any, private_key: Any, created: bool) -> None:
    public = public_key_b64(private_key)
    res = client.table("sync_keys").select("public_key").eq("id", 1).execute()
    current = res.data[0]["public_key"] if res.data else None
    if current == public:
        return
    client.table("sync_keys").upsert({"id": 1, "public_key": public}).execute()
    if created:
        log.info("สร้างกุญแจเข้ารหัสใหม่ที่ %s แล้ว และส่ง public key ขึ้นเว็บ", KEY_FILE.name)
    if current is not None:
        log.warning(
            "กุญแจบนคอมไม่ตรงกับที่เว็บใช้อยู่ ส่งกุญแจใหม่ขึ้นไปแล้ว "
            "บัญชีที่ใส่รหัสไว้ก่อนหน้านี้ต้องใส่รหัส investor ใหม่ในหน้าเว็บ"
        )


def migrate_env_account(client: Any, cfg: Config, private_key: Any) -> None:
    """ย้ายบัญชีที่เคยตั้งใน .env (MT5_LOGIN/MT5_PASSWORD) ขึ้นเว็บครั้งเดียว"""
    if not (cfg.mt5_login and cfg.mt5_password):
        return
    res = client.table("accounts").select("login, server, password_enc").eq("login", cfg.mt5_login).execute()
    row = res.data[0] if res.data else None
    if row and row.get("password_enc"):
        log.info(
            "บัญชี #%s อยู่ในเว็บแล้ว ลบ MT5_LOGIN / MT5_PASSWORD / MT5_SERVER ออกจาก .env ได้เลย",
            cfg.mt5_login,
        )
        return
    server = cfg.mt5_server or (row or {}).get("server")
    if not server:
        log.warning("ย้ายบัญชี #%s จาก .env ไม่ได้ เพราะไม่รู้ชื่อเซิร์ฟเวอร์ ใส่ MT5_SERVER ใน .env", cfg.mt5_login)
        return
    client.table("accounts").upsert(
        {
            "login": cfg.mt5_login,
            "server": server,
            "broker_tz": cfg.broker_tz,
            "password_enc": encrypt_password(private_key, cfg.mt5_password),
            "sync_error": None,
        }
    ).execute()
    log.info(
        "ย้ายบัญชี #%s จาก .env ขึ้นเว็บแล้ว (รหัสถูกเข้ารหัส) "
        "ลบ MT5_LOGIN / MT5_PASSWORD / MT5_SERVER ออกจาก .env ได้เลย จัดการบัญชีต่อในหน้าเว็บ",
        cfg.mt5_login,
    )


def accounts_to_sync(client: Any, only: int | None) -> list[dict[str, Any]]:
    query = (
        client.table("accounts")
        .select("login, server, nickname, broker_tz, password_enc")
        .eq("sync_enabled", True)
        .order("login")
    )
    if only:
        query = query.eq("login", only)
    return list(query.execute().data or [])


def mark_account(client: Any, login: int, error: str | None) -> None:
    now = datetime.now(UTC).isoformat()
    row: dict[str, Any] = {"sync_error": error, "last_attempt_at": now}
    if error is None:
        row["last_synced_at"] = now
    client.table("accounts").update(row).eq("login", login).execute()


# --------------------------------------------------------------------------- #
# Economic calendar (file written by mql5/EconomicCalendarExport.mq5)
# --------------------------------------------------------------------------- #
CALENDAR_STALE_HOURS = 1
EVENT_FIELDS = (
    "value_id", "event_id", "event_code", "event_name", "country_id", "country_code", "currency",
    "time_utc", "period", "importance", "event_type", "sector", "frequency", "unit", "multiplier",
    "digits", "actual", "forecast", "previous", "revised_previous", "impact", "source_url",
)


def english_name(name: str, code: str | None) -> str:
    """ชื่อข่าวเป็นภาษาตาม MT5 ถ้า MT5 ไม่ได้ตั้งเป็นภาษาอังกฤษ ใช้ event_code แทน
    เช่น nonfarm-payrolls -> Nonfarm Payrolls"""
    if name and name.isascii():
        return name
    if code:
        return " ".join(w.upper() if len(w) <= 3 else w.capitalize() for w in code.split("-"))
    return name


def calendar_rows(payload: dict[str, Any]) -> list[dict[str, Any]]:
    now = datetime.now(UTC).isoformat()
    rows: list[dict[str, Any]] = []
    for ev in payload.get("events") or []:
        row = {k: ev.get(k) for k in EVENT_FIELDS}
        if row["value_id"] is None or row["event_id"] is None or not row["time_utc"]:
            continue
        row["event_name"] = english_name(row.get("event_name") or "", row.get("event_code"))
        for k in ("event_code", "country_code", "currency", "unit", "source_url"):
            row[k] = row[k] or None
        for k in ("importance", "event_type", "multiplier", "impact"):  # not null in the table
            row[k] = int(row[k] or 0)
        row["updated_at"] = now
        rows.append(row)
    return rows


def sync_calendar(client: Any, cfg: Config) -> None:
    """อ่านไฟล์ปฏิทินข่าวแล้ว upsert ลง trading.economic_events (ไม่ทำให้ sync บัญชีล้ม)"""
    path = cfg.calendar_file
    if not path.exists():
        log.warning(
            "ไม่พบไฟล์ปฏิทินข่าว %s ยังไม่ได้เปิด Service EconomicCalendarExport ใน MT5 (ดู README)", path
        )
        return
    try:
        payload = json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception as exc:
        log.error("อ่านไฟล์ปฏิทินข่าวไม่ได้: %s", exc)
        return

    exported_at = payload.get("exported_at")
    if exported_at:
        age = datetime.now(UTC) - datetime.fromisoformat(exported_at.replace("Z", "+00:00"))
        if age > timedelta(hours=CALENDAR_STALE_HOURS):
            log.warning(
                "ไฟล์ปฏิทินข่าวเขียนไว้ตั้งแต่ %s (%.1f ชม.ก่อน) Service ใน MT5 ยังทำงานอยู่ไหม?",
                exported_at, age.total_seconds() / 3600,
            )
    lang = payload.get("terminal_language")
    if lang and lang.lower() not in ("english", "en"):
        log.info("MT5 ตั้งภาษาเป็น %s ชื่อข่าวอาจไม่ใช่ภาษาอังกฤษ ตั้งเป็น English ได้ที่ View > Languages", lang)

    rows = calendar_rows(payload)
    try:
        for part in chunked(rows, CHUNK_SIZE):
            client.table("economic_events").upsert(part, on_conflict="value_id").execute()
        client.table("calendar_status").upsert(
            {
                "id": 1,
                "exported_at": exported_at,
                "synced_at": datetime.now(UTC).isoformat(),
                "range_from": payload.get("range_from"),
                "range_to": payload.get("range_to"),
                "event_count": len(rows),
            }
        ).execute()
    except Exception as exc:
        log.error("ส่งปฏิทินข่าวขึ้น Supabase ไม่สำเร็จ: %s", explain_supabase_error(exc))
        return
    log.info("ส่งปฏิทินข่าวขึ้น Supabase แล้ว %d รายการ", len(rows))


# --------------------------------------------------------------------------- #
# Gold candles for /gold-chart (from the "price source" account)
# --------------------------------------------------------------------------- #
# (ชื่อ, ค่าคงที่ใน MetaTrader5, ดึงย้อนหลังกี่วัน: None = ทั้งหมดที่โบรกเกอร์มี)
CANDLE_TIMEFRAMES: tuple[tuple[str, str, int | None], ...] = (
    ("M15", "TIMEFRAME_M15", 730),
    ("H1", "TIMEFRAME_H1", None),
    ("H4", "TIMEFRAME_H4", None),
    ("D1", "TIMEFRAME_D1", None),
    ("W1", "TIMEFRAME_W1", None),
    ("MN1", "TIMEFRAME_MN1", None),
)
CANDLE_OVERLAP_BARS = 3       # ดึงทับแท่งล่าสุดที่มีอยู่ เผื่อแท่งที่ยังไม่ปิดตอน sync ครั้งก่อน
GOLD_SYMBOL_NAMES = ("XAUUSD", "GOLD", "XAUUSD.", "GOLDUSD")


def read_price_source(client: Any) -> dict[str, Any]:
    res = client.table("price_source").select("account_login, symbol").eq("id", 1).execute()
    return res.data[0] if res.data else {}


def price_source_login(source: dict[str, Any], accounts: list[dict[str, Any]]) -> int | None:
    """บัญชีที่ตั้งไว้ในเว็บ ถ้ายังไม่ได้ตั้งใช้บัญชีแรกที่ sync อยู่"""
    if source.get("account_login"):
        return int(source["account_login"])
    return int(accounts[0]["login"]) if accounts else None


def find_gold_symbol(mt5: Any, wanted: str | None) -> Any:
    """หา symbol ทองคำของโบรกเกอร์ (XAUUSD, XAUUSDm, GOLD ...) คืน symbol_info"""
    if wanted:
        info = mt5.symbol_info(wanted)
        if info is None:
            raise AccountError(f"ไม่พบ symbol {wanted} ในบัญชีนี้ เช็กชื่อในหน้าเว็บกราฟทองคำ")
        return info
    for name in GOLD_SYMBOL_NAMES:
        info = mt5.symbol_info(name)
        if info is not None:
            return info
    candidates = [s for s in (mt5.symbols_get("*XAU*") or ()) if s.name.upper().startswith("XAUUSD")]
    candidates += [s for s in (mt5.symbols_get("*GOLD*") or ()) if "USD" in s.name.upper() or s.name.upper() == "GOLD"]
    if not candidates:
        raise AccountError("หา symbol ทองคำไม่เจอ ใส่ชื่อ symbol เองในหน้าเว็บกราฟทองคำ")
    candidates.sort(key=lambda s: len(s.name))
    return candidates[0]


def latest_candle_server_time(client: Any, symbol: str, timeframe: str) -> datetime | None:
    res = (
        client.table("candles")
        .select("time_server")
        .eq("symbol", symbol)
        .eq("timeframe", timeframe)
        .order("time_server", desc=True)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None
    return datetime.fromisoformat(str(res.data[0]["time_server"]).replace(" ", "T").split(".")[0])


def rate_to_row(rate: Any, symbol: str, timeframe: str, clock: BrokerClock, now: str) -> dict[str, Any]:
    server_time = server_dt_from_epoch(int(rate["time"]))
    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "time_server": server_time.isoformat(),
        "time_utc": clock.to_utc(server_time).isoformat(),
        "open": float(rate["open"]),
        "high": float(rate["high"]),
        "low": float(rate["low"]),
        "close": float(rate["close"]),
        "tick_volume": int(rate["tick_volume"]),
        "spread": int(rate["spread"]),
        "real_volume": int(rate["real_volume"]),
        "synced_at": now,
    }


def copy_all_rates(mt5: Any, symbol: str, tf: int) -> Any:
    """แท่งทั้งหมดที่ MT5 มี (ไม่เกินค่า Max bars in chart ของโปรแกรม)"""
    info = mt5.terminal_info()
    maxbars = int(getattr(info, "maxbars", 0) or 0) or 100_000
    count = min(maxbars, 5_000_000)
    while count >= 1000:
        rates = mt5.copy_rates_from_pos(symbol, tf, 0, count)
        if rates is not None and len(rates):
            return rates
        count //= 2
    return mt5.copy_rates_from_pos(symbol, tf, 0, 1000)


def sync_candles(mt5: Any, client: Any, wanted_symbol: str | None, clock: BrokerClock, full: bool) -> None:
    """ดึงแท่งเทียนทองคำทุก timeframe ของบัญชีที่ล็อกอินอยู่ แล้วส่งขึ้น trading.candles"""
    info = find_gold_symbol(mt5, wanted_symbol)
    symbol = info.name
    mt5.symbol_select(symbol, True)  # ต้องอยู่ใน Market Watch MT5 ถึงจะโหลดประวัติให้
    now = datetime.now(UTC).isoformat()
    now_server = clock.to_server(datetime.now(UTC)) + timedelta(days=1)
    terminal = mt5.terminal_info()
    maxbars = int(getattr(terminal, "maxbars", 0) or 0)
    total = 0
    reset = False  # ดึงบาง timeframe ใหม่ทั้งชุด: ให้เว็บล้าง cache แท่งเทียนในเบราว์เซอร์

    for name, const, days in CANDLE_TIMEFRAMES:
        tf = getattr(mt5, const)
        last = None if full else latest_candle_server_time(client, symbol, name)
        if last is not None:
            # แท่งล่าสุดที่มีอยู่ถอยไปอีกนิด แล้วดึงถึงตอนนี้
            step = {"M15": 15, "H1": 60, "H4": 240, "D1": 1440, "W1": 10080, "MN1": 44640}[name]
            start = last - timedelta(minutes=step * CANDLE_OVERLAP_BARS)
            rates = mt5.copy_rates_range(symbol, tf, epoch_from_server_dt(start), epoch_from_server_dt(now_server))
        elif days is not None:
            rates = mt5.copy_rates_range(
                symbol, tf, epoch_from_server_dt(now_server - timedelta(days=days + 1)), epoch_from_server_dt(now_server)
            )
        else:
            rates = copy_all_rates(mt5, symbol, tf)
        if rates is None:
            log.warning("ดึงแท่ง %s %s ไม่ได้: %s", symbol, name, mt5.last_error())
            continue
        rows = [rate_to_row(r, symbol, name, clock, now) for r in rates]
        if last is None:
            reset = True
        for part in chunked(rows, 1000):
            client.table("candles").upsert(part, on_conflict="symbol,timeframe,time_server").execute()
        total += len(rows)
        if rows:
            log.info("แท่ง %s %s: %d แท่ง (%s ถึง %s)", symbol, name, len(rows), rows[0]["time_server"][:16], rows[-1]["time_server"][:16])
        if last is None and days is None and maxbars and len(rows) >= maxbars:
            log.warning(
                "แท่ง %s ได้มาเท่ากับค่า Max bars in chart (%d) ของ MT5 อาจยังไม่ครบ "
                "ตั้งเป็น Unlimited ที่ Tools > Options > Charts แล้วรัน --candles-full",
                name, maxbars,
            )

    status: dict[str, Any] = {
        "id": 1,
        "resolved_symbol": symbol,
        "digits": int(info.digits),
        "point": float(info.point),
        "synced_at": datetime.now(UTC).isoformat(),
        "sync_error": None,
        "updated_at": datetime.now(UTC).isoformat(),
    }
    if reset:
        status["candles_reset_at"] = status["synced_at"]
    client.table("price_source").upsert(status).execute()
    log.info("ส่งแท่งเทียนทองคำ %s ขึ้น Supabase แล้ว %d แท่ง", symbol, total)


def mark_candles_error(client: Any, message: str) -> None:
    try:
        client.table("price_source").upsert(
            {"id": 1, "sync_error": message[:500], "updated_at": datetime.now(UTC).isoformat()}
        ).execute()
    except Exception as exc:
        log.error("บันทึกสถานะแท่งเทียนไม่ได้: %s", explain_supabase_error(exc))


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def setup_logging() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:
        pass
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s", "%Y-%m-%d %H:%M:%S")
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(fmt)
    logfile = logging.FileHandler(HERE / "sync.log", encoding="utf-8")
    logfile.setFormatter(fmt)
    log.setLevel(logging.INFO)
    log.addHandler(console)
    log.addHandler(logfile)


def sync_account(
    mt5: Any, client: Any, cfg: Config, args: argparse.Namespace, account: Any, clock: BrokerClock
) -> int:
    """ดึงดีลของบัญชีที่ล็อกอินอยู่ แล้วส่งขึ้น Supabase คืนจำนวนดีล"""
    login = int(account.login)
    client.table("accounts").upsert(account_to_row(account)).execute()

    last = None if args.full else latest_synced_server_time(client, login)
    if last is None:
        from_server = datetime(2000, 1, 1)
        log.info("ดึงประวัติทั้งหมดของบัญชี")
    else:
        from_server = last - timedelta(days=cfg.lookback_days)
        log.info("ดึงดีลตั้งแต่ %s (เวลาเซิร์ฟเวอร์)", from_server)

    from_epoch = epoch_from_server_dt(from_server)
    to_epoch = int(datetime.now(UTC).timestamp()) + 3 * 86400  # เผื่อเวลาเซิร์ฟเวอร์นำหน้า UTC

    deals = mt5.history_deals_get(from_epoch, to_epoch)
    if deals is None:
        raise AccountError(f"ดึงดีลจาก MT5 ไม่ได้: {mt5.last_error()}")

    order_sltp = fetch_order_sltp(mt5, from_epoch - 30 * 86400, to_epoch)
    fill_missing_orders(mt5, deals, order_sltp)
    digits = symbol_digits(mt5, deals)
    rows = [deal_to_row(d, login, clock, order_sltp, digits) for d in deals]

    for part in chunked(rows, CHUNK_SIZE):
        client.table("deals").upsert(part, on_conflict="account_login,ticket").execute()
    return len(rows)


def run(args: argparse.Namespace) -> int:
    cfg = load_config()

    try:
        import MetaTrader5 as mt5
    except ImportError:
        raise SystemExit("ยังไม่ได้ติดตั้ง MetaTrader5 ให้รัน: pip install -r requirements.txt (ใช้ได้เฉพาะ Windows)")
    try:
        import cryptography  # noqa: F401
    except ImportError:
        raise SystemExit("ยังไม่ได้ติดตั้งไลบรารีใหม่ ให้รัน: .venv\\Scripts\\pip install -r requirements.txt")

    client = connect_supabase(cfg)
    if not args.check_time and not args.candles_only:
        sync_calendar(client, cfg)
    if args.calendar_only:
        return 0
    try:
        private_key, created = load_or_create_key()
        publish_public_key(client, private_key, created)
        migrate_env_account(client, cfg, private_key)
        accounts = accounts_to_sync(client, args.account)
        source = read_price_source(client)
    except SystemExit:
        raise
    except Exception as exc:
        raise SystemExit(f"อ่านรายชื่อบัญชีไม่สำเร็จ: {explain_supabase_error(exc)}")

    if not accounts:
        log.info("ยังไม่มีบัญชีที่ต้อง sync เพิ่มบัญชีได้ที่หน้าเว็บ (เมนูบัญชีมุมซ้ายบน)")
        return 0

    all_accounts = accounts if not args.account else accounts_to_sync(client, None)
    candle_login = price_source_login(source, all_accounts)
    if source.get("account_login") and candle_login not in {int(a["login"]) for a in all_accounts}:
        log.warning("บัญชีแหล่งราคา #%s ถูกหยุด sync อยู่ จึงไม่ได้ดึงแท่งเทียนทองคำ", candle_login)
        if args.candles_only:
            return 1

    if args.candles_only:
        # ล็อกอินแค่บัญชีแหล่งราคา ไม่แตะประวัติเทรดของบัญชีไหนเลย
        accounts = [a for a in all_accounts if int(a["login"]) == candle_login]
        if not accounts:
            log.error("ไม่พบบัญชีแหล่งราคา ตั้งได้ที่หน้ากราฟทองคำในเว็บ")
            return 1
        log.info("โหมดดึงแท่งเทียนทองคำอย่างเดียว (ไม่ sync ประวัติเทรด)")

    start_mt5(mt5, cfg)
    failed = 0
    try:
        for row in accounts:
            login = int(row["login"])
            label = row.get("nickname") or f"#{login}"
            log.info("---- บัญชี %s (#%s, %s) ----", label, login, row["server"])
            try:
                if not row.get("password_enc"):
                    raise AccountError("ยังไม่มีรหัส investor ใส่ได้ในหน้าเว็บ (แก้ไขบัญชี)")
                password = decrypt_password(private_key, row["password_enc"])
                account = login_mt5(mt5, login, password, row["server"])
                log.info("MT5: %s #%s (%s) สกุลเงิน %s", account.company, account.login, account.server, account.currency)
                rule = (row.get("broker_tz") or cfg.broker_tz).strip() or "ny"
                try:
                    clock = BrokerClock(rule)
                except SystemExit as exc:
                    raise AccountError(f"เวลาโบรกเกอร์ไม่ถูกต้อง: {exc.code}") from exc
                check_clock(mt5, clock)
                if args.check_time:
                    now_utc = datetime.now(UTC).replace(microsecond=0)
                    log.info("ตอนนี้ UTC %s = เวลาเซิร์ฟเวอร์ตาม BROKER_TZ %s", now_utc, clock.to_server(now_utc))
                    continue
                if not args.candles_only:
                    count = sync_account(mt5, client, cfg, args, account, clock)
                    mark_account(client, login, None)
                    log.info("ส่งขึ้น Supabase แล้ว %d ดีล", count)
                if login == candle_login:
                    try:
                        sync_candles(mt5, client, source.get("symbol"), clock, args.candles_full)
                    except Exception as exc:
                        message = str(exc) if isinstance(exc, AccountError) else explain_supabase_error(exc)
                        log.error("ดึงแท่งเทียนทองคำไม่สำเร็จ: %s", message)
                        mark_candles_error(client, message)
                        if args.candles_only:
                            failed += 1
            except SystemExit:
                raise
            except Exception as exc:
                failed += 1
                message = str(exc) if isinstance(exc, AccountError) else explain_supabase_error(exc)
                log.error("บัญชี #%s sync ไม่สำเร็จ: %s", login, message)
                if args.candles_only:
                    mark_candles_error(client, message[:500])
                    continue
                try:
                    mark_account(client, login, message[:500])
                except Exception as mark_exc:
                    log.error("บันทึกสถานะบัญชีไม่ได้: %s", explain_supabase_error(mark_exc))
    finally:
        mt5.shutdown()

    if failed and args.candles_only:
        log.error("ดึงแท่งเทียนทองคำไม่สำเร็จ")
        return 1
    if failed:
        log.error("sync ไม่สำเร็จ %d จาก %d บัญชี (ดูสถานะในหน้าเว็บ)", failed, len(accounts))
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync MT5 history to Supabase")
    parser.add_argument("--full", action="store_true", help="ดึงประวัติทั้งหมดใหม่")
    parser.add_argument("--check-time", action="store_true", help="เช็กเวลาเซิร์ฟเวอร์อย่างเดียว")
    parser.add_argument("--calendar-only", action="store_true", help="ส่งเฉพาะปฏิทินข่าว")
    parser.add_argument("--candles-full", action="store_true", help="ดึงแท่งเทียนทองคำใหม่ทั้งหมด")
    parser.add_argument(
        "--candles-only", action="store_true", help="ดึงแท่งเทียนทองคำอย่างเดียว ไม่ sync ประวัติเทรดและปฏิทินข่าว"
    )
    parser.add_argument("--account", type=int, help="sync เฉพาะเลขบัญชีนี้")
    args = parser.parse_args()
    if args.candles_only and (args.calendar_only or args.check_time or args.account or args.full):
        parser.error("--candles-only ใช้ร่วมกับ --calendar-only, --check-time, --account, --full ไม่ได้")
    setup_logging()
    try:
        return run(args)
    except SystemExit as exc:
        if exc.code not in (0, None):
            log.error("%s", exc.code)
            return 1
        return 0


if __name__ == "__main__":
    sys.exit(main())
