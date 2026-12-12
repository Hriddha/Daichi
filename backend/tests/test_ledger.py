from decimal import Decimal
from types import SimpleNamespace
from app.routers.ledger import (
    _compute_metrics,
    _infer_category,
    _strip_category_prefix,
)


# --- Unit Tests: Deterministic Financial Logic ---

def test_category_inference_and_prefix_stripping():
    assert _infer_category("[Fertilizer] Urea 50kg", "expense") == "Fertilizer"
    assert _strip_category_prefix("[Fertilizer] Urea 50kg") == "Urea 50kg"
    assert _infer_category("Sold BRRI Rice", "revenue") == "Produce Sale"
    assert _infer_category("Field labor wages", "expense") == "Labor"


def test_deterministic_ledger_metrics_and_loan_cap():
    mock_entries = [
        SimpleNamespace(entry_type="revenue", amount_bdt=Decimal("100000")),
        SimpleNamespace(entry_type="expense", amount_bdt=Decimal("20000")),
    ]
    revenue, expenses, net_profit, margin, points, max_loan = _compute_metrics(mock_entries)

    assert revenue == Decimal("100000")
    assert expenses == Decimal("20000")
    assert net_profit == Decimal("80000")
    assert margin == Decimal("80")
    assert points == 1200  # 100000//100 + 20000//100
    # 80,000 * 1.6 = 128,000 -> capped deterministically at 120,000
    assert max_loan == Decimal("120000")


def test_minimum_loan_floor_for_new_farmer():
    _, _, net_profit, margin, points, max_loan = _compute_metrics([])
    assert net_profit == Decimal("0")
    assert margin == Decimal("0")
    assert points == 0
    assert max_loan == Decimal("15000")


# --- Integration Tests: /api/ledger ---

def test_manual_entries_and_summary_calculation(client, farmer_auth):
    rev = client.post(
        "/api/ledger/entries",
        headers=farmer_auth["headers"],
        json={
            "entry_type": "revenue",
            "category": "Produce Sale",
            "title": "Direct Potato Sale",
            "amount_bdt": 50000,
        },
    )
    assert rev.status_code == 201
    assert rev.json()["receipt_no"].startswith("RCP-2026-")

    exp = client.post(
        "/api/ledger/entries",
        headers=farmer_auth["headers"],
        json={
            "entry_type": "expense",
            "category": "Fertilizer",
            "title": "Urea 50kg bag",
            "amount_bdt": 10000,
        },
    )
    assert exp.status_code == 201

    summary = client.get("/api/ledger/summary", headers=farmer_auth["headers"]).json()
    assert summary["total_revenue_bdt"] == 50000.0
    assert summary["total_expenses_bdt"] == 10000.0
    assert summary["net_profit_bdt"] == 40000.0
    assert summary["profit_margin_pct"] == 80.0
    assert summary["max_loan_eligible_bdt"] == 64000.0  # 40,000 * 1.6


def test_bidder_cannot_write_ledger_or_apply_for_loan(client, bidder_auth):
    entry_res = client.post(
        "/api/ledger/entries",
        headers=bidder_auth["headers"],
        json={
            "entry_type": "expense",
            "category": "Transport",
            "title": "Truck rental",
            "amount_bdt": 2000,
        },
    )
    assert entry_res.status_code == 403

    loan_res = client.post(
        "/api/ledger/loans",
        headers=bidder_auth["headers"],
        json={"requested_amount_bdt": 10000},
    )
    assert loan_res.status_code == 403


def test_micro_loan_approval_repayment_and_credit_limit_rejection(client, farmer_auth):
    too_small = client.post(
        "/api/ledger/loans",
        headers=farmer_auth["headers"],
        json={"requested_amount_bdt": 1000},
    )
    assert too_small.status_code == 422

    too_high = client.post(
        "/api/ledger/loans",
        headers=farmer_auth["headers"],
        json={"requested_amount_bdt": 50000},
    )
    assert too_high.status_code == 400

    valid = client.post(
        "/api/ledger/loans",
        headers=farmer_auth["headers"],
        json={"requested_amount_bdt": 10000},
    )
    assert valid.status_code == 201
    loan = valid.json()
    assert loan["reference_code"].startswith("LN-2026-")
    assert loan["repayment_amount_bdt"] == 10400.0