from fastapi import status


BASE = "/api/v1"
LAUNCH = "demo-gino-launch"


def test_workspace_exposes_synthetic_label_and_market_results(client):
    response = client.get(f"{BASE}/launches/{LAUNCH}/workspace")
    assert response.status_code == 200
    body = response.json()
    assert body["data_label"].startswith("DEMO DATA")
    statuses = {row["market"]["id"]: row["readiness"]["status"] for row in body["markets"]}
    assert statuses == {"market-a": "HOLD", "market-b": "READY", "market-c": "HOLD"}


def test_activation_cannot_be_released_when_market_is_on_hold(client):
    response = client.post(
        f"{BASE}/launches/{LAUNCH}/markets/market-a/activation-release",
        json={"actor_id": "demo-manager", "actor_role": "BRAND_MANAGER", "reason": "Try release before readiness."},
    )
    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.json()["detail"]["current_status"] == "HOLD"


def test_fresh_stock_updates_change_readiness_and_release_is_audited(client):
    # Cluster A starts at 11/30 verified in-stock. Twelve out-of-stock outlets are
    # updated, bringing the result to 23/30 = 76.7%, above the 75% policy threshold.
    for i in range(12, 24):
        response = client.post(
            f"{BASE}/evidence/stock",
            json={
                "launch_id": LAUNCH,
                "outlet_id": f"outlet-a-{i:02d}",
                "quantity": 10,
                "status": "IN_STOCK",
                "evidence_type": "FIELD_VERIFIED",
                "actor_id": "field-contributor-1",
                "reason": "Fresh synthetic demo stock confirmation.",
            },
        )
        assert response.status_code == status.HTTP_201_CREATED

    readiness = client.get(f"{BASE}/launches/{LAUNCH}/readiness", params={"market_id": "market-a"})
    assert readiness.status_code == 200
    body = readiness.json()
    assert body["status"] == "READY"
    assert body["availability_percent"] == 76.7
    assert body["evidence_coverage_percent"] == 100.0

    release = client.post(
        f"{BASE}/launches/{LAUNCH}/markets/market-a/activation-release",
        json={
            "actor_id": "category-manager-1",
            "actor_role": "BRAND_MANAGER",
            "reason": "Demo manager approved after verified stock reached the configured threshold.",
        },
    )
    assert release.status_code == 200
    assert release.json()["activation_status"] == "RELEASED"
    audit = client.get(f"{BASE}/launches/{LAUNCH}/audit").json()
    assert any(event["event_type"] == "ACTIVATION_RELEASE_APPROVED" for event in audit["events"])


def test_non_manager_cannot_release_activation(client):
    response = client.post(
        f"{BASE}/launches/{LAUNCH}/markets/market-b/activation-release",
        json={"actor_id": "field-user", "actor_role": "FIELD_CONTRIBUTOR", "reason": "Try to release."},
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_demo_reset_restores_seed(client):
    reset = client.post(f"{BASE}/demo/reset")
    assert reset.status_code == 200
    readiness = client.get(f"{BASE}/launches/{LAUNCH}/readiness", params={"market_id": "market-a"})
    assert readiness.json()["status"] == "HOLD"
    assert readiness.json()["availability_percent"] == 36.7


def test_market_outlets_and_partner_intelligence_are_api_backed(client):
    outlets = client.get(f"{BASE}/launches/{LAUNCH}/markets/market-a/outlets")
    assert outlets.status_code == 200
    assert len(outlets.json()["outlets"]) == 30
    assert outlets.json()["outlets"][0]["state"] in {"IN_STOCK", "OUT_OF_STOCK", "UNKNOWN", "STALE"}

    partners = client.get(f"{BASE}/launches/{LAUNCH}/partners")
    assert partners.status_code == 200
    assert len(partners.json()["partners"]) == 3
    assert partners.json()["partners"][0]["data_label"].startswith("SYNTHETIC DEMO")


def test_retailer_can_submit_request_and_distributor_can_progress_it(client):
    created = client.post(
        f"{BASE}/retailer/requests",
        json={
            "launch_id": LAUNCH,
            "market_id": "market-a",
            "outlet_id": "outlet-a-27",
            "quantity": 6,
            "actor_id": "retailer-27",
        },
    )
    assert created.status_code == 201
    request_id = created.json()["id"]
    assert created.json()["status"] == "NEW"

    accepted = client.patch(
        f"{BASE}/retailer/requests/{request_id}/status",
        json={
            "status": "ACCEPTED",
            "actor_id": "distributor-1-user",
            "actor_role": "DISTRIBUTOR",
            "reason": "Stock and delivery capacity confirmed.",
        },
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "ACCEPTED"

    invalid = client.patch(
        f"{BASE}/retailer/requests/{request_id}/status",
        json={
            "status": "DELIVERED",
            "actor_id": "distributor-1-user",
            "actor_role": "DISTRIBUTOR",
            "reason": "Skip required fulfillment steps.",
        },
    )
    assert invalid.status_code == 409


def test_pooled_order_preview_uses_entered_cost_assumptions(client):
    result = client.post(
        f"{BASE}/demand/pool-preview",
        json={
            "launch_id": LAUNCH,
            "request_ids": ["req-a-001", "req-a-002", "req-a-003"],
            "individual_delivery_cost_per_drop": 2500,
            "pooled_route_total_cost": 5000,
        },
    )
    assert result.status_code == 200
    body = result.json()
    assert body["outlet_count"] == 3
    assert body["total_quantity"] == 13
    assert body["individual_total_cost"] == 7500
    assert body["estimated_saving"] == 2500
    assert body["estimated_saving_percent"] == 33.3
    assert "USER-ENTERED" in body["assumption_label"]
