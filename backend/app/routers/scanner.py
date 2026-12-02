import io
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image, ImageStat
from pydantic import BaseModel
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, get_db
from app.models.user import User
from app.routers.marketplace import get_current_user

try:
    import onnxruntime as ort
except ImportError:
    ort = None

router = APIRouter(prefix="/api/scanner", tags=["AI Crop Health Scanner"])

MODEL_PATH = Path(__file__).resolve().parent.parent / "ml" / "models" / "plant_disease.onnx"
CONFIDENCE_THRESHOLD = 75.0

ONNX_CLASS_LABELS = [
    "Rice Leaf Blast",
    "Rice Bacterial Leaf Blight",
    "Potato Early Blight",
    "Potato Late Blight",
    "Healthy Crop Leaf",
]


# --- SQLAlchemy Models ---
class DiseaseKnowledgeBase(Base):
    __tablename__ = "disease_kb"

    id = Column(Integer, primary_key=True, index=True)
    disease_label = Column(String(120), unique=True, index=True, nullable=False)
    disease_label_bn = Column(String(120), nullable=False)
    crop_type = Column(String(60), nullable=False)
    pathogen = Column(String(140), nullable=False)
    severity_level = Column(String(30), nullable=False)
    verified_dosage = Column(Text, nullable=False)
    verified_dosage_bn = Column(Text, nullable=False)
    organic_remedy = Column(Text, nullable=False)
    preventive_measures = Column(Text, nullable=False)
    source_authority = Column(String(120), default="BARI / BRRI Verified Protocol")


class CropScan(Base):
    __tablename__ = "crop_scans"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    crop_name = Column(String(80), nullable=False)
    image_filename = Column(String(200), nullable=False)
    predicted_label = Column(String(120), nullable=False)
    confidence_pct = Column(Numeric(5, 2), nullable=False)
    needs_agronomist_review = Column(Boolean, default=False, nullable=False)
    treatment_summary = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# --- Pydantic Schemas ---
class TreatmentProtocolOut(BaseModel):
    disease_label: str
    disease_label_bn: str
    crop_type: str
    pathogen: str
    severity_level: str
    verified_dosage: str
    verified_dosage_bn: str
    organic_remedy: str
    preventive_measures: str
    source_authority: str


class ScanPredictionOut(BaseModel):
    scan_id: int
    crop_name: str
    predicted_label: str
    confidence_pct: float
    needs_agronomist_review: bool
    guardrail_message: str
    treatment: Optional[TreatmentProtocolOut] = None
    created_at: datetime


class ScanHistoryItemOut(BaseModel):
    id: int
    crop_name: str
    image_filename: str
    predicted_label: str
    confidence_pct: float
    needs_agronomist_review: bool
    created_at: datetime


# --- Curated BARI / BRRI Seed Data ---
CURATED_PROTOCOLS = [
    {
        "disease_label": "Rice Leaf Blast",
        "disease_label_bn": "ধানের ব্লাস্ট রোগ",
        "crop_type": "Rice",
        "pathogen": "Magnaporthe oryzae (Fungal)",
        "severity_level": "High",
        "verified_dosage": "Spray Tricyclazole 75 WP @ 0.6 g/L of water (300 g/hectare) at early boot stage; repeat after 10 days if lesions persist.",
        "verified_dosage_bn": "প্রতি লিটার পানিতে ০.৬ গ্রাম ট্রাইসাইক্লাজল ৭৫ ডব্লিউপি (হেক্টর প্রতি ৩০০ গ্রাম) মিশিয়ে স্প্রে করুন; ১০ দিন পর প্রয়োজনে পুনরায় প্রয়োগ করুন।",
        "organic_remedy": "Apply Pseudomonas fluorescens bio-fungicide @ 10 g/L and drain excess standing water for 3–4 days.",
        "preventive_measures": "Avoid excessive urea top-dressing; maintain 20×15 cm spacing for airflow.",
        "source_authority": "BRRI (Bangladesh Rice Research Institute)",
    },
    {
        "disease_label": "Rice Bacterial Leaf Blight",
        "disease_label_bn": "ধানের পাতা পোড়া রোগ (BLB)",
        "crop_type": "Rice",
        "pathogen": "Xanthomonas oryzae pv. oryzae (Bacterial)",
        "severity_level": "High",
        "verified_dosage": "Drain field water immediately; apply Muriate of Potash (MoP) @ 30 kg/hectare and Copper Hydroxide 77 WP @ 2 g/L.",
        "verified_dosage_bn": "জমির পানি দ্রুত নিষ্কাশন করুন; হেক্টর প্রতি ৩০ কেজি এমওপি সার ও প্রতি লিটার পানিতে ২ গ্রাম কপার হাইড্রোক্সাইড স্প্রে করুন।",
        "organic_remedy": "Spray neem leaf extract (5%) and temporarily halt nitrogenous fertilizer application.",
        "preventive_measures": "Use certified resistant varieties (e.g., BRRI dhan89) and avoid clipping seedling tips during transplanting.",
        "source_authority": "BRRI (Bangladesh Rice Research Institute)",
    },
    {
        "disease_label": "Potato Early Blight",
        "disease_label_bn": "আলুর আগাম মড়ক রোগ",
        "crop_type": "Potato",
        "pathogen": "Alternaria solani (Fungal)",
        "severity_level": "Moderate",
        "verified_dosage": "Spray Mancozeb 80 WP @ 2 g/L of water (2 kg/hectare) at 7–10 day intervals upon first concentric ring spots.",
        "verified_dosage_bn": "পাতায় বাদামী দাগ দেখা মাত্র প্রতি লিটার পানিতে ২ গ্রাম ম্যানকোজেব ৮০ ডব্লিউপি ৭–১০ দিন পরপর স্প্রে করুন।",
        "organic_remedy": "Apply Trichoderma viride enriched compost to soil and prune lower infected foliage.",
        "preventive_measures": "Practice 2-year crop rotation with non-solanaceous crops and irrigate at soil level rather than overhead.",
        "source_authority": "BARI (Bangladesh Agricultural Research Institute)",
    },
    {
        "disease_label": "Potato Late Blight",
        "disease_label_bn": "আলুর নাবি মড়ক রোগ",
        "crop_type": "Potato",
        "pathogen": "Phytophthora infestans (Oomycete)",
        "severity_level": "Critical",
        "verified_dosage": "Apply Cymoxanil 8% + Mancozeb 64% WP @ 2 g/L immediately during cool, foggy weather; alternate with Metalaxyl-M.",
        "verified_dosage_bn": "কুয়াশাচ্ছন্ন আবহাওয়ায় দ্রুত প্রতি লিটার পানিতে ২ গ্রাম সাইমোক্সানিল + ম্যানকোজেব স্প্রে করুন।",
        "organic_remedy": "Remove and destroy severely blighted haulms immediately to prevent tuber infection.",
        "preventive_measures": "Earth up ridges properly and harvest tubers only after vines have completely dried.",
        "source_authority": "BARI (Bangladesh Agricultural Research Institute)",
    },
    {
        "disease_label": "Healthy Crop Leaf",
        "disease_label_bn": "সুস্থ ফসলের পাতা",
        "crop_type": "General",
        "pathogen": "None Detected",
        "severity_level": "Healthy",
        "verified_dosage": "No fungicide or bactericide required. Continue balanced NPK fertilization and scheduled irrigation.",
        "verified_dosage_bn": "কোনো ছত্রাকনাশক বা কীটনাশকের প্রয়োজন নেই। সুষম সার ও নিয়মিত সেচ বজায় রাখুন।",
        "organic_remedy": "Maintain soil organic matter with vermicompost (1.5 tons/hectare).",
        "preventive_measures": "Scout field borders weekly for early pest or moisture stress signs.",
        "source_authority": "BARI / BRRI Integrated Crop Management",
    },
]