import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.models import user  # Registers User model before create_all
from app.routers import auth, marketplace, ledger, scanner, risk_alerts, live_market

# Create all database tables once on startup
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Daichi AgriCore API",
    description="Direct Farmer-to-Buyer Marketplace, Deterministic Finance Ledger & Crop AI",
    version="1.0.0",
)

# Reads ALLOWED_ORIGINS from Render in production; falls back to localhost on your laptop
raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
)
allow_origins = [o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register each router cleanly once
app.include_router(auth.router)
app.include_router(marketplace.router)
app.include_router(ledger.router)
app.include_router(scanner.router)
app.include_router(risk_alerts.router)
app.include_router(live_market.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "database": "postgresql"}