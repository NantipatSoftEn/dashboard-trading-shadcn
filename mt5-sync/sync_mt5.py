"""
ดึงประวัติการเทรดจาก MetaTrader 5 บนเครื่องนี้ แล้วส่งขึ้น Supabase (schema: trading)

วิธีใช้:
    python sync_mt5.py               ดึงดีลใหม่ (ย้อนหลังตาม LOOKBACK_DAYS จากดีลล่าสุดที่มี)
    python sync_mt5.py --full        ดึงประวัติทั้งหมดของบัญชีใหม่
    python sync_mt5.py --check-time  เช็กว่าตั้ง BROKER_TZ ถูกไหม แล้วจบ (ไม่ส่งข้อมูล)

ตั้งค่าทั้งหมดอยู่ในไฟล์ .env (ดู .env.example)
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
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


def account_to_row(account: Any, clock_rule: str) -> dict[str, Any]:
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
        "broker_tz": clock_rule,
        "updated_at": datetime.now(UTC).isoformat(),
    }


def chunked(items: list[dict[str, Any]], size: int) -> Iterable[list[dict[str, Any]]]:
    for i in range(0, len(items), size):
        yield items[i : i + size]


# --------------------------------------------------------------------------- #
# MT5 helpers
# --------------------------------------------------------------------------- #
def connect_mt5(mt5: Any, cfg: Config) -> Any:
    kwargs: dict[str, Any] = {"timeout": 60_000}
    if cfg.mt5_path:
        kwargs["path"] = cfg.mt5_path
    if cfg.mt5_login:
        kwargs["login"] = cfg.mt5_login
        if cfg.mt5_password:
            kwargs["password"] = cfg.mt5_password
        if cfg.mt5_server:
            kwargs["server"] = cfg.mt5_server

    if not mt5.initialize(**kwargs):
        code, message = mt5.last_error()
        raise SystemExit(
            f"เปิด/ล็อกอิน MT5 ไม่สำเร็จ ({code}: {message})\n"
            "เช็ก MT5_LOGIN / MT5_PASSWORD / MT5_SERVER ใน .env และว่าลงโปรแกรม MT5 บนเครื่องนี้แล้ว"
        )

    account = mt5.account_info()
    if account is None:
        raise SystemExit(f"อ่านข้อมูลบัญชีไม่ได้: {mt5.last_error()}")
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


def run(args: argparse.Namespace) -> int:
    cfg = load_config()
    clock = BrokerClock(cfg.broker_tz)

    try:
        import MetaTrader5 as mt5
    except ImportError:
        raise SystemExit("ยังไม่ได้ติดตั้ง MetaTrader5 ให้รัน: pip install -r requirements.txt (ใช้ได้เฉพาะ Windows)")

    account = connect_mt5(mt5, cfg)
    try:
        log.info("MT5: %s #%s (%s) สกุลเงิน %s", account.company, account.login, account.server, account.currency)
        check_clock(mt5, clock)
        if args.check_time:
            now_utc = datetime.now(UTC).replace(microsecond=0)
            log.info("ตอนนี้ UTC %s = เวลาเซิร์ฟเวอร์ตาม BROKER_TZ %s", now_utc, clock.to_server(now_utc))
            return 0

        client = connect_supabase(cfg)
        try:
            client.table("accounts").upsert(account_to_row(account, clock.rule)).execute()

            last = None if args.full else latest_synced_server_time(client, account.login)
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
                raise SystemExit(f"ดึงดีลจาก MT5 ไม่ได้: {mt5.last_error()}")

            order_sltp = fetch_order_sltp(mt5, from_epoch - 30 * 86400, to_epoch)
            fill_missing_orders(mt5, deals, order_sltp)
            digits = symbol_digits(mt5, deals)
            rows = [deal_to_row(d, account.login, clock, order_sltp, digits) for d in deals]

            for part in chunked(rows, CHUNK_SIZE):
                client.table("deals").upsert(part, on_conflict="account_login,ticket").execute()

            client.table("accounts").update({"last_synced_at": datetime.now(UTC).isoformat()}).eq(
                "login", account.login
            ).execute()
        except SystemExit:
            raise
        except Exception as exc:
            raise SystemExit(f"sync ไม่สำเร็จ: {explain_supabase_error(exc)}")

        log.info("ส่งขึ้น Supabase แล้ว %d ดีล", len(rows))
        return 0
    finally:
        mt5.shutdown()


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync MT5 history to Supabase")
    parser.add_argument("--full", action="store_true", help="ดึงประวัติทั้งหมดใหม่")
    parser.add_argument("--check-time", action="store_true", help="เช็กเวลาเซิร์ฟเวอร์อย่างเดียว")
    args = parser.parse_args()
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
