from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import Base, engine
from app.models import user  # Registers User model before create_all
from app.routers import auth, marketplace,ledger,scanner, risk_alerts, live_market

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Daichi AgriCore API",
    description="Direct Farmer-to-Buyer Marketplace, Deterministic Finance Ledger & Crop AI",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)

#marketplace
Base.metadata.create_all(bind=engine)
app.include_router(auth.router)
app.include_router(marketplace.router)

#ledger
Base.metadata.create_all(bind=engine)
app.include_router(auth.router)
app.include_router(marketplace.router)
app.include_router(ledger.router)

#scanner
Base.metadata.create_all(bind=engine)
app.include_router(auth.router)
app.include_router(marketplace.router)
app.include_router(ledger.router)
app.include_router(scanner.router)

#risk_alert
app.include_router(auth.router)
app.include_router(marketplace.router)
app.include_router(ledger.router)
app.include_router(scanner.router)
app.include_router(risk_alerts.router)

#live_market
Base.metadata.create_all(bind=engine)
app.include_router(auth.router)
app.include_router(marketplace.router)
app.include_router(ledger.router)
app.include_router(scanner.router)
app.include_router(live_market.router)

@app.get("/api/health")
def health_check():
    return {"status": "ok", "database": "postgresql"}