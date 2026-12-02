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


def test_retailer_distributor_delivery_workflow_enforces_step_ownership(client):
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

    retailer_cannot_accept = client.patch(
        f"{BASE}/retailer/requests/{request_id}/status",
        json={
            "status": "ACCEPTED", "actor_id": "retailer-27", "actor_role": "RETAILER",
            "reason": "Retailer must not accept its own order.",
        },
    )
    assert retailer_cannot_accept.status_code == 403

    for next_status in ("ACCEPTED", "ALLOCATED", "DISPATCHED"):
        response = client.patch(
            f"{BASE}/retailer/requests/{request_id}/status",
            json={
                "status": next_status,
                "actor_id": "distributor-1-user",
                "actor_role": "DISTRIBUTOR",
                "reason": f"Distributor moved the order to {next_status}.",
            },
        )
        assert response.status_code == 200
        assert response.json()["status"] == next_status

    distributor_cannot_confirm_receipt = client.patch(
        f"{BASE}/retailer/requests/{request_id}/status",
        json={
            "status": "DELIVERED", "actor_id": "distributor-1-user", "actor_role": "DISTRIBUTOR",
            "reason": "Distributor cannot confirm retailer receipt.",
        },
    )
    assert distributor_cannot_confirm_receipt.status_code == 403

    received = client.patch(
        f"{BASE}/retailer/requests/{request_id}/status",
        json={
            "status": "DELIVERED", "actor_id": "retailer-27", "actor_role": "RETAILER",
            "reason": "Retailer confirmed the delivered cartons.",
        },
    )
    assert received.status_code == 200
    assert received.json()["status"] == "DELIVERED"

    audit = client.get(f"{BASE}/launches/{LAUNCH}/audit").json()["events"]
    order_events = [event for event in audit if event["object_id"] == request_id]
    assert [event["details"].get("to_status") for event in order_events if event["event_type"] == "REPLENISHMENT_STATUS_UPDATED"] == ["ACCEPTED", "ALLOCATED", "DISPATCHED", "DELIVERED"]


def test_allocation_cannot_exceed_distributor_outlet_capacity(client):

    def create_order(outlet_id):
        response = client.post(
            f"{BASE}/retailer/requests",
            json={"launch_id": LAUNCH, "market_id": "market-a", "outlet_id": outlet_id, "quantity": 5},
        )
        assert response.status_code == 201
        return response.json()["id"]

    first = create_order("outlet-a-27")
    second = create_order("outlet-a-28")
    first_request = client.app.state.repository.get_retailer_request(first)
    second_request = client.app.state.repository.get_retailer_request(second)
    assert first_request is not None and second_request is not None
    assert first_request.partner_id is not None
    assert first_request.partner_id == second_request.partner_id
    client.app.state.repository.distributors[first_request.partner_id].delivery_capacity_outlets = 1

    for order_id in (first, second):
        accepted = client.patch(
            f"{BASE}/retailer/requests/{order_id}/status",
            json={"status": "ACCEPTED", "actor_id": "dist-1", "actor_role": "DISTRIBUTOR", "reason": "Accepted for stock check."},
        )
        assert accepted.status_code == 200

    allocated = client.patch(
        f"{BASE}/retailer/requests/{first}/status",
        json={"status": "ALLOCATED", "actor_id": "dist-1", "actor_role": "DISTRIBUTOR", "reason": "Reserved available stock."},
    )
    assert allocated.status_code == 200

    over_allocation = client.patch(
        f"{BASE}/retailer/requests/{second}/status",
        json={"status": "ALLOCATED", "actor_id": "dist-1", "actor_role": "DISTRIBUTOR", "reason": "Attempt second reservation."},
    )
    assert over_allocation.status_code == 409
    assert "capacity" in over_allocation.json()["detail"]["message"].lower()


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
