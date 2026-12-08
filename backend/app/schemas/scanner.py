# backend/app/schemas/scanner.py
from typing import Optional
from pydantic import BaseModel, Field


class ResolveReviewRequest(BaseModel):
    verified_diagnosis: str = Field(..., min_length=2, max_length=255)
    approved_dosage: str = Field(..., min_length=3)
    agronomist_notes: str = Field(default="")


class EscalateResponse(BaseModel):
    scan_id: int
    ticket_code: str
    review_status: str
    message: str


class ReviewTicketOut(BaseModel):
    id: int
    ticket_code: str
    farmer_name: str
    farmer_region: str
    crop_name: str
    image_filename: str
    image_data_url: Optional[str] = None
    predicted_label: str
    confidence_pct: float
    review_status: str
    treatment_summary: Optional[str] = None
    verified_diagnosis: Optional[str] = None
    approved_dosage: Optional[str] = None
    agronomist_notes: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[str] = None
    created_at: str