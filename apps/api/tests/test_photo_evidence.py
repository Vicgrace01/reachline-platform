from fastapi import status


BASE = "/api/v1"
LAUNCH = "demo-gino-launch"
IMAGE = "data:image/jpeg;base64," + ("A" * 120)


def _submit_photo(client, outlet_id="outlet-a-24"):
    return client.post(
        f"{BASE}/evidence/photos",
        json={
            "launch_id": LAUNCH,
            "outlet_id": outlet_id,
            "actor_id": "judge-field-contributor",
            "image_data_url": IMAGE,
        },
    )


def test_photo_submission_is_visible_in_shared_review_queue(client):
    submitted = _submit_photo(client)
    assert submitted.status_code == status.HTTP_201_CREATED
    body = submitted.json()
    assert body["status"] == "PENDING_REVIEW"

    queue = client.get(f"{BASE}/evidence/photos", params={"launch_id": LAUNCH})
    assert queue.status_code == status.HTTP_200_OK
    assert queue.json()["items"][0]["id"] == body["id"]
    assert queue.json()["items"][0]["image_data_url"] == IMAGE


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
