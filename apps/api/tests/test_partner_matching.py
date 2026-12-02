from __future__ import annotations

BASE = "/api/v1"
LAUNCH = "demo-gino-launch"


def match(client, request_ids=None):
    return client.post(
        f"{BASE}/demand/partner-match",
        json={
            "launch_id": LAUNCH,
            "request_ids": request_ids or ["req-a-001", "req-a-002", "req-a-003"],
        },
    )


def test_matching_returns_candidates_and_explanations(client):
    response = match(client)
    assert response.status_code == 200
    body = response.json()
    assert body["market_id"] == "market-a"
    assert body["selected_outlet_count"] == 3
    assert body["requested_quantity_cartons"] == 13
    assert body["recommended_partner_id"] is not None
    assert len(body["candidates"]) == 3
    assert all(item["eligible"] for item in body["candidates"])
    assert all(item["reasons"] for item in body["candidates"])
    assert "units-per-carton conversion is configured" in body["stock_unit_note"]


def test_matching_rejects_requests_from_different_markets(client):
    response = match(client, ["req-a-001", "req-b-001"])
    assert response.status_code == 422


def test_matching_rejects_non_new_requests(client):
    response = match(client, ["req-b-001"])
    assert response.status_code == 409


def test_new_retailer_request_is_auto_matched_and_audited(client):
    response = client.post(
        f"{BASE}/retailer/requests",
        json={
            "launch_id": LAUNCH,
            "market_id": "market-a",
            "outlet_id": "outlet-a-29",
            "quantity": 4,
            "actor_id": "new-retailer",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["partner_name"] is not None
    events = client.get(f"{BASE}/launches/{LAUNCH}/audit").json()["events"]
    assert any(
        event["event_type"] == "DISTRIBUTOR_AUTO_MATCHED"
        and event["object_id"] == body["id"]
        for event in events
    )


def test_manager_can_assign_selected_requests_and_assignment_is_audited(client):
    response = client.post(
        f"{BASE}/demand/partner-assignment",
        json={
            "launch_id": LAUNCH,
            "request_ids": ["req-a-001", "req-a-002"],
            "partner_id": "distributor-regional-1",
            "actor_id": "manager-1",
            "actor_role": "RTM_MANAGER",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["assignment_status"] == "ASSIGNED"
    assert body["assigned_request_ids"] == ["req-a-001", "req-a-002"]
    assert client.app.state.repository.get_launch(LAUNCH).distributor_by_market["market-a"] == "distributor-regional-1"
    requests = client.get(f"{BASE}/retailer/requests", params={"launch_id": LAUNCH}).json()["requests"]
    by_id = {item["id"]: item for item in requests}
    assert by_id["req-a-001"]["partner_name"] == body["partner_name"]
    assert by_id["req-a-002"]["partner_name"] == body["partner_name"]
    events = client.get(f"{BASE}/launches/{LAUNCH}/audit").json()["events"]
    assert sum(event["event_type"] == "DISTRIBUTOR_MATCH_ASSIGNED" for event in events) == 2


def test_assignment_rejects_partner_without_enough_capacity(client):
    client.app.state.repository.distributors["distributor-local-1"].delivery_capacity_outlets = 1
    response = client.post(
        f"{BASE}/demand/partner-assignment",
        json={
            "launch_id": LAUNCH,
            "request_ids": ["req-a-001", "req-a-002", "req-a-003"],
            "partner_id": "distributor-local-1",
            "actor_id": "manager-1",
            "actor_role": "RTM_MANAGER",
        },
    )
    assert response.status_code == 409


def test_matching_subtracts_active_allocations_from_partner_capacity(client):
    repository = client.app.state.repository
    first = repository.get_retailer_request("req-a-001")
    assert first is not None
    first.partner_id = "distributor-local-1"
    first.status = "ALLOCATED"
    repository.distributors["distributor-local-1"].delivery_capacity_outlets = 1

    response = match(client, ["req-a-002"])
    assert response.status_code == 200
    local = next(
        item for item in response.json()["candidates"]
        if item["partner_id"] == "distributor-local-1"
    )
    assert local["reserved_delivery_outlets"] == 1
    assert local["remaining_delivery_capacity_outlets"] == 0
    assert local["capacity_sufficient"] is False
    assert local["eligible"] is False


def test_matching_subtracts_active_allocations_from_partner_capacity(client):
    repository = client.app.state.repository
    first = repository.get_retailer_request("req-a-001")
    assert first is not None
    first.partner_id = "distributor-local-1"
    first.status = "ALLOCATED"
    repository.distributors["distributor-local-1"].delivery_capacity_outlets = 1

    response = match(client, ["req-a-002"])
    assert response.status_code == 200
    local = next(
        item for item in response.json()["candidates"]
        if item["partner_id"] == "distributor-local-1"
    )
    assert local["reserved_delivery_outlets"] == 1
    assert local["remaining_delivery_capacity_outlets"] == 0
    assert local["capacity_sufficient"] is False
    assert local["eligible"] is False


def test_assignment_rejects_non_manager_role(client):
    response = client.post(
        f"{BASE}/demand/partner-assignment",
        json={
            "launch_id": LAUNCH,
            "request_ids": ["req-a-001"],
            "partner_id": "distributor-regional-1",
            "actor_id": "retailer-1",
            "actor_role": "RETAILER",
        },
    )
    assert response.status_code == 422