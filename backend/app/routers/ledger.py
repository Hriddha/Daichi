import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Session

from app.database import Base, get_db
from app.models.user import User
from app.routers.marketplace import LedgerEntry, get_current_user

router = APIRouter(prefix="/api/ledger", tags=["Finance Ledger"])


# --- SQLAlchemy Model for Micro-Loan Applications ---
class LedgerLoanApplication(Base):
    __tablename__ = "ledger_loan_applications"

    id = Column(Integer, primary_key=True, index=True)
    reference_code = Column(String(32), unique=True, nullable=False)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    requested_amount_bdt = Column(Numeric(12, 2), nullable=False)
    repayment_amount_bdt = Column(Numeric(12, 2), nullable=False)
    net_profit_snapshot_bdt = Column(Numeric(12, 2), nullable=False)
    profit_margin_snapshot = Column(Numeric(6, 2), nullable=False)
    status = Column(String(30), default="Under Review")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# --- Pydantic Schemas ---
class ManualLedgerCreate(BaseModel):
    entry_type: Literal["revenue", "expense"]
    category: str = Field(..., min_length=2, max_length=40)
    title: str = Field(..., min_length=2, max_length=140)
    amount_bdt: float = Field(..., gt=0)


class LedgerEntryOut(BaseModel):
    id: int
    receipt_no: str
    entry_type: str
    category: str
    title: str
    amount_bdt: float
    source: str
    points: int
    created_at: datetime


class LoanApplyRequest(BaseModel):
    requested_amount_bdt: float = Field(..., ge=5000)


class LoanApplicationOut(BaseModel):
    id: int
    reference_code: str
    requested_amount_bdt: float
    repayment_amount_bdt: float
    status: str
    created_at: datetime


class LedgerSummaryOut(BaseModel):
    total_revenue_bdt: float
    total_expenses_bdt: float
    net_profit_bdt: float
    profit_margin_pct: float
    reward_points: int
    max_loan_eligible_bdt: float
    entries: List[LedgerEntryOut]
    loans: List[LoanApplicationOut]


# --- Deterministic Helpers ---
def _infer_category(title: str, entry_type: str) -> str:
    if title.startswith("[") and "]" in title:
        return title[1 : title.index("]")]
    lowered = title.lower()
    if entry_type == "revenue" or "sold" in lowered:
        return "Produce Sale"
    if "seed" in lowered:
        return "Seed"
    if "fertilizer" in lowered or "urea" in lowered:
        return "Fertilizer"
    if "labor" in lowered:
        return "Labor"
    if "transport" in lowered:
        return "Transport"
    return "Farm Input"


def _strip_category_prefix(title: str) -> str:
    if title.startswith("[") and "]" in title:
        return title.split("]", 1)[1].strip()
    return title


def _compute_metrics(entries: List[LedgerEntry]):
    revenue = sum(
        (Decimal(str(e.amount_bdt)) for e in entries if e.entry_type == "revenue"),
        Decimal("0"),
    )
    expenses = sum(
        (Decimal(str(e.amount_bdt)) for e in entries if e.entry_type == "expense"),
        Decimal("0"),
    )
    net_profit = revenue - expenses
    margin = (net_profit / revenue * Decimal("100")) if revenue > 0 else Decimal("0")
    points = sum(max(10, int(Decimal(str(e.amount_bdt)) // Decimal("100"))) for e in entries)
    max_loan = min(Decimal("120000"), max(Decimal("15000"), net_profit * Decimal("1.6")))
    return revenue, expenses, net_profit, margin, points, max_loan


# --- Routes ---
@router.get("/summary", response_model=LedgerSummaryOut)
def get_ledger_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.farmer_id == current_user.id)
        .order_by(LedgerEntry.created_at.desc(), LedgerEntry.id.desc())
        .all()
    )
    loans = (
        db.query(LedgerLoanApplication)
        .filter(LedgerLoanApplication.farmer_id == current_user.id)
        .order_by(LedgerLoanApplication.created_at.desc())
        .all()
    )

    revenue, expenses, net_profit, margin, points, max_loan = _compute_metrics(entries)

    formatted_entries = [
        LedgerEntryOut(
            id=e.id,
            receipt_no=f"RCP-2026-{e.id:04d}",
            entry_type=e.entry_type,
            category=_infer_category(e.title, e.entry_type),
            title=_strip_category_prefix(e.title),
            amount_bdt=float(e.amount_bdt),
            source=e.source or "Marketplace Sync",
            points=max(10, int(Decimal(str(e.amount_bdt)) // Decimal("100"))),
            created_at=e.created_at,
        )
        for e in entries
    ]

    formatted_loans = [
        LoanApplicationOut(
            id=ln.id,
            reference_code=ln.reference_code,
            requested_amount_bdt=float(ln.requested_amount_bdt),
            repayment_amount_bdt=float(ln.repayment_amount_bdt),
            status=ln.status,
            created_at=ln.created_at,
        )
        for ln in loans
    ]

    return LedgerSummaryOut(
        total_revenue_bdt=float(revenue),
        total_expenses_bdt=float(expenses),
        net_profit_bdt=float(net_profit),
        profit_margin_pct=round(float(margin), 1),
        reward_points=points,
        max_loan_eligible_bdt=round(float(max_loan), 0),
        entries=formatted_entries,
        loans=formatted_loans,
    )


@router.post("/entries", response_model=LedgerEntryOut, status_code=201)
def create_manual_entry(
    payload: ManualLedgerCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can record ledger entries.")

    stored_title = f"[{payload.category.strip()}] {payload.title.strip()}"
    entry = LedgerEntry(
        farmer_id=current_user.id,
        entry_type=payload.entry_type,
        title=stored_title,
        amount_bdt=Decimal(str(payload.amount_bdt)),
        source="Manual Entry",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return LedgerEntryOut(
        id=entry.id,
        receipt_no=f"RCP-2026-{entry.id:04d}",
        entry_type=entry.entry_type,
        category=payload.category.strip(),
        title=payload.title.strip(),
        amount_bdt=float(entry.amount_bdt),
        source=entry.source,
        points=max(10, int(Decimal(str(entry.amount_bdt)) // Decimal("100"))),
        created_at=entry.created_at,
    )


@router.post("/loans", response_model=LoanApplicationOut, status_code=201)
def apply_for_micro_loan(
    payload: LoanApplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can apply for agricultural micro-loans.")

    entries = db.query(LedgerEntry).filter(LedgerEntry.farmer_id == current_user.id).all()
    _, _, net_profit, margin, _, max_loan = _compute_metrics(entries)

    req_amt = Decimal(str(payload.requested_amount_bdt))
    if req_amt > max_loan:
        raise HTTPException(
            status_code=400,
            detail=f"Requested amount exceeds deterministic credit limit of ৳{float(max_loan):,.0f}.",
        )

    repayment = (req_amt * Decimal("1.04")).quantize(Decimal("0.01"))
    loan = LedgerLoanApplication(
        reference_code=f"LN-2026-{uuid.uuid4().hex[:4].upper()}",
        farmer_id=current_user.id,
        requested_amount_bdt=req_amt,
        repayment_amount_bdt=repayment,
        net_profit_snapshot_bdt=net_profit,
        profit_margin_snapshot=margin.quantize(Decimal("0.01")),
        status="Submitted • Verified by Ledger",
    )
    db.add(loan)
    db.commit()
    db.refresh(loan)

    return LoanApplicationOut(
        id=loan.id,
        reference_code=loan.reference_code,
        requested_amount_bdt=float(loan.requested_amount_bdt),
        repayment_amount_bdt=float(loan.repayment_amount_bdt),
        status=loan.status,
        created_at=loan.created_at,
    )