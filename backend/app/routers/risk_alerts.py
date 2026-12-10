import os
import time
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Session

from app.database import Base, get_db
from app.models.user import User
from app.routers.marketplace import LedgerEntry, ProduceListing, get_current_user

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None

BACKEND_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"
for _env_path in (BACKEND_ENV_PATH, ROOT_ENV_PATH):
    if _env_path.exists():
        load_dotenv(dotenv_path=_env_path, override=False)

router = APIRouter(prefix="/api/risk-alerts", tags=["Harvest Weather Risk"])

GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
]

# Bangladesh regional coordinates for fast, reliable Open-Meteo lookups
BD_REGION_COORDS: Dict[str, Tuple[float, float, str]] = {
    "bogura": (24.8481, 89.3730, "Bogura Sadar, Rajshahi Division"),
    "dhaka": (23.8103, 90.4125, "Dhaka Central Basin"),
    "rajshahi": (24.3745, 88.6042, "Rajshahi Barind Tract"),
    "rangpur": (25.7439, 89.2752, "Rangpur Teesta Floodplain"),
    "sylhet": (24.8949, 91.8687, "Sylhet Haor Basin"),
    "khulna": (22.8456, 89.5403, "Khulna Coastal Belt"),
    "barishal": (22.7010, 90.3535, "Barishal Deltaic Zone"),
    "cumilla": (23.4607, 91.1809, "Cumilla Meghna Plain"),
    "mymensingh": (24.7471, 90.4203, "Mymensingh Brahmaputra Basin"),
    "jashore": (23.1664, 89.2081, "Jashore Southwest Plain"),
}


# --- SQLAlchemy Model ---
class HarvestRiskAssessment(Base):
    __tablename__ = "harvest_risk_assessments"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    listing_id = Column(Integer, nullable=True)
    crop_name = Column(String(120), nullable=False)
    region = Column(String(150), nullable=False)
    weather_mode = Column(String(30), nullable=False, default="live")
    risk_score = Column(Integer, nullable=False)
    risk_level = Column(String(20), nullable=False)  # LOW | MODERATE | HIGH | CRITICAL
    exposed_value_bdt = Column(Numeric(12, 2), nullable=False)
    rainfall_72h_mm = Column(Numeric(8, 2), nullable=False)
    max_wind_kmh = Column(Numeric(8, 2), nullable=False)
    mean_humidity_pct = Column(Numeric(6, 2), nullable=False)
    action_plan_en = Column(Text, nullable=False)
    action_plan_bn = Column(Text, nullable=False)
    llm_status = Column(String(80), nullable=False, default="deterministic_kb")
    created_at = Column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


# --- Pydantic Schemas ---
class RuleAuditItem(BaseModel):
    rule_id: str
    rule_name: str
    rule_name_bn: str
    triggered: bool
    measured_value: str
    threshold_label: str
    points_added: int
    max_points: int
    impact_summary: str
    impact_summary_bn: str


class ActionChecklistItem(BaseModel):
    priority: str  # URGENT | RECOMMENDED | PREVENTIVE
    title_en: str
    title_bn: str
    detail_en: str
    detail_bn: str
    suggested_expense_bdt: Optional[float] = None


class WeatherTelemetry(BaseModel):
    source_label: str
    weather_mode: str
    resolved_location: str
    latitude: float
    longitude: float
    rainfall_72h_mm: float
    max_wind_kmh: float
    mean_humidity_pct: float
    max_temp_c: float
    daily_breakdown: List[dict]


class ListingSummaryItem(BaseModel):
    id: int
    crop_name: str
    quantity_kg: float
    asking_price_per_kg: float
    total_value_bdt: float
    harvest_date: str
    region: str
    status: str


class RiskHistoryItem(BaseModel):
    id: int
    crop_name: str
    region: str
    weather_mode: str
    risk_score: int
    risk_level: str
    exposed_value_bdt: float
    created_at: str


class RiskEvaluationResponse(BaseModel):
    assessment_id: Optional[int] = None
    crop_name: str
    crop_category: str
    region: str
    harvest_date: str
    days_to_harvest: int
    quantity_kg: float
    asking_price_per_kg: float
    exposed_value_bdt: float
    at_risk_loss_bdt: float
    risk_score: int
    risk_level: str
    telemetry: WeatherTelemetry
    rule_audit: List[RuleAuditItem]
    headline_en: str
    headline_bn: str
    action_plan_en: str
    action_plan_bn: str
    checklist: List[ActionChecklistItem]
    llm_status: str
    active_listings: List[ListingSummaryItem]
    recent_assessments: List[RiskHistoryItem]


class EvaluateRiskRequest(BaseModel):
    listing_id: Optional[int] = None
    crop_name: Optional[str] = None
    region: Optional[str] = None
    quantity_kg: Optional[float] = Field(default=None, gt=0)
    asking_price_per_kg: Optional[float] = Field(default=None, gt=0)
    harvest_date: Optional[date] = None
    weather_mode: str = Field(
        default="live", pattern="^(live|cyclone|dry_window)$"
    )


class LogMitigationExpenseRequest(BaseModel):
    crop_name: str = Field(..., min_length=2, max_length=120)
    action_title: str = Field(..., min_length=3, max_length=160)
    amount_bdt: float = Field(..., gt=0)


class LLMRiskPlan(BaseModel):
    headline_en: str = Field(description="Concise urgent risk alert title in English.")
    headline_bn: str = Field(description="Concise urgent risk alert title in natural Bangla.")
    action_plan_en: str = Field(
        description="2-3 sentence actionable harvest & field protection recommendation in English grounded on the triggered weather rules."
    )
    action_plan_bn: str = Field(
        description="2-3 sentence actionable harvest & field protection recommendation in natural Bangla."
    )
    checklist: List[ActionChecklistItem] = Field(
        description="Exactly 3 concrete field mitigation tasks ordered by urgency."
    )


# --- Helpers ---
def _resolve_coordinates(region_text: str) -> Tuple[float, float, str]:
    clean = (region_text or "Bogura Sadar").strip()
    lower = clean.lower()
    for key, (lat, lon, label) in BD_REGION_COORDS.items():
        if key in lower:
            return lat, lon, label

    # Live Open-Meteo Geocoding lookup for any Bangladesh upazila/district
    try:
        resp = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": clean.split(",")[0], "count": 1, "language": "en", "format": "json"},
            timeout=5,
        )
        if resp.ok:
            results = resp.json().get("results") or []
            if results:
                top = results[0]
                return (
                    float(top["latitude"]),
                    float(top["longitude"]),
                    f"{top.get('name', clean)}, {top.get('country', 'Bangladesh')}",
                )
    except Exception:
        pass

    return 24.8481, 89.3730, f"{clean} (Bogura Station Reference)"


def _fetch_weather_telemetry(region: str, weather_mode: str) -> WeatherTelemetry:
    lat, lon, resolved_loc = _resolve_coordinates(region)

    if weather_mode == "cyclone":
        return WeatherTelemetry(
            source_label="Simulated Bay of Bengal Squall / Monsoon Depression (72h)",
            weather_mode="cyclone",
            resolved_location=resolved_loc,
            latitude=lat,
            longitude=lon,
            rainfall_72h_mm=74.5,
            max_wind_kmh=54.0,
            mean_humidity_pct=91.0,
            max_temp_c=29.5,
            daily_breakdown=[
                {"day": "Day 1 (+24h)", "rain_mm": 18.5, "wind_kmh": 36.0, "humidity_pct": 88},
                {"day": "Day 2 (+48h)", "rain_mm": 38.0, "wind_kmh": 54.0, "humidity_pct": 94},
                {"day": "Day 3 (+72h)", "rain_mm": 18.0, "wind_kmh": 41.0, "humidity_pct": 91},
            ],
        )

    if weather_mode == "dry_window":
        return WeatherTelemetry(
            source_label="Simulated Clear Post-Monsoon Harvest Window (72h)",
            weather_mode="dry_window",
            resolved_location=resolved_loc,
            latitude=lat,
            longitude=lon,
            rainfall_72h_mm=1.2,
            max_wind_kmh=14.5,
            mean_humidity_pct=64.0,
            max_temp_c=30.2,
            daily_breakdown=[
                {"day": "Day 1 (+24h)", "rain_mm": 0.0, "wind_kmh": 12.0, "humidity_pct": 62},
                {"day": "Day 2 (+48h)", "rain_mm": 1.2, "wind_kmh": 14.5, "humidity_pct": 66},
                {"day": "Day 3 (+72h)", "rain_mm": 0.0, "wind_kmh": 11.5, "humidity_pct": 64},
            ],
        )

    # Live Open-Meteo 72-hour forecast (no API key needed)
    try:
        res = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lon,
                "daily": "precipitation_sum,wind_speed_10m_max,temperature_2m_max",
                "hourly": "relative_humidity_2m",
                "forecast_days": 3,
                "timezone": "Asia/Dhaka",
            },
            timeout=6,
        )
        if res.ok:
            data = res.json()
            daily = data.get("daily", {})
            hourly = data.get("hourly", {})

            rain_list = [float(x or 0.0) for x in daily.get("precipitation_sum", [0, 0, 0])[:3]]
            wind_list = [float(x or 0.0) for x in daily.get("wind_speed_10m_max", [12, 12, 12])[:3]]
            temp_list = [float(x or 28.0) for x in daily.get("temperature_2m_max", [28, 28, 28])[:3]]
            dates_list = daily.get("time", ["Day 1", "Day 2", "Day 3"])[:3]
            hum_raw = [float(x) for x in (hourly.get("relative_humidity_2m") or [])[:72] if x is not None]

            mean_hum = round(sum(hum_raw) / len(hum_raw), 1) if hum_raw else 74.0
            total_rain = round(sum(rain_list), 1)
            peak_wind = round(max(wind_list) if wind_list else 15.0, 1)
            peak_temp = round(max(temp_list) if temp_list else 29.0, 1)

            breakdown = []
            for idx in range(min(3, len(rain_list))):
                day_hum_slice = hum_raw[idx * 24 : (idx + 1) * 24]
                day_hum = round(sum(day_hum_slice) / len(day_hum_slice)) if day_hum_slice else round(mean_hum)
                breakdown.append(
                    {
                        "day": dates_list[idx] if idx < len(dates_list) else f"Day {idx + 1}",
                        "rain_mm": round(rain_list[idx], 1),
                        "wind_kmh": round(wind_list[idx], 1),
                        "humidity_pct": day_hum,
                    }
                )

            return WeatherTelemetry(
                source_label="Open-Meteo Live 72h Meteorological Feed",
                weather_mode="live",
                resolved_location=resolved_loc,
                latitude=lat,
                longitude=lon,
                rainfall_72h_mm=total_rain,
                max_wind_kmh=peak_wind,
                mean_humidity_pct=mean_hum,
                max_temp_c=peak_temp,
                daily_breakdown=breakdown,
            )
    except Exception as exc:
        print(f"[Daichi Weather Fallback] Open-Meteo unreachable: {exc}")

    # Offline fallback telemetry
    return WeatherTelemetry(
        source_label="Regional Agro-Met Baseline (Offline Fallback)",
        weather_mode="live",
        resolved_location=resolved_loc,
        latitude=lat,
        longitude=lon,
        rainfall_72h_mm=22.4,
        max_wind_kmh=24.0,
        mean_humidity_pct=79.0,
        max_temp_c=28.5,
        daily_breakdown=[
            {"day": "Day 1 (+24h)", "rain_mm": 6.2, "wind_kmh": 19.0, "humidity_pct": 77},
            {"day": "Day 2 (+48h)", "rain_mm": 11.4, "wind_kmh": 24.0, "humidity_pct": 81},
            {"day": "Day 3 (+72h)", "rain_mm": 4.8, "wind_kmh": 20.0, "humidity_pct": 79},
        ],
    )


def _classify_crop(crop_name: str) -> Tuple[str, float, float, float]:
    """Returns (category_label, rain_threshold_mm, wind_threshold_kmh, humidity_threshold_pct)."""
    c = (crop_name or "").lower()
    if any(k in c for k in ("rice", "paddy", "dhan", "aman", "boro", "aus")):
        return "Cereal Grain (Paddy)", 50.0, 36.0, 84.0
    if any(k in c for k in ("potato", "alu", "tomato", "onion", "vegetable", "brinjal")):
        return "Tuber / Horticulture", 32.0, 48.0, 82.0
    if any(k in c for k in ("daal", "lentil", "pulse", "mustard", "wheat", "maize", "corn")):
        return "Pulse / Oilseed / Dry Grain", 28.0, 40.0, 80.0
    return "Field Cash Crop", 35.0, 42.0, 82.0


def _evaluate_deterministic_rules(
    crop_name: str,
    harvest_date_val: date,
    telemetry: WeatherTelemetry,
) -> Tuple[int, str, str, List[RuleAuditItem]]:
    category, rain_thresh, wind_thresh, hum_thresh = _classify_crop(crop_name)
    today = datetime.now(timezone.utc).date()
    days_to_harvest = (harvest_date_val - today).days

    audit: List[RuleAuditItem] = []

    # Rule 1: R-RAIN-72H (40 pts max)
    rain = telemetry.rainfall_72h_mm
    rain_triggered = rain >= rain_thresh
    if rain >= rain_thresh * 1.5:
        rain_pts = 40
    elif rain >= rain_thresh:
        rain_pts = 30
    elif rain >= rain_thresh * 0.65:
        rain_pts = 15
    else:
        rain_pts = 4

    audit.append(
        RuleAuditItem(
            rule_id="R-RAIN-72H",
            rule_name="72h Cumulative Precipitation & Waterlogging",
            rule_name_bn="৭২ ঘণ্টার বৃষ্টিপাত ও জলাবদ্ধতা ঝুঁকি",
            triggered=rain_triggered,
            measured_value=f"{rain:.1f} mm",
            threshold_label=f">= {rain_thresh:.0f} mm for {category}",
            points_added=rain_pts,
            max_points=40,
            impact_summary=(
                f"Heavy 72h rain ({rain:.1f} mm) exceeds {category} tolerance, risking root rot, pod shattering, or field inundation."
                if rain_triggered
                else f"Forecast rainfall ({rain:.1f} mm) stays within safe drainage capacity ({rain_thresh:.0f} mm limit)."
            ),
            impact_summary_bn=(
                f"আগামী ৭২ ঘণ্টায় {rain:.1f} মি.মি. বৃষ্টিপাতের পূর্বাভাস রয়েছে যা ফসলের সহনশীলতার চেয়ে বেশি; জলাবদ্ধতা ও পচনের ঝুঁকি তৈরি হতে পারে।"
                if rain_triggered
                else f"৭২ ঘণ্টার বৃষ্টিপাত ({rain:.1f} মি.মি.) নিরাপদ সীমার মধ্যে রয়েছে।"
            ),
        )
    )

    # Rule 2: R-WIND-LODGE (30 pts max)
    wind = telemetry.max_wind_kmh
    wind_triggered = wind >= wind_thresh
    if wind >= wind_thresh * 1.3:
        wind_pts = 30
    elif wind >= wind_thresh:
        wind_pts = 22
    elif wind >= wind_thresh * 0.75:
        wind_pts = 10
    else:
        wind_pts = 3

    audit.append(
        RuleAuditItem(
            rule_id="R-WIND-LODGE",
            rule_name="Peak Gust Crop Lodging & Shattering",
            rule_name_bn="দমকা হাওয়ায় ফসল হেলে পড়া ও ঝরে যাওয়ার ঝুঁকি",
            triggered=wind_triggered,
            measured_value=f"{wind:.1f} km/h",
            threshold_label=f">= {wind_thresh:.0f} km/h gust limit",
            points_added=wind_pts,
            max_points=30,
            impact_summary=(
                f"Gusts reaching {wind:.1f} km/h can flatten mature stalks and cause pre-harvest grain/pod drop."
                if wind_triggered
                else f"Peak winds ({wind:.1f} km/h) pose minimal physical lodging threat."
            ),
            impact_summary_bn=(
                f"ঘণ্টায় {wind:.1f} কি.মি. বেগে দমকা হাওয়ায় পরিপক্ক ফসল হেলে পড়তে ও দানা ঝরে যেতে পারে।"
                if wind_triggered
                else f"বাতাসের গতিবেগ ({wind:.1f} কি.মি./ঘণ্টা) স্বাভাবিক ও নিরাপদ রয়েছে।"
            ),
        )
    )

    # Rule 3: R-HUM-MOLD (20 pts max)
    hum = telemetry.mean_humidity_pct
    hum_triggered = hum >= hum_thresh
    if hum >= hum_thresh + 6:
        hum_pts = 20
    elif hum >= hum_thresh:
        hum_pts = 15
    elif hum >= hum_thresh - 5:
        hum_pts = 8
    else:
        hum_pts = 2

    audit.append(
        RuleAuditItem(
            rule_id="R-HUM-MOLD",
            rule_name="Canopy Humidity & Post-Harvest Fungal Spoilage",
            rule_name_bn="অতিরিক্ত আর্দ্রতা ও ছত্রাকজনিত পচন ঝুঁকি",
            triggered=hum_triggered,
            measured_value=f"{hum:.1f}%",
            threshold_label=f">= {hum_thresh:.0f}% 72h mean RH",
            points_added=hum_pts,
            max_points=20,
            impact_summary=(
                f"Sustained {hum:.1f}% humidity accelerates late blight, stem rot, and storage mold if harvested wet."
                if hum_triggered
                else f"Relative humidity ({hum:.1f}%) supports safe drying and aeration."
            ),
            impact_summary_bn=(
                f"গড় আপেক্ষিক আর্দ্রতা {hum:.1f}% থাকায় ফসলে ছত্রাক ও সংরক্ষণের সময় ছাতা পড়ার ঝুঁকি রয়েছে।"
                if hum_triggered
                else f"বাতাসের আর্দ্রতা ({hum:.1f}%) ফসল শুকানোর জন্য অনুকূল।"
            ),
        )
    )

    # Rule 4: R-HARVEST-PROX (10 pts max)
    near_harvest = days_to_harvest <= 7
    any_weather_alert = rain_triggered or wind_triggered or hum_triggered
    if near_harvest and any_weather_alert:
        prox_pts = 10
        prox_triggered = True
    elif near_harvest:
        prox_pts = 5
        prox_triggered = False
    else:
        prox_pts = 2
        prox_triggered = False

    audit.append(
        RuleAuditItem(
            rule_id="R-HARVEST-PROX",
            rule_name="Harvest Window Maturity Exposure",
            rule_name_bn="ফসল কাটার সময়সীমা ও পরিপক্কতা সংবেদনশীলতা",
            triggered=prox_triggered,
            measured_value=(
                f"{days_to_harvest} days left"
                if days_to_harvest >= 0
                else f"{abs(days_to_harvest)} days overdue"
            ),
            threshold_label="<= 7 days to scheduled harvest",
            points_added=prox_pts,
            max_points=10,
            impact_summary=(
                "Crop is at peak maturity window; delayed harvest directly multiplies weather loss."
                if prox_triggered
                else "Crop schedule allows standard field monitoring and phased harvesting."
            ),
            impact_summary_bn=(
                "ফসল কাটার সময় একেবারে নিকটে হওয়ায় বৈরী আবহাওয়ায় সরাসরি ক্ষতির আশঙ্কা বেশি।"
                if prox_triggered
                else "ফসল কাটার নির্ধারিত সময় অনুযায়ী নিয়মিত পর্যবেক্ষণ যথেষ্ট।"
            ),
        )
    )

    total_score = min(100, rain_pts + wind_pts + hum_pts + prox_pts)
    if total_score >= 75:
        risk_level = "CRITICAL"
    elif total_score >= 52:
        risk_level = "HIGH"
    elif total_score >= 28:
        risk_level = "MODERATE"
    else:
        risk_level = "LOW"

    return total_score, risk_level, category, audit


def _generate_llm_harvest_plan(
    crop_name: str,
    region: str,
    risk_score: int,
    risk_level: str,
    exposed_value_bdt: float,
    days_to_harvest: int,
    telemetry: WeatherTelemetry,
    audit: List[RuleAuditItem],
) -> Tuple[str, str, str, str, List[ActionChecklistItem], str]:
    for env_candidate in (BACKEND_ENV_PATH, ROOT_ENV_PATH):
        if env_candidate.exists():
            load_dotenv(dotenv_path=env_candidate, override=True)
    api_key = os.getenv("GEMINI_API_KEY", "").strip().strip('"').strip("'")

    triggered_rules_text = "\n".join(
        f"- [{r.rule_id}] {r.rule_name}: {r.measured_value} (Threshold {r.threshold_label}) -> {r.impact_summary}"
        for r in audit
    )

    if api_key and genai is not None and types is not None:
        system_instruction = (
            "You are Daichi's senior agrometeorologist advising Bangladeshi smallholder farmers. "
            "Translate deterministic 72-hour weather rule triggers into practical, immediate, cost-effective harvest and post-harvest protection steps in both English and natural Bengali (বাংলা). "
            "Ground every recommendation strictly on the provided weather numbers and financial exposure."
        )
        prompt = (
            f"Crop: {crop_name}\n"
            f"Region: {region} ({telemetry.resolved_location})\n"
            f"Days to Scheduled Harvest: {days_to_harvest}\n"
            f"Financial Value Exposed: BDT {exposed_value_bdt:,.0f}\n"
            f"Deterministic Risk Index: {risk_score}/100 ({risk_level})\n"
            f"72h Weather Summary: Rain {telemetry.rainfall_72h_mm} mm, Max Wind {telemetry.max_wind_kmh} km/h, Mean Humidity {telemetry.mean_humidity_pct}%\n\n"
            f"Rule Engine Audit Log:\n{triggered_rules_text}\n\n"
            "Generate the bilingual headline, executive action plan, and 3 prioritized checklist actions."
        )

    client = genai.Client(api_key=api_key)
    for model_name in GEMINI_MODELS:
        # Retry once on transient 503 capacity spikes before failing over to the next 3.x model
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=LLMRiskPlan,
                        temperature=0.2,
                    ),
                )
                if response.text:
                    parsed = LLMRiskPlan.model_validate_json(response.text)
                    return (
                        parsed.headline_en,
                        parsed.headline_bn,
                        parsed.action_plan_en,
                        parsed.action_plan_bn,
                        parsed.checklist,
                        f"gemini_live ({model_name})",
                    )
            except Exception as exc:
                err_str = str(exc)
                print(f"[Daichi Risk LLM Fallback - {model_name} (try {attempt + 1})] {err_str}")
                if "503" in err_str or "UNAVAILABLE" in err_str:
                    time.sleep(1.5)
                    continue
                break  # Immediately move to next model on 404/400 errors
    # Deterministic fallback plan when offline or API key unset
    is_elevated = risk_level in ("HIGH", "CRITICAL")
    headline_en = (
        f"{risk_level} Weather Alert: Protect {crop_name} Lot (৳{exposed_value_bdt:,.0f})"
        if is_elevated
        else f"{risk_level} Risk Window: Optimal Conditions for {crop_name}"
    )
    headline_bn = (
        f"{crop_name} ফসলের জন্য সতর্কতা (ঝুঁকি স্কোর: {risk_score}/১০০)"
        if is_elevated
        else f"{crop_name} ফসল কাটার অনুকূল আবহাওয়া (ঝুঁকি স্কোর: {risk_score}/১০০)"
    )

    action_plan_en = (
        f"Incoming 72-hour weather shows {telemetry.rainfall_72h_mm:.1f} mm rain and {telemetry.max_wind_kmh:.1f} km/h gusts in {region}. "
        f"Advance harvesting of mature {crop_name} within 24–48 hours, clear perimeter drainage channels, and lock in active buyer bids on the Marketplace before moisture degrades grade quality."
        if is_elevated
        else f"72-hour forecast in {region} shows manageable rain ({telemetry.rainfall_72h_mm:.1f} mm) and {telemetry.mean_humidity_pct:.0f}% humidity. "
        f"Proceed with scheduled harvest, sun-dry produce to <12% grain/pod moisture, and list verified Grade A lots on Daichi Marketplace for peak pricing."
    )
    action_plan_bn = (
        f"আগামী ৭২ ঘণ্টায় {region} এলাকায় {telemetry.rainfall_72h_mm:.1f} মি.মি. বৃষ্টি ও {telemetry.max_wind_kmh:.1f} কি.মি./ঘণ্টা বেগে বাতাসের সম্ভাবনা রয়েছে। "
        f"ক্ষতি এড়াতে পরিপক্ক {crop_name} দ্রুত সংগ্রহ করুন, জমির পানি নিষ্কাশন নালা পরিষ্কার রাখুন এবং মার্কেটপ্লেসে ক্রেতাদের অফার নিশ্চিত করুন।"
        if is_elevated
        else f"আগামী ৭২ ঘণ্টায় {region} এলাকার আবহাওয়া ফসল কাটার জন্য অনুকূল ({telemetry.rainfall_72h_mm:.1f} মি.মি. বৃষ্টি)। "
        f"নির্ধারিত সময়ে ফসল সংগ্রহ করে ভালোভাবে রোদে শুকিয়ে গ্রেড-এ মান বজায় রাখুন।"
    )

    checklist = [
        ActionChecklistItem(
            priority="URGENT" if is_elevated else "RECOMMENDED",
            title_en="Clear Field Drainage Channels & Bunds",
            title_bn="জমির পানি নিষ্কাশন নালা পরিষ্কার ও আইল মেরামত",
            detail_en="Open peripheral outlet trenches so heavy rain drains within 2 hours without waterlogging roots.",
            detail_bn="বৃষ্টির পানি জমিতে জমে শিকড় পচন রোধ করতে চারপাশের নালা পরিষ্কার করুন।",
            suggested_expense_bdt=850.0,
        ),
        ActionChecklistItem(
            priority="URGENT" if is_elevated else "PREVENTIVE",
            title_en="Prepare Waterproof Tarpaulins & Raised Drying Mats",
            title_bn="ত্রিপল ও উঁচু স্থানে ফসল শুকানোর ব্যবস্থা রাখা",
            detail_en="Keep polythene/tarpaulin sheets ready at field edge to prevent moisture absorption and fungal mold.",
            detail_bn="হঠাৎ বৃষ্টিতে ফসল ভিজে ছত্রাক আক্রান্ত হওয়া ঠেকাতে ত্রিপল প্রস্তুত রাখুন।",
            suggested_expense_bdt=1200.0,
        ),
        ActionChecklistItem(
            priority="RECOMMENDED",
            title_en="Lock In Direct Buyer Bid on Marketplace",
            title_bn="মার্কেটপ্লেসে সরাসরি ক্রেতার দর নিশ্চিত করা",
            detail_en="Accept top verified wholesale offer early to eliminate post-harvest storage spoilage risk.",
            detail_bn="সংরক্ষণজনিত ক্ষতি এড়াতে মার্কেটপ্লেসে সেরা ক্রেতার অফার গ্রহণ করুন।",
            suggested_expense_bdt=None,
        ),
    ]

    return headline_en, headline_bn, action_plan_en, action_plan_bn, checklist, "deterministic_kb"


def _build_full_evaluation(
    db: Session,
    current_user: User,
    req: EvaluateRiskRequest,
    save_to_db: bool = True,
) -> RiskEvaluationResponse:
    user_listings = (
        db.query(ProduceListing)
        .filter(ProduceListing.farmer_id == current_user.id)
        .order_by(ProduceListing.created_at.desc())
        .all()
    )

    active_summaries: List[ListingSummaryItem] = []
    for item in user_listings:
        qty = float(item.quantity_kg)
        price = float(item.asking_price_per_kg)
        item_region = getattr(item, "location", None) or current_user.region_or_org or "Bogura Sadar"
        active_summaries.append(
            ListingSummaryItem(
                id=item.id,
                crop_name=item.crop_name,
                quantity_kg=qty,
                asking_price_per_kg=price,
                total_value_bdt=round(qty * price, 2),
                harvest_date=item.harvest_date.isoformat(),
                region=item_region,
                status=item.status,
            )
        )

    selected_listing: Optional[ProduceListing] = None
    if req.listing_id is not None:
        selected_listing = next((l for l in user_listings if l.id == req.listing_id), None)
    elif not req.crop_name and user_listings:
        open_ones = [l for l in user_listings if l.status == "Open"]
        selected_listing = open_ones[0] if open_ones else user_listings[0]

    if selected_listing is not None:
        crop_name = req.crop_name or selected_listing.crop_name
        quantity_kg = req.quantity_kg or float(selected_listing.quantity_kg)
        asking_price = req.asking_price_per_kg or float(selected_listing.asking_price_per_kg)
        harvest_dt = req.harvest_date or selected_listing.harvest_date
        region = (
            req.region
            or getattr(selected_listing, "location", None)
            or current_user.region_or_org
            or "Bogura Sadar"
        )
        listing_id_val = selected_listing.id
    else:
        crop_name = (req.crop_name or "BRRI Dhan-28 Paddy").strip()
        quantity_kg = req.quantity_kg or 1200.0
        asking_price = req.asking_price_per_kg or 48.0
        harvest_dt = req.harvest_date or date.today()
        region = (req.region or current_user.region_or_org or "Bogura Sadar").strip()
        listing_id_val = None

    exposed_value_bdt = round(quantity_kg * asking_price, 2)
    telemetry = _fetch_weather_telemetry(region, req.weather_mode)
    risk_score, risk_level, crop_category, audit = _evaluate_deterministic_rules(
        crop_name, harvest_dt, telemetry
    )

    # Estimated unmitigated loss fraction scales non-linearly with risk index
    loss_ratio = round(min(0.65, (risk_score / 100.0) ** 1.45 * 0.65), 3)
    at_risk_loss_bdt = round(exposed_value_bdt * loss_ratio, 2)
    days_to_harvest = (harvest_dt - datetime.now(timezone.utc).date()).days

    (
        headline_en,
        headline_bn,
        action_plan_en,
        action_plan_bn,
        checklist,
        llm_status,
    ) = _generate_llm_harvest_plan(
        crop_name=crop_name,
        region=region,
        risk_score=risk_score,
        risk_level=risk_level,
        exposed_value_bdt=exposed_value_bdt,
        days_to_harvest=days_to_harvest,
        telemetry=telemetry,
        audit=audit,
    )

    saved_id: Optional[int] = None
    if save_to_db:
        record = HarvestRiskAssessment(
            farmer_id=current_user.id,
            listing_id=listing_id_val,
            crop_name=crop_name,
            region=region,
            weather_mode=req.weather_mode,
            risk_score=risk_score,
            risk_level=risk_level,
            exposed_value_bdt=Decimal(str(exposed_value_bdt)),
            rainfall_72h_mm=Decimal(str(telemetry.rainfall_72h_mm)),
            max_wind_kmh=Decimal(str(telemetry.max_wind_kmh)),
            mean_humidity_pct=Decimal(str(telemetry.mean_humidity_pct)),
            action_plan_en=action_plan_en,
            action_plan_bn=action_plan_bn,
            llm_status=llm_status,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        saved_id = record.id

    history_rows = (
        db.query(HarvestRiskAssessment)
        .filter(HarvestRiskAssessment.farmer_id == current_user.id)
        .order_by(HarvestRiskAssessment.created_at.desc())
        .limit(8)
        .all()
    )
    recent_assessments = [
        RiskHistoryItem(
            id=h.id,
            crop_name=h.crop_name,
            region=h.region,
            weather_mode=h.weather_mode,
            risk_score=h.risk_score,
            risk_level=h.risk_level,
            exposed_value_bdt=float(h.exposed_value_bdt),
            created_at=h.created_at.isoformat(),
        )
        for h in history_rows
    ]

    return RiskEvaluationResponse(
        assessment_id=saved_id,
        crop_name=crop_name,
        crop_category=crop_category,
        region=region,
        harvest_date=harvest_dt.isoformat(),
        days_to_harvest=days_to_harvest,
        quantity_kg=quantity_kg,
        asking_price_per_kg=asking_price,
        exposed_value_bdt=exposed_value_bdt,
        at_risk_loss_bdt=at_risk_loss_bdt,
        risk_score=risk_score,
        risk_level=risk_level,
        telemetry=telemetry,
        rule_audit=audit,
        headline_en=headline_en,
        headline_bn=headline_bn,
        action_plan_en=action_plan_en,
        action_plan_bn=action_plan_bn,
        checklist=checklist,
        llm_status=llm_status,
        active_listings=active_summaries,
        recent_assessments=recent_assessments,
    )


# --- Endpoints ---
@router.get("/overview", response_model=RiskEvaluationResponse)
def get_harvest_risk_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _build_full_evaluation(
        db=db,
        current_user=current_user,
        req=EvaluateRiskRequest(weather_mode="live"),
        save_to_db=False,
    )


@router.post("/evaluate", response_model=RiskEvaluationResponse)
def evaluate_harvest_risk(
    payload: EvaluateRiskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _build_full_evaluation(
        db=db,
        current_user=current_user,
        req=payload,
        save_to_db=True,
    )


@router.post("/log-mitigation-expense")
def log_mitigation_expense_to_ledger(
    payload: LogMitigationExpenseRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "farmer":
        raise HTTPException(
            status_code=403,
            detail="Only farmer accounts can record field mitigation expenses to the Finance Ledger.",
        )

    entry = LedgerEntry(
        farmer_id=current_user.id,
        entry_type="expense",
        title=f"Weather Mitigation ({payload.crop_name}): {payload.action_title}",
        amount_bdt=Decimal(str(round(payload.amount_bdt, 2))),
        source="Harvest Risk Guard",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return {
        "message": f"Logged ৳{payload.amount_bdt:,.0f} mitigation expense to your Finance Ledger.",
        "ledger_entry_id": entry.id,
    }