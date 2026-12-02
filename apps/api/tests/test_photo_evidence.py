from fastapi import status


BASE = "/api/v1"
LAUNCH = "demo-gino-launch"
IMAGE = "data:image/jpeg;base64," + ("A" * 120)


def _create_request(client):
    response = client.post(
        f"{BASE}/retailer/requests",
        json={
            "launch_id": LAUNCH,
            "market_id": "market-a",
            "outlet_id": "outlet-a-24",
            "quantity": 5,
            "actor_id": "demo-retailer",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    return response.json()["id"]


def _deliver_request(client, request_id):
    for next_status in ("ACCEPTED", "ALLOCATED", "DISPATCHED", "DELIVERED"):
        actor_role = "RETAILER" if next_status == "DELIVERED" else "DISTRIBUTOR"
        actor_id = "demo-retailer" if actor_role == "RETAILER" else "demo-distributor"
        response = client.patch(
            f"{BASE}/retailer/requests/{request_id}/status",
            json={
                "status": next_status,
                "actor_id": actor_id,
                "actor_role": actor_role,
                "reason": f"Demo order moved to {next_status}.",
            },
        )
        assert response.status_code == status.HTTP_200_OK


def _submit_photo(client, outlet_id="outlet-a-24", retailer_request_id=None):
    payload = {
        "launch_id": LAUNCH,
        "outlet_id": outlet_id,
        "actor_id": "judge-field-contributor",
        "image_data_url": IMAGE,
    }
    if retailer_request_id:
        payload["retailer_request_id"] = retailer_request_id
    return client.post(f"{BASE}/evidence/photos", json=payload)


def test_photo_submission_is_visible_in_shared_review_queue(client):
    submitted = _submit_photo(client)
    assert submitted.status_code == status.HTTP_201_CREATED
    body = submitted.json()
    assert body["status"] == "PENDING_REVIEW"

    queue = client.get(f"{BASE}/evidence/photos", params={"launch_id": LAUNCH})
    assert queue.status_code == status.HTTP_200_OK
    assert queue.json()["items"][0]["id"] == body["id"]
    assert queue.json()["items"][0]["image_data_url"] == IMAGE


def test_retailer_photo_must_reference_a_delivered_order(client):
    request_id = _create_request(client)
    response = _submit_photo(client, retailer_request_id=request_id)
    assert response.status_code == status.HTTP_409_CONFLICT
    assert "DELIVERED" in response.json()["detail"]


def test_retailer_photo_is_linked_to_the_delivered_order(client):
    request_id = _create_request(client)
    _deliver_request(client, request_id)

    submitted = _submit_photo(client, retailer_request_id=request_id)
    assert submitted.status_code == status.HTTP_201_CREATED
    assert submitted.json()["retailer_request_id"] == request_id

    queue = client.get(f"{BASE}/evidence/photos", params={"launch_id": LAUNCH}).json()
    assert queue["items"][0]["retailer_request_id"] == request_id


def test_manager_approval_turns_photo_into_fresh_stock_observation(client):
    submitted = _submit_photo(client)
    evidence_id = submitted.json()["id"]

    review = client.patch(
        f"{BASE}/evidence/photos/{evidence_id}/review",
        json={
            "decision": "APPROVE",
            "actor_id": "judge-manufacturer",
            "actor_role": "RTM_MANAGER",
            "reason": "Reviewed the judge-submitted shelf image.",
            "stock_status": "IN_STOCK",
            "quantity": 1,
        },
    )
    assert review.status_code == status.HTTP_200_OK
    assert review.json()["status"] == "APPROVED"
    assert review.json()["stock_observation_id"]
    assert review.json()["readiness_status"] in {"HOLD", "CONDITIONAL", "READY"}

    readiness = client.get(
        f"{BASE}/launches/{LAUNCH}/readiness", params={"market_id": "market-a"}
    ).json()
    assert readiness["verified_in_stock_count"] == 12
    assert readiness["evidence_coverage_percent"] == 100.0

    queue = client.get(f"{BASE}/evidence/photos", params={"launch_id": LAUNCH}).json()
    assert queue["items"][0]["status"] == "APPROVED"

    audit = client.get(f"{BASE}/launches/{LAUNCH}/audit").json()
    assert any(event["event_type"] == "PHOTO_EVIDENCE_APPROVED" for event in audit["events"])


def test_non_manager_cannot_review_photo_evidence(client):
    submitted = _submit_photo(client)
    evidence_id = submitted.json()["id"]
    response = client.patch(
        f"{BASE}/evidence/photos/{evidence_id}/review",
        json={
            "decision": "APPROVE",
            "actor_id": "judge-field",
            "actor_role": "FIELD_CONTRIBUTOR",
            "reason": "Attempted field self-approval.",
            "stock_status": "IN_STOCK",
            "quantity": 1,
        },
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN
