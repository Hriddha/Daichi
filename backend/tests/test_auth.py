from datetime import timedelta
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)
from app.routers import auth as auth_router


# --- Unit Tests: Security Core ---

def test_password_hashing_and_verification():
    hashed = hash_password("SecurePass2026")
    assert hashed != "SecurePass2026"
    assert verify_password("SecurePass2026", hashed) is True
    assert verify_password("WrongPass", hashed) is False


def test_jwt_create_and_decode():
    token = create_access_token({"sub": "42", "role": "farmer"})
    decoded = decode_access_token(token)
    assert decoded is not None
    assert decoded["sub"] == "42"
    assert decoded["role"] == "farmer"


def test_expired_jwt_returns_none():
    expired = create_access_token(
        {"sub": "42", "role": "farmer"}, expires_delta=timedelta(seconds=-5)
    )
    assert decode_access_token(expired) is None


# --- Integration Tests: /api/auth ---

def test_register_default_regions_for_all_three_roles(client):
    cases = [
        ("farmer", "f@test.com", "Bogura Sadar"),
        ("bidder", "b@test.com", "Dhaka Wholesale Hub"),
        ("agronomist", "a@test.com", "DAE Regional Extension Office"),
    ]
    for role, email, expected_region in cases:
        res = client.post(
            "/api/auth/register",
            json={
                "full_name": f"Test {role}",
                "email": email,
                "password": "password123",
                "role": role,
            },
        )
        assert res.status_code == 201
        data = res.json()
        assert data["user"]["role"] == role
        assert data["user"]["region_or_org"] == expected_region
        assert data["token_type"] == "bearer"


def test_register_duplicate_email_fails(client, farmer_auth):
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Duplicate Farmer",
            "email": farmer_auth["user"]["email"],
            "password": "password123",
            "role": "farmer",
        },
    )
    assert res.status_code == 400


def test_login_success_and_wrong_password(client, farmer_auth):
    ok = client.post(
        "/api/auth/login",
        json={
            "email": farmer_auth["user"]["email"],
            "password": "password123",
            "role": "farmer",
        },
    )
    assert ok.status_code == 200
    assert "access_token" in ok.json()

    bad = client.post(
        "/api/auth/login",
        json={
            "email": farmer_auth["user"]["email"],
            "password": "wrongpassword",
            "role": "farmer",
        },
    )
    assert bad.status_code == 401


def test_login_role_mismatch_returns_403(client, farmer_auth):
    res = client.post(
        "/api/auth/login",
        json={
            "email": farmer_auth["user"]["email"],
            "password": "password123",
            "role": "bidder",
        },
    )
    assert res.status_code == 403


def test_read_me_authenticated_and_unauthenticated(client, farmer_auth):
    ok = client.get("/api/auth/me", headers=farmer_auth["headers"])
    assert ok.status_code == 200
    assert ok.json()["email"] == farmer_auth["user"]["email"]

    unauth = client.get("/api/auth/me")
    assert unauth.status_code == 401

    invalid = client.get("/api/auth/me", headers={"Authorization": "Bearer bad.token"})
    assert invalid.status_code == 401


def test_google_oauth_creates_user_and_enforces_role(client, monkeypatch):
    def _fake_google_verify(token: str):
        if token != "valid-google-id-token":
            raise ValueError("Invalid token")
        return {
            "email": "google.farmer@gmail.com",
            "name": "Google Farmer",
            "sub": "google-sub-999",
        }

    monkeypatch.setattr(auth_router, "verify_google_id_token", _fake_google_verify)

    res = client.post(
        "/api/auth/google",
        json={"credential": "valid-google-id-token", "role": "farmer"},
    )
    assert res.status_code == 200
    assert res.json()["user"]["auth_provider"] == "google"
    assert res.json()["user"]["role"] == "farmer"

    mismatch = client.post(
        "/api/auth/google",
        json={"credential": "valid-google-id-token", "role": "bidder"},
    )
    assert mismatch.status_code == 403

    invalid = client.post(
        "/api/auth/google",
        json={"credential": "bad-token", "role": "farmer"},
    )
    assert invalid.status_code == 401