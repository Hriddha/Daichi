from datetime import date, datetime, timezone
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Header
from pydantic import BaseModel, Field
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Session, relationship

from app.database import Base, get_db
from app.core.security import decode_access_token
from app.models.user import User

router = APIRouter(prefix="/api/marketplace", tags=["Marketplace"])


# --- SQLAlchemy Models (mapped to your PostgreSQL schema) ---
class ProduceListing(Base):
    __tablename__ = "produce_listings"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    crop_name = Column(String(120), nullable=False)
    quantity_kg = Column(Numeric(10, 2), nullable=False)
    asking_price_per_kg = Column(Numeric(10, 2), nullable=False)
    harvest_date = Column(Date, nullable=False)
    grade = Column(String(20), default="Grade A")
    status = Column(String(20), default="Open")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    bids = relationship("BuyerBid", back_populates="listing", cascade="all, delete-orphan")


class BuyerBid(Base):
    __tablename__ = "buyer_bids"

    id = Column(Integer, primary_key=True, index=True)
    listing_id = Column(Integer, ForeignKey("produce_listings.id"), nullable=False)
    bidder_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    bidder_name = Column(String(120), nullable=False)
    offered_price_per_kg = Column(Numeric(10, 2), nullable=False)
    status = Column(String(20), default="Pending")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    listing = relationship("ProduceListing", back_populates="bids")


class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    entry_type = Column(String(20), nullable=False)  # "revenue" | "expense"
    title = Column(String(180), nullable=False)
    amount_bdt = Column(Numeric(12, 2), nullable=False)
    source = Column(String(80), default="Marketplace Sync")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# --- Pydantic Schemas ---
class ListingCreateRequest(BaseModel):
    crop_name: str = Field(..., min_length=2, max_length=120)
    quantity_kg: float = Field(..., gt=0)
    asking_price_per_kg: float = Field(..., gt=0)
    harvest_date: date
    grade: str = "Grade A"


class BidCreateRequest(BaseModel):
    offered_price_per_kg: float = Field(..., gt=0)


class BidOut(BaseModel):
    id: int
    bidder_id: int
    bidder_name: str
    offered_price_per_kg: float
    status: str

    class Config:
        from_attributes = True


class ListingOut(BaseModel):
    id: int
    farmer_id: int
    farmer_name: str
    region: str
    crop_name: str
    quantity_kg: float
    asking_price_per_kg: float
    harvest_date: date
    grade: str
    status: str
    top_bid: Optional[float] = None
    bids_count: int
    bids: List[BidOut]



# 1. Add a location column to ProduceListing (drop & recreate produce_listings once, or ALTER TABLE)
class ProduceListing(Base):
    __tablename__ = "produce_listings"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    crop_name = Column(String(120), nullable=False)
    quantity_kg = Column(Numeric(10, 2), nullable=False)
    asking_price_per_kg = Column(Numeric(10, 2), nullable=False)
    harvest_date = Column(Date, nullable=False)
    grade = Column(String(20), default="Grade A")
    location = Column(String(150), nullable=True)  # <-- Stores detected current location
    status = Column(String(20), default="Open")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    bids = relationship("BuyerBid", back_populates="listing", cascade="all, delete-orphan")


class ListingCreateRequest(Base):
    crop_name: str = Field(..., min_length=2, max_length=120)
    quantity_kg: float = Field(..., gt=0)
    asking_price_per_kg: float = Field(..., gt=0)
    harvest_date: date
    grade: str = "Grade A"
    location: Optional[str] = None

# --- Auth Helper ---
def get_current_user(
    authorization: Optional[str] = Header(None), db: Session = Depends(get_db)
) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")
    token = authorization.split(" ", 1)[1]
    payload = decode_access_token(token)
    user = db.query(User).filter(User.id == int(payload["sub"])).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# --- Routes ---
@router.get("/listings", response_model=List[ListingOut])
def get_listings(db: Session = Depends(get_db)):
    listings = db.query(ProduceListing).order_by(ProduceListing.created_at.desc()).all()
    results: List[ListingOut] = []

    for item in listings:
        farmer = db.query(User).filter(User.id == item.farmer_id).first()
        sorted_bids = sorted(
            item.bids, key=lambda b: float(b.offered_price_per_kg), reverse=True
        )
        top_bid = float(sorted_bids[0].offered_price_per_kg) if sorted_bids else None

        results.append(
            ListingOut(
                id=item.id,
                farmer_id=item.farmer_id,
                farmer_name=farmer.full_name if farmer else "Local Farmer",
                region=farmer.region_or_org or "Bangladesh" if farmer else "Bangladesh",
                crop_name=item.crop_name,
                quantity_kg=float(item.quantity_kg),
                asking_price_per_kg=float(item.asking_price_per_kg),
                harvest_date=item.harvest_date,
                grade=item.grade,
                status=item.status,
                top_bid=top_bid,
                bids_count=len(sorted_bids),
                bids=[
                    BidOut(
                        id=b.id,
                        bidder_id=b.bidder_id,
                        bidder_name=b.bidder_name,
                        offered_price_per_kg=float(b.offered_price_per_kg),
                        status=b.status,
                    )
                    for b in sorted_bids
                ],
            )
        )
    return results


@router.post("/listings", response_model=ListingOut)
def create_listing(
    payload: ListingCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can publish produce listings.")

    listing = ProduceListing(
        farmer_id=current_user.id,
        crop_name=payload.crop_name.strip(),
        quantity_kg=Decimal(str(payload.quantity_kg)),
        asking_price_per_kg=Decimal(str(payload.asking_price_per_kg)),
        harvest_date=payload.harvest_date,
        grade=payload.grade,
        status="Open",
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)

    return ListingOut(
        id=listing.id,
        farmer_id=listing.farmer_id,
        farmer_name=current_user.full_name,
        region=current_user.region_or_org or "Bangladesh",
        crop_name=listing.crop_name,
        quantity_kg=float(listing.quantity_kg),
        asking_price_per_kg=float(listing.asking_price_per_kg),
        harvest_date=listing.harvest_date,
        grade=listing.grade,
        status=listing.status,
        top_bid=None,
        bids_count=0,
        bids=[],
    )


@router.post("/listings/{listing_id}/bids", response_model=BidOut)
def place_bid(
    listing_id: int,
    payload: BidCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "bidder":
        raise HTTPException(status_code=403, detail="Only registered bidders can place offers.")

    listing = db.query(ProduceListing).filter(ProduceListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found.")
    if listing.status != "Open":
        raise HTTPException(status_code=400, detail="This listing is already closed.")

    bid = BuyerBid(
        listing_id=listing.id,
        bidder_id=current_user.id,
        bidder_name=current_user.region_or_org or current_user.full_name,
        offered_price_per_kg=Decimal(str(payload.offered_price_per_kg)),
        status="Pending",
    )
    db.add(bid)
    db.commit()
    db.refresh(bid)

    return BidOut(
        id=bid.id,
        bidder_id=bid.bidder_id,
        bidder_name=bid.bidder_name,
        offered_price_per_kg=float(bid.offered_price_per_kg),
        status=bid.status,
    )




@router.post("/listings", response_model=ListingOut)
def create_listing(
    payload: ListingCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can publish produce listings.")

    resolved_location = (payload.location or "").strip() or current_user.region_or_org or "Dhaka, Bangladesh"
    if payload.location and payload.location.strip():
        current_user.region_or_org = payload.location.strip()

    listing = ProduceListing(
        farmer_id=current_user.id,
        crop_name=payload.crop_name.strip(),
        quantity_kg=Decimal(str(payload.quantity_kg)),
        asking_price_per_kg=Decimal(str(payload.asking_price_per_kg)),
        harvest_date=payload.harvest_date,
        grade=payload.grade,
        location=resolved_location,
        status="Open",
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)



@router.post("/bids/{bid_id}/accept")
def accept_bid(
    bid_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bid = db.query(BuyerBid).filter(BuyerBid.id == bid_id).first()
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found.")

    listing = db.query(ProduceListing).filter(ProduceListing.id == bid.listing_id).first()
    if not listing or listing.farmer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only accept offers on your own listings.")

    bid.status = "Accepted"
    listing.status = "Sold"

    total_payout = Decimal(str(listing.quantity_kg)) * Decimal(str(bid.offered_price_per_kg))
    ledger_receipt = LedgerEntry(
        farmer_id=current_user.id,
        entry_type="revenue",
        title=f"Sold {listing.crop_name} ({listing.quantity_kg} kg) to {bid.bidder_name}",
        amount_bdt=total_payout,
        source="Marketplace Sync",
    )
    db.add(ledger_receipt)
    db.commit()

    return {"message": "Bid accepted and synced to Finance Ledger", "payout_bdt": float(total_payout)}