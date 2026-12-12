from app.main import app


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"


def test_core_routers_registered():
    paths = {route.path for route in app.routes}
    expected_prefixes = (
        "/api/auth/register",
        "/api/auth/login",
        "/api/marketplace/listings",
        "/api/ledger/summary",
        "/api/scanner/predict",
    )
    for expected in expected_prefixes:
        assert expected in paths, f"Missing expected route: {expected}"


def test_risk_alerts_routes_mounted():
    risk_paths = [r.path for r in app.routes if "risk-alerts" in r.path]
    assert len(risk_paths) >= 1, "Expected /api/risk-alerts router to be mounted"