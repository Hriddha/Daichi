import io
from PIL import Image


def _make_dummy_leaf_png() -> io.BytesIO:
    """Generates a valid 224x224 green PNG image in memory for upload tests."""
    img = Image.new("RGB", (224, 224), color=(54, 145, 72))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def test_predict_rejects_corrupt_image(client, farmer_auth):
    res = client.post(
        "/api/scanner/predict",
        headers=farmer_auth["headers"],
        files={"image": ("not_an_image.txt", io.BytesIO(b"corrupt-bytes"), "text/plain")},
        data={"force_low_confidence": "false"},
    )
    assert res.status_code == 400


def test_low_confidence_guardrail_and_agronomist_review_workflow(
    client, farmer_auth, bidder_auth, agronomist_auth
):
    scan_res = client.post(
        "/api/scanner/predict",
        headers=farmer_auth["headers"],
        files={"image": ("blurry_leaf.png", _make_dummy_leaf_png(), "image/png")},
        data={"force_low_confidence": "true"},
    )
    assert scan_res.status_code == 200, scan_res.text
    scan = scan_res.json()
    scan_id = scan["scan_id"]

    assert scan["confidence_pct"] < 75.0
    assert scan["needs_agronomist_review"] is True

    esc_res = client.post(
        f"/api/scanner/{scan_id}/escalate",
        headers=farmer_auth["headers"],
    )
    assert esc_res.status_code == 200
    assert esc_res.json()["ticket_code"] == f"SCAN-{scan_id}"
    assert esc_res.json()["review_status"] == "pending"

    assert (
        client.get("/api/scanner/review-queue", headers=farmer_auth["headers"]).status_code
        == 403
    )
    assert (
        client.get("/api/scanner/review-queue", headers=bidder_auth["headers"]).status_code
        == 403
    )

    queue_res = client.get(
        "/api/scanner/review-queue?status=pending",
        headers=agronomist_auth["headers"],
    )
    assert queue_res.status_code == 200
    tickets = queue_res.json()
    assert any(t["id"] == scan_id for t in tickets)

    farmer_resolve = client.patch(
        f"/api/scanner/{scan_id}/resolve",
        headers=farmer_auth["headers"],
        json={
            "verified_diagnosis": "Early Blight",
            "approved_dosage": "Mancozeb 2g/L",
            "agronomist_notes": "Unauthorized attempt",
        },
    )
    assert farmer_resolve.status_code == 403

    resolve_res = client.patch(
        f"/api/scanner/{scan_id}/resolve",
        headers=agronomist_auth["headers"],
        json={
            "verified_diagnosis": "Potato Early Blight",
            "approved_dosage": "Spray Mancozeb 80 WP @ 2 g/L at 7-day intervals.",
            "agronomist_notes": "Confirmed against BARI protocol.",
        },
    )
    assert resolve_res.status_code == 200
    resolved = resolve_res.json()
    assert resolved["review_status"] == "verified"
    assert resolved["reviewed_by"] == "Dr. Rafiqul Islam"

    history_res = client.get("/api/scanner/history", headers=farmer_auth["headers"])
    assert history_res.status_code == 200
    history = history_res.json()
    matched = next(item for item in history if item["id"] == scan_id)
    assert matched["review_status"] == "verified"
    assert matched["verified_diagnosis"] == "Potato Early Blight"