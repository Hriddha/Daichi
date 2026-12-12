import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Satisfy app.database's DATABASE_URL check without opening a real PostgreSQL connection
os.environ.setdefault(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/daichi_test"
)

import app.database as app_db

# Swap the engine to in-memory SQLite BEFORE importing app.main so startup create_all()
# never requires PostgreSQL credentials or modifies your local daichi_db.
_bootstrap_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
app_db.engine = _bootstrap_engine
app_db.SessionLocal = sessionmaker(
    autocommit=False, autoflush=False, bind=_bootstrap_engine
)

from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def db_session():
    """Creates a clean in-memory database for every single test."""
    test_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False, autoflush=False, bind=test_engine
    )
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


@pytest.fixture()
def client(db_session, monkeypatch):
    """FastAPI TestClient wired to the isolated test DB with external LLM disabled."""
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def _register_and_get_headers(
    client: TestClient, full_name: str, email: str, password: str, role: str, region: str
) -> dict:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "role": role,
            "region_or_org": region,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return {
        "user": data["user"],
        "token": data["access_token"],
        "headers": {"Authorization": f"Bearer {data['access_token']}"},
    }


@pytest.fixture()
def farmer_auth(client):
    return _register_and_get_headers(
        client,
        full_name="Hriddha Farmer",
        email="farmer.test@daichi.com",
        password="password123",
        role="farmer",
        region="Bogura Sadar",
    )


@pytest.fixture()
def second_farmer_auth(client):
    return _register_and_get_headers(
        client,
        full_name="Karim Farmer",
        email="farmer2.test@daichi.com",
        password="password123",
        role="farmer",
        region="Rajshahi",
    )


@pytest.fixture()
def bidder_auth(client):
    return _register_and_get_headers(
        client,
        full_name="Dhaka Agro Buyers",
        email="bidder.test@daichi.com",
        password="password123",
        role="bidder",
        region="Karwan Bazar, Dhaka",
    )


@pytest.fixture()
def agronomist_auth(client):
    return _register_and_get_headers(
        client,
        full_name="Dr. Rafiqul Islam",
        email="agronomist.test@daichi.com",
        password="password123",
        role="agronomist",
        region="DAE Regional Extension Office",
    )