def _create_sample_listing(client, headers, crop_name="BRRI Dhan-28 Rice"):
    res = client.post(
        "/api/marketplace/listings",
        headers=headers,
        json={
            "crop_name": crop_name,
            "quantity_kg": 500,
            "asking_price_per_kg": 48.0,
            "harvest_date": "2026-12-20",
            "grade": "Grade A",
        },
    )
    assert res.status_code in (200, 201), res.text
    return res.json()


def test_farmer_creates_listing_and_lists_it(client, farmer_auth):
    created = _create_sample_listing(client, farmer_auth["headers"])
    assert created["crop_name"] == "BRRI Dhan-28 Rice"
    assert created["status"] == "Open"
    assert created["bids_count"] == 0

    all_listings = client.get("/api/marketplace/listings")
    assert all_listings.status_code == 200
    assert len(all_listings.json()) == 1


def test_bidder_cannot_create_listing(client, bidder_auth):
    res = client.post(
        "/api/marketplace/listings",
        headers=bidder_auth["headers"],
        json={
            "crop_name": "Potato",
            "quantity_kg": 200,
            "asking_price_per_kg": 30.0,
            "harvest_date": "2026-12-22",
            "grade": "Grade A",
        },
    )
    assert res.status_code == 403


def test_listing_validation_rejects_non_positive_values(client, farmer_auth):
    res = client.post(
        "/api/marketplace/listings",
        headers=farmer_auth["headers"],
        json={
            "crop_name": "Potato",
            "quantity_kg": -10,
            "asking_price_per_kg": 0,
            "harvest_date": "2026-12-22",
        },
    )
    assert res.status_code == 422


def test_farmer_cannot_place_bid(client, farmer_auth):
    listing = _create_sample_listing(client, farmer_auth["headers"])
    res = client.post(
        f"/api/marketplace/listings/{listing['id']}/bids",
        headers=farmer_auth["headers"],
        json={"offered_price_per_kg": 50.0},
    )
    assert res.status_code == 403


def test_full_bidding_and_automatic_ledger_sync(
    client, farmer_auth, second_farmer_auth, bidder_auth
):
    listing = _create_sample_listing(client, farmer_auth["headers"], "Granola Potato")

    b1 = client.post(
        f"/api/marketplace/listings/{listing['id']}/bids",
        headers=bidder_auth["headers"],
        json={"offered_price_per_kg": 44.0},
    )
    b2 = client.post(
        f"/api/marketplace/listings/{listing['id']}/bids",
        headers=bidder_auth["headers"],
        json={"offered_price_per_kg": 47.0},
    )
    assert b1.status_code in (200, 201)
    assert b2.status_code in (200, 201)
    top_bid_id = b2.json()["id"]

    feed = client.get("/api/marketplace/listings").json()
    assert feed[0]["top_bid"] == 47.0
    assert feed[0]["bids_count"] == 2

    wrong_owner = client.post(
        f"/api/marketplace/bids/{top_bid_id}/accept",
        headers=second_farmer_auth["headers"],
    )
    assert wrong_owner.status_code == 403

    accepted = client.post(
        f"/api/marketplace/bids/{top_bid_id}/accept",
        headers=farmer_auth["headers"],
    )
    assert accepted.status_code == 200
    assert accepted.json()["payout_bdt"] == 23500.0

    late_bid = client.post(
        f"/api/marketplace/listings/{listing['id']}/bids",
        headers=bidder_auth["headers"],
        json={"offered_price_per_kg": 55.0},
    )
    assert late_bid.status_code == 400

    ledger = client.get("/api/ledger/summary", headers=farmer_auth["headers"])
    assert ledger.status_code == 200
    summary = ledger.json()
    assert summary["total_revenue_bdt"] == 23500.0
    assert len(summary["entries"]) == 1
    assert summary["entries"][0]["source"] == "Marketplace Sync"