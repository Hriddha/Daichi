import asyncio
import json
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.services.live_market import (
    LiveMarketPrice,
    is_cache_stale,
    match_crop_benchmark,
    sync_live_market_to_db,
)

router = APIRouter(prefix="/api/live-market", tags=["Live Market Connection"])


class LivePriceItem(BaseModel):
    id: int
    commodity_name: str
    commodity_name_bn: Optional[str] = None
    category: str
    unit: str
    min_price_bdt: float
    max_price_bdt: float
    midpoint_bdt: float
    change_pct: float
    image_key: str
    source: str
    market_region: str
    updated_at: datetime


class LiveMarketFeedOut(BaseModel):
    live: bool
    source_used: str
    total: int
    synced_at: str
    items: List[LivePriceItem]


def _serialize(row: LiveMarketPrice) -> LivePriceItem:
    pmin = float(row.min_price_bdt)
    pmax = float(row.max_price_bdt)
    return LivePriceItem(
        id=row.id,
        commodity_name=row.commodity_name,
        commodity_name_bn=row.commodity_name_bn,
        category=row.category,
        unit=row.unit,
        min_price_bdt=pmin,
        max_price_bdt=pmax,
        midpoint_bdt=round((pmin + pmax) / 2, 2),
        change_pct=float(row.change_pct),
        image_key=row.image_key,
        source=row.source,
        market_region=row.market_region,
        updated_at=row.updated_at,
    )


@router.get("/prices", response_model=LiveMarketFeedOut)
def get_live_market_prices(
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    force: bool = Query(False, description="Force live fetch from DAM/HDX immediately"),
    db: Session = Depends(get_db),
):
    live = False
    source_used = "PostgreSQL Cache"
    synced_at = datetime.utcnow().isoformat()

    if force or is_cache_stale(db):
        result = sync_live_market_to_db(db)
        live = result["live"]
        source_used = result["source_used"]
        synced_at = result["synced_at"]
        rows = result["rows"]
    else:
        rows = (
            db.query(LiveMarketPrice)
            .order_by(LiveMarketPrice.category.asc(), LiveMarketPrice.commodity_name.asc())
            .all()
        )
        if rows:
            source_used = rows[0].source
            synced_at = rows[0].updated_at.isoformat()

    if category and category.lower() != "all":
        rows = [r for r in rows if r.category.lower() == category.lower()]
    if search:
        q = search.strip().lower()
        rows = [
            r
            for r in rows
            if q in r.commodity_name.lower()
            or (r.commodity_name_bn and q in r.commodity_name_bn.lower())
            or q in r.category.lower()
        ]

    return LiveMarketFeedOut(
        live=live,
        source_used=source_used,
        total=len(rows),
        synced_at=synced_at,
        items=[_serialize(r) for r in rows],
    )


@router.post("/sync", response_model=LiveMarketFeedOut)
def force_sync_live_market(db: Session = Depends(get_db)):
    result = sync_live_market_to_db(db)
    return LiveMarketFeedOut(
        live=result["live"],
        source_used=result["source_used"],
        total=len(result["rows"]),
        synced_at=result["synced_at"],
        items=[_serialize(r) for r in result["rows"]],
    )


@router.get("/benchmark", response_model=Optional[LivePriceItem])
def lookup_crop_benchmark(
    crop: str = Query(..., min_length=2),
    db: Session = Depends(get_db),
):
    rows = db.query(LiveMarketPrice).all()
    if not rows:
        rows = sync_live_market_to_db(db)["rows"]
    matched = match_crop_benchmark(crop, rows)
    return _serialize(matched) if matched else None


@router.get("/stream")
async def stream_live_market_prices(interval_seconds: int = Query(300, ge=30, le=3600)):
    """Server-Sent Events (SSE) stream pushing live Bangladesh market updates."""

    async def event_generator():
        while True:
            db = SessionLocal()
            try:
                if is_cache_stale(db):
                    result = await asyncio.to_thread(sync_live_market_to_db, db)
                    rows = result["rows"]
                    meta = {
                        "live": result["live"],
                        "source_used": result["source_used"],
                        "synced_at": result["synced_at"],
                    }
                else:
                    rows = (
                        db.query(LiveMarketPrice)
                        .order_by(
                            LiveMarketPrice.category.asc(),
                            LiveMarketPrice.commodity_name.asc(),
                        )
                        .all()
                    )
                    meta = {
                        "live": True,
                        "source_used": rows[0].source if rows else "Cache",
                        "synced_at": rows[0].updated_at.isoformat() if rows else "",
                    }

                payload = {
                    **meta,
                    "items": [_serialize(r).model_dump(mode="json") for r in rows],
                }
                yield f"event: prices\ndata: {json.dumps(payload)}\n\n"
            finally:
                db.close()

            await asyncio.sleep(interval_seconds)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )