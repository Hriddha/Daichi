import base64
import csv
import html
import io
import json
import os
import re
import ssl
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from sqlalchemy import Column, DateTime, Integer, Numeric, String
from sqlalchemy.orm import Session

from app.database import Base

# Verified primary & fallback data sources
DAM_TICKER_URLS = [
    "https://market.dam.gov.bd/market_daily_price_report?L=E",
    "https://market.dam.gov.bd/price_graphical_report?L=E",
]
HDX_HAPI_FOOD_PRICE_URL = (
    "https://hapi.humdata.org/api/v2/food-security-nutrition-poverty/food-prices-market-monitor"
)
WFP_HDX_CSV_URL = (
    "https://data.humdata.org/dataset/c76eabb7-fdb5-43b7-a5c4-09091bb8acde/"
    "resource/966ab7ac-56d6-4dac-8eba-dfe815d59a52/download/wfp_food_prices_bgd.csv"
)

CACHE_TTL_MINUTES = 30


# --- SQLAlchemy Model (reuses market_price_benchmarks safely) ---
class LiveMarketPrice(Base):
    __tablename__ = "market_price_benchmarks"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True)
    commodity_name = Column(String(140), unique=True, nullable=False, index=True)
    commodity_name_bn = Column(String(140), nullable=True)
    category = Column(String(60), nullable=False, default="Crops")
    unit = Column(String(30), nullable=False, default="kg")
    min_price_bdt = Column(Numeric(10, 2), nullable=False)
    max_price_bdt = Column(Numeric(10, 2), nullable=False)
    change_pct = Column(Numeric(6, 2), nullable=False, default=0)
    image_key = Column(String(40), nullable=False, default="harvest")
    source = Column(String(80), nullable=False, default="DAM Bangladesh")
    market_region = Column(String(100), nullable=False, default="Bangladesh National Avg")
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


BN_NAMES: Dict[str, str] = {
    "aman-fine": "আমন চাল (সরু)",
    "aman-medium": "আমন চাল (মাঝারি)",
    "aman-coarse": "আমন চাল (মোটা)",
    "boro-fine": "বোরো চাল (সরু)",
    "boro-medium": "বোরো চাল (মাঝারি)",
    "boro-coarse": "বোরো চাল (মোটা)",
    "ata (packet)": "আটা (প্যাকেট)",
    "mung": "মুগ ডাল",
    "gram-whole": "ছোলা (আস্ত)",
    "masur (local)": "মসুর ডাল (দেশি)",
    "potato (local)": "আলু (দেশি)",
    "onion-local": "পেঁয়াজ (দেশি)",
    "garlic-local": "রসুন (দেশি)",
    "garlic-imported": "রসুন (আমদানি)",
    "ginger-local": "আদা (দেশি)",
    "ginger-imported": "আদা (আমদানি)",
    "green chili": "কাঁচা মরিচ",
    "soybean": "সয়াবিন তেল",
    "sugar (local)": "চিনি (দেশি)",
    "iodized salt (packed)": "আয়োডিনযুক্ত লবণ",
    "farm-raised hen": "ব্রয়লার মুরগি",
    "egg farm-red": "ফার্মের ডিম (হালি)",
    "beef": "গরুর মাংস",
    "mutton": "খাসির মাংস",
}


def infer_image_key(name: str) -> str:
    n = name.lower()
    if any(k in n for k in ["rice", "aman", "boro", "dhan", "paddy", "miniket", "chal"]):
        return "rice"
    if any(k in n for k in ["ata", "atta", "flour", "wheat", "maize"]):
        return "grain"
    if any(k in n for k in ["daal", "dal", "mung", "masur", "lentil", "gram", "chola", "pulse"]):
        return "lentil"
    if any(k in n for k in ["potato", "alu"]):
        return "potato"
    if any(k in n for k in ["onion", "peyaj"]):
        return "onion"
    if any(k in n for k in ["garlic", "roshun"]):
        return "garlic"
    if any(k in n for k in ["ginger", "ada"]):
        return "ginger"
    if any(k in n for k in ["chili", "chilli", "morich"]):
        return "chili"
    if any(k in n for k in ["tomato", "brinjal", "begun", "cabbage", "veg"]):
        return "vegetable"
    if any(k in n for k in ["oil", "soybean", "mustard"]):
        return "oil"
    if "sugar" in n:
        return "sugar"
    if "salt" in n:
        return "salt"
    if any(k in n for k in ["hen", "chicken", "poultry"]):
        return "poultry"
    if "egg" in n:
        return "egg"
    if any(k in n for k in ["beef", "mutton", "meat", "fish"]):
        return "meat"
    return "harvest"


def infer_category(name: str) -> str:
    key = infer_image_key(name)
    if key in ("rice", "grain"):
        return "Rice & Grains"
    if key == "lentil":
        return "Pulses & Daal"
    if key in ("potato", "onion", "garlic", "ginger", "chili", "vegetable"):
        return "Vegetables & Spices"
    return "Essentials & Livestock"


def infer_unit(name: str) -> str:
    n = name.lower()
    if "egg" in n:
        return "hali (4 pcs)"
    if "soybean" in n or "oil" in n:
        return "litre"
    return "kg"


def _http_get(url: str, extra_headers: Optional[Dict[str, str]] = None, timeout: int = 12) -> str:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DaichiAgriCore/1.1",
        "Accept": "application/json,text/html,text/csv,*/*;q=0.8",
    }
    if extra_headers:
        headers.update(extra_headers)

    req = urllib.request.Request(url, headers=headers)
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return resp.read().decode("utf-8", errors="ignore")
    except ssl.SSLError:
        # Some .gov.bd portals intermittently serve incomplete intermediate SSL chains
        unverified = ssl._create_unverified_context()
        with urllib.request.urlopen(req, timeout=timeout, context=unverified) as resp:
            return resp.read().decode("utf-8", errors="ignore")


# --- Tier 1: Live DAM Bangladesh Daily Price Ticker ---
def fetch_dam_live() -> List[Dict]:
    pattern = re.compile(
        r"([A-Za-z][A-Za-z0-9\s\-\(\)/]{1,42}?)\s*:\s*"
        r"(\d+(?:\.\d{1,2})?)\s*-\s*(\d+(?:\.\d{1,2})?)\s*"
        r"([△▲▼▽+\-]?)\s*(\d+(?:\.\d{1,2})?)%"
    )

    for url in DAM_TICKER_URLS:
        try:
            raw_html = _http_get(url, timeout=12)
        except Exception:
            continue

        text_only = re.sub(r"<script[^>]*>.*?</script>", " ", raw_html, flags=re.S | re.I)
        text_only = re.sub(r"<style[^>]*>.*?</style>", " ", text_only, flags=re.S | re.I)
        text_only = re.sub(r"<[^>]+>", " ", text_only)
        text_only = html.unescape(re.sub(r"\s+", " ", text_only))

        seen = set()
        items: List[Dict] = []
        for m in pattern.finditer(text_only):
            name = m.group(1).strip(" .,:|-")
            lower = name.lower()
            if len(name) < 3 or lower in seen:
                continue
            if any(skip in lower for skip in ("copyright", "visitor", "call us", "http")):
                continue
            seen.add(lower)

            min_p = float(m.group(2))
            max_p = float(m.group(3))
            if min_p <= 0 or max_p < min_p:
                continue

            delta = float(m.group(5))
            if m.group(4) in ("▼", "▽", "-"):
                delta = -delta

            items.append(
                {
                    "commodity_name": name,
                    "commodity_name_bn": BN_NAMES.get(lower),
                    "category": infer_category(name),
                    "unit": infer_unit(name),
                    "min_price_bdt": min_p,
                    "max_price_bdt": max_p,
                    "change_pct": delta,
                    "image_key": infer_image_key(name),
                    "source": "DAM Live (market.dam.gov.bd)",
                    "market_region": "Bangladesh National Avg",
                }
            )
        if len(items) >= 5:
            return items
    return []


# --- Tier 2: HDX Humanitarian API v2 (WFP Bangladesh JSON) ---
def fetch_hdx_hapi_live() -> List[Dict]:
    app_name = os.getenv("HDX_APP_NAME", "DaichiAgriPlatform")
    app_email = os.getenv("HDX_APP_EMAIL", "daichi.demo@example.com")
    app_id = base64.b64encode(f"{app_name}:{app_email}".encode("utf-8")).decode("utf-8")

    query = urllib.parse.urlencode(
        {
            "location_code": "BGD",
            "output_format": "json",
            "limit": 1000,
        }
    )
    raw = _http_get(
        f"{HDX_HAPI_FOOD_PRICE_URL}?{query}",
        extra_headers={"X-HDX-HAPI-APP-IDENTIFIER": app_id},
        timeout=15,
    )
    payload = json.loads(raw)
    rows = payload.get("data", [])

    grouped: Dict[str, Tuple[str, List[float], str]] = {}
    for r in rows:
        commodity = (r.get("commodity_name") or "").strip()
        price = r.get("price")
        period = (r.get("reference_period_start") or r.get("reference_period_end") or "")[:10]
        unit = (r.get("unit") or infer_unit(commodity)).lower()
        if not commodity or price is None:
            continue
        try:
            p_val = float(price)
        except (TypeError, ValueError):
            continue
        if p_val <= 0:
            continue

        prev = grouped.get(commodity)
        if prev is None or period > prev[0]:
            grouped[commodity] = (period, [p_val], unit)
        elif period == prev[0]:
            prev[1].append(p_val)

    items: List[Dict] = []
    for commodity, (latest_period, prices, unit) in sorted(grouped.items()):
        items.append(
            {
                "commodity_name": commodity,
                "commodity_name_bn": BN_NAMES.get(commodity.lower()),
                "category": infer_category(commodity),
                "unit": unit,
                "min_price_bdt": round(min(prices), 2),
                "max_price_bdt": round(max(prices), 2),
                "change_pct": 0.0,
                "image_key": infer_image_key(commodity),
                "source": f"HDX HAPI v2 WFP ({latest_period or 'Latest'})",
                "market_region": "Bangladesh Markets (WFP)",
            }
        )
    return items[:30]


# --- Tier 3: WFP Bangladesh Direct CSV on HDX ---
def fetch_wfp_csv_live() -> List[Dict]:
    csv_text = _http_get(WFP_HDX_CSV_URL, timeout=18)
    reader = csv.DictReader(io.StringIO(csv_text))
    grouped: Dict[str, Tuple[str, List[float], str]] = {}

    for row in reader:
        row_date = (row.get("date") or "").strip()
        if not row_date or row_date.startswith("#"):
            continue
        commodity = (row.get("commodity") or "").strip()
        unit = (row.get("unit") or "kg").strip().lower()
        try:
            price = float((row.get("price") or "").strip())
        except ValueError:
            continue
        if not commodity or price <= 0:
            continue

        prev = grouped.get(commodity)
        if prev is None or row_date > prev[0]:
            grouped[commodity] = (row_date, [price], unit)
        elif row_date == prev[0]:
            prev[1].append(price)

    return [
        {
            "commodity_name": commodity,
            "commodity_name_bn": BN_NAMES.get(commodity.lower()),
            "category": infer_category(commodity),
            "unit": unit,
            "min_price_bdt": round(min(prices), 2),
            "max_price_bdt": round(max(prices), 2),
            "change_pct": 0.0,
            "image_key": infer_image_key(commodity),
            "source": f"WFP HDX CSV ({latest_date})",
            "market_region": "Bangladesh Markets (WFP)",
        }
        for commodity, (latest_date, prices, unit) in sorted(grouped.items())[:30]
    ]


# --- Upsert & Smart Cache Orchestrator ---
def is_cache_stale(db: Session, ttl_minutes: int = CACHE_TTL_MINUTES) -> bool:
    latest = (
        db.query(LiveMarketPrice)
        .order_by(LiveMarketPrice.updated_at.desc())
        .first()
    )
    if not latest or not latest.updated_at:
        return True
    updated = latest.updated_at
    if updated.tzinfo is None:
        updated = updated.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - updated > timedelta(minutes=ttl_minutes)


def sync_live_market_to_db(db: Session) -> Dict:
    fetched: List[Dict] = []
    source_used = "PostgreSQL Cache"
    live = False
    errors: List[str] = []

    for tier_name, fetcher in (
        ("DAM Live (market.dam.gov.bd)", fetch_dam_live),
        ("HDX HAPI v2 (WFP Bangladesh)", fetch_hdx_hapi_live),
        ("WFP HDX CSV", fetch_wfp_csv_live),
    ):
        try:
            data = fetcher()
            if data:
                fetched = data
                source_used = tier_name
                live = True
                break
        except Exception as exc:
            errors.append(f"{tier_name}: {exc.__class__.__name__}")

    now = datetime.now(timezone.utc)
    if fetched:
        for item in fetched:
            existing = (
                db.query(LiveMarketPrice)
                .filter(LiveMarketPrice.commodity_name == item["commodity_name"])
                .first()
            )
            if existing:
                existing.min_price_bdt = Decimal(str(item["min_price_bdt"]))
                existing.max_price_bdt = Decimal(str(item["max_price_bdt"]))
                existing.change_pct = Decimal(str(item["change_pct"]))
                existing.category = item["category"]
                existing.unit = item["unit"]
                existing.image_key = item["image_key"]
                existing.source = item["source"]
                existing.market_region = item["market_region"]
                if item.get("commodity_name_bn"):
                    existing.commodity_name_bn = item["commodity_name_bn"]
                existing.updated_at = now
            else:
                db.add(
                    LiveMarketPrice(
                        commodity_name=item["commodity_name"],
                        commodity_name_bn=item.get("commodity_name_bn"),
                        category=item["category"],
                        unit=item["unit"],
                        min_price_bdt=Decimal(str(item["min_price_bdt"])),
                        max_price_bdt=Decimal(str(item["max_price_bdt"])),
                        change_pct=Decimal(str(item["change_pct"])),
                        image_key=item["image_key"],
                        source=item["source"],
                        market_region=item["market_region"],
                        updated_at=now,
                    )
                )
        db.commit()

    rows = (
        db.query(LiveMarketPrice)
        .order_by(LiveMarketPrice.category.asc(), LiveMarketPrice.commodity_name.asc())
        .all()
    )
    return {
        "live": live,
        "source_used": source_used,
        "synced_count": len(fetched) if fetched else len(rows),
        "synced_at": now.isoformat(),
        "fallback_notes": errors if not live else [],
        "rows": rows,
    }


def match_crop_benchmark(
    crop_name: str, rows: List[LiveMarketPrice]
) -> Optional[LiveMarketPrice]:
    q = crop_name.lower().strip()
    if not q:
        return None
    for row in rows:
        name = row.commodity_name.lower()
        if name in q or q in name:
            return row
    target_key = infer_image_key(q)
    if target_key != "harvest":
        for row in rows:
            if row.image_key == target_key:
                return row
    return None