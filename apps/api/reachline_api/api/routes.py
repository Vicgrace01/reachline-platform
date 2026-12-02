from __future__ import annotations

from dataclasses import asdict
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request

from reachline_api.api.schemas import (
    ActivationReleaseRequest,
    PartnerAssignmentRequest,
    PartnerMatchRequest,
    PhotoEvidenceCreate,
    PhotoEvidenceReview,
    PoolPreviewRequest,
    RetailerRequestCreate,
    RetailerRequestStatusUpdate,
    StockEvidenceCreate,
)
from reachline_api.domain.models import AuditEvent, EvidenceType, RetailerRequest, SourceKind, StockObservation, StockStatus, utc_now
from reachline_api.domain.photo_evidence import PhotoEvidence
from reachline_api.services.demo_seed import build_demo_seed
from reachline_api.services.launch_service import LaunchService, _readiness_dict
from reachline_api.services.partner_matching import PartnerMatchingService

router = APIRouter()


def service(request: Request) -> LaunchService:
    return LaunchService(request.app.state.repository)


def serialize_request(item: RetailerRequest, outlets: dict[str, object], partners: dict[str, object]) -> dict:
    outlet = outlets.get(item.outlet_id)
    partner = partners.get(item.partner_id) if item.partner_id else None
    return {
        **asdict(item),
        "created_at": item.created_at.isoformat(),
        "outlet_name": getattr(outlet, "name", item.outlet_id),
        "partner_name": getattr(partner, "name", None),
        "source_kind": item.source_kind.value,
        "data_label": "SYNTHETIC DEMO — SIMULATED RETAILER REQUEST",
    }


@router.get("/health")
def health(request: Request) -> dict:
    return {"status": "ok", "service": "reachline-api", "demo_mode": True}


@router.get("/launches/{launch_id}/workspace")
def get_workspace(launch_id: str, request: Request) -> dict:
    return service(request).workspace(launch_id)


@router.get("/launches/{launch_id}/readiness")
def get_readiness(launch_id: str, market_id: str, request: Request) -> dict:
    result = service(request).readiness(launch_id, market_id)
    return _readiness_dict(result, include_outlet_evidence=True)


@router.get("/launches/{launch_id}/markets/{market_id}/outlets")
def get_market_outlets(launch_id: str, market_id: str, request: Request) -> dict:
    svc = service(request)
    launch = svc.require_launch(launch_id)
    repo = request.app.state.repository
    market = repo.get_market(market_id)
    if market is None or market_id not in launch.market_ids:
        raise HTTPException(status_code=404, detail="Market not found in this Coverage Mission.")
    readiness = svc.readiness(launch_id, market_id)
    evidence_by_id = {item.outlet_id: item for item in readiness.evidence}
    rows = []
    for outlet in repo.outlets_for_market(market_id):
        evidence = evidence_by_id.get(outlet.id)
        rows.append({
            "id": outlet.id, "name": outlet.name, "market_id": outlet.market_id,
            "channel": outlet.channel, "latitude": outlet.latitude, "longitude": outlet.longitude,
            "synthetic": outlet.synthetic, "priority_tier": outlet.priority_tier,
            "state": evidence.state if evidence else "UNKNOWN",
            "observed_at": evidence.observed_at.isoformat() if evidence and evidence.observed_at else None,
            "evidence_type": evidence.evidence_type.value if evidence and evidence.evidence_type else None,
            "quantity": evidence.quantity if evidence else None,
            "reason": evidence.reason if evidence else "No stock observation has been recorded.",
        })
    return {"launch_id": launch_id, "market": asdict(market), "outlets": rows, "data_label": launch.demo_label}


@router.get("/launches/{launch_id}/partners")
def get_partners(launch_id: str, request: Request) -> dict:
    svc = service(request)
    launch = svc.require_launch(launch_id)
    repo = request.app.state.repository
    rows = []
    for market_id in launch.market_ids:
        partner = repo.get_distributor_for_market(launch, market_id)
        market = repo.get_market(market_id)
        if not partner:
            continue
        orders = [item for item in repo.list_retailer_requests(launch_id) if item.partner_id == partner.id]
        accepted = sum(item.status in {"ACCEPTED", "ALLOCATED", "DISPATCHED", "DELIVERED"} for item in orders)
        delivered = sum(item.status == "DELIVERED" for item in orders)
        rejected = sum(item.status == "REJECTED" for item in orders)
        rows.append({
            **asdict(partner), "market_name": market.name if market else market_id,
            "assigned_requests": len(orders), "accepted_requests": accepted,
            "delivered_requests": delivered, "rejected_requests": rejected,
            "acceptance_rate_percent": round(accepted / len(orders) * 100, 1) if orders else None,
            "delivery_completion_rate_percent": round(delivered / accepted * 100, 1) if accepted else None,
            "data_label": "SYNTHETIC DEMO — PARTNER CAPACITY AND REQUEST HISTORY",
        })
    return {"launch_id": launch_id, "partners": rows, "data_label": launch.demo_label}



@router.post("/demand/partner-match")
def match_demand_to_partners(payload: PartnerMatchRequest, request: Request) -> dict:
    return PartnerMatchingService(request.app.state.repository).match(
        payload.launch_id,
        payload.request_ids,
    )


@router.post("/demand/partner-assignment")
def assign_demand_to_partner(payload: PartnerAssignmentRequest, request: Request) -> dict:
    repo = request.app.state.repository
    result = PartnerMatchingService(repo).match(payload.launch_id, payload.request_ids)
    selected = next(
        (item for item in result["candidates"] if item["partner_id"] == payload.partner_id),
        None,
    )
    if selected is None:
        raise HTTPException(status_code=404, detail="Partner is not configured for this market and mission SKU.")
    if not selected["eligible"]:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "Partner does not meet the current stock and delivery-capacity gates.",
                "reasons": selected["reasons"],
            },
        )

    # Keep the mission's active market distributor aligned with the manager's
    # latest assignment. Existing unselected requests retain their own partner.
    launch = repo.get_launch(payload.launch_id)
    if launch is not None:
        launch.distributor_by_market[result["market_id"]] = payload.partner_id

    changed: list[str] = []
    for request_id in result["request_ids"]:
        order = repo.get_retailer_request(request_id)
        if order is None:
            raise HTTPException(status_code=404, detail="A selected request no longer exists.")
        previous_partner_id = order.partner_id
        order.partner_id = payload.partner_id
        changed.append(order.id)
        repo.add_audit_event(AuditEvent(
            id=f"audit-{uuid4().hex[:12]}",
            event_type="DISTRIBUTOR_MATCH_ASSIGNED",
            object_type="RETAILER_REQUEST",
            object_id=order.id,
            actor_id=payload.actor_id,
            actor_role=payload.actor_role,
            occurred_at=utc_now(),
            reason=f"Manager assigned {selected['name']} after reviewing the partner match.",
            details={
                "launch_id": payload.launch_id,
                "market_id": result["market_id"],
                "partner_id": payload.partner_id,
                "previous_partner_id": previous_partner_id,
                "match_rank": selected["rank"],
                "match_reasons": selected["reasons"],
                "source_kind": SourceKind.SYNTHETIC_DEMO.value,
            },
        ))

    return {
        "launch_id": payload.launch_id,
        "market_id": result["market_id"],
        "partner_id": payload.partner_id,
        "partner_name": selected["name"],
        "assigned_request_ids": changed,
        "assigned_outlet_count": result["selected_outlet_count"],
        "assignment_status": "ASSIGNED",
        "data_label": "SYNTHETIC DEMO â€” MANAGER-RECORDED PARTNER ASSIGNMENT",
    }

@router.get("/launches/{launch_id}/markets/{market_id}/next-wave")
def get_next_wave(launch_id: str, market_id: str, request: Request) -> dict:
    return service(request).next_wave(launch_id, market_id)


@router.post("/evidence/stock", status_code=201)
def add_stock_evidence(payload: StockEvidenceCreate, request: Request) -> dict:
    return service(request).add_stock_observation(
        launch_id=payload.launch_id, outlet_id=payload.outlet_id, quantity=payload.quantity,
        status_value=payload.status, evidence_type=payload.evidence_type,
        observed_at=payload.observed_at, actor_id=payload.actor_id, reason=payload.reason,
    )


@router.post("/launches/{launch_id}/markets/{market_id}/activation-release")
def release_activation(launch_id: str, market_id: str, payload: ActivationReleaseRequest, request: Request) -> dict:
    return service(request).release_activation(
        launch_id=launch_id, market_id=market_id, actor_id=payload.actor_id,
        actor_role=payload.actor_role, reason=payload.reason,
    )


@router.get("/retailer/requests")
def list_retailer_requests(launch_id: str, request: Request, market_id: str | None = None) -> dict:
    svc = service(request)
    svc.require_launch(launch_id)
    repo = request.app.state.repository
    rows = repo.list_retailer_requests(launch_id)
    if market_id:
        rows = [item for item in rows if item.market_id == market_id]
    return {
        "launch_id": launch_id,
        "requests": [serialize_request(item, repo.outlets, repo.distributors) for item in rows],
        "data_label": "SYNTHETIC DEMO — SIMULATED RETAILER REQUESTS",
    }


@router.post("/retailer/requests", status_code=201)
def create_retailer_request(payload: RetailerRequestCreate, request: Request) -> dict:
    svc = service(request)
    launch = svc.require_launch(payload.launch_id)
    repo = request.app.state.repository
    outlet = repo.outlets.get(payload.outlet_id)
    if outlet is None or outlet.market_id != payload.market_id:
        raise HTTPException(status_code=404, detail="Outlet was not found in the selected market.")
    if payload.market_id not in launch.market_ids or payload.outlet_id not in launch.target_outlet_ids_by_market.get(payload.market_id, []):
        raise HTTPException(status_code=422, detail="Outlet is not in the active Coverage Mission.")

    item = RetailerRequest(
        id=f"req-{uuid4().hex[:10]}", launch_id=payload.launch_id, market_id=payload.market_id,
        outlet_id=payload.outlet_id, sku_id=launch.sku_id, quantity=payload.quantity,
        status="NEW", created_at=utc_now(), partner_id=None,
        requested_window=payload.requested_window, note=payload.note, actor_id=payload.actor_id,
    )
    repo.add_retailer_request(item)
    match_result = PartnerMatchingService(repo).match(payload.launch_id, [item.id])
    recommended_id = match_result["recommended_partner_id"]
    matched_partner = repo.distributors.get(recommended_id) if recommended_id else None
    if matched_partner is not None:
        item.partner_id = matched_partner.id

    repo.add_audit_event(AuditEvent(
        id=f"audit-{uuid4().hex[:10]}", event_type="REPLENISHMENT_REQUEST_CREATED",
        object_type="RETAILER_REQUEST", object_id=item.id, actor_id=payload.actor_id,
        actor_role="RETAILER", occurred_at=utc_now(), reason="Retailer submitted a replenishment request.",
        details={"launch_id": payload.launch_id, "market_id": payload.market_id, "outlet_id": payload.outlet_id, "quantity": payload.quantity, "source_kind": SourceKind.SYNTHETIC_DEMO.value},
    ))
    if matched_partner is not None:
        matched = next(candidate for candidate in match_result["candidates"] if candidate["partner_id"] == matched_partner.id)
        repo.add_audit_event(AuditEvent(
            id=f"audit-{uuid4().hex[:10]}",
            event_type="DISTRIBUTOR_AUTO_MATCHED",
            object_type="RETAILER_REQUEST",
            object_id=item.id,
            actor_id="reachline-matching-engine",
            actor_role="SYSTEM",
            occurred_at=utc_now(),
            reason=f"Request was matched to {matched_partner.name} using market, SKU, stock and capacity gates.",
            details={
                "launch_id": payload.launch_id,
                "market_id": payload.market_id,
                "partner_id": matched_partner.id,
                "match_rank": matched["rank"],
                "match_reasons": matched["reasons"],
                "source_kind": SourceKind.SYNTHETIC_DEMO.value,
            },
        ))
    return serialize_request(item, repo.outlets, repo.distributors)

@router.patch("/retailer/requests/{request_id}/status")
def update_retailer_request_status(request_id: str, payload: RetailerRequestStatusUpdate, request: Request) -> dict:
    repo = request.app.state.repository
    item = repo.get_retailer_request(request_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Replenishment request not found.")
    transitions = {
        "NEW": {"ACCEPTED", "REJECTED"},
        "ACCEPTED": {"ALLOCATED", "REJECTED"},
        "ALLOCATED": {"DISPATCHED"},
        "DISPATCHED": {"DELIVERED"},
    }
    if payload.status not in transitions.get(item.status, set()):
        raise HTTPException(status_code=409, detail=f"Cannot move request from {item.status} to {payload.status}.")

    # Workflow ownership: distributor handles fulfilment; the retailer confirms receipt.
    # This validates the submitted role for process correctness, not authenticated identity.
    role_for_transition = {
        ("NEW", "ACCEPTED"): {"DISTRIBUTOR"},
        ("NEW", "REJECTED"): {"DISTRIBUTOR"},
        ("ACCEPTED", "ALLOCATED"): {"DISTRIBUTOR"},
        ("ACCEPTED", "REJECTED"): {"DISTRIBUTOR"},
        ("ALLOCATED", "DISPATCHED"): {"DISTRIBUTOR"},
        ("DISPATCHED", "DELIVERED"): {"RETAILER"},
    }
    allowed_roles = role_for_transition.get((item.status, payload.status), set())
    if payload.actor_role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail=f"{payload.actor_role} cannot perform {payload.status} from {item.status}; expected {', '.join(sorted(allowed_roles)) or 'no role'}.",
        )

    # Check allocated outlet capacity before moving the order into fulfilment.
    # Inventory is not deducted because the current demo model mixes order cartons
    # with partner stock quantities and has no shared unit-of-measure contract yet.
    if payload.status == "ALLOCATED":
        partner = repo.distributors.get(item.partner_id) if item.partner_id else None
        if partner is None:
            raise HTTPException(status_code=409, detail="No eligible distributor is assigned to this request.")
        active_orders = [
            order for order in repo.list_retailer_requests(item.launch_id)
            if order.id != item.id
            and order.partner_id == item.partner_id
            and order.status in {"ALLOCATED", "DISPATCHED"}
        ]
        reserved_outlets = {order.outlet_id for order in active_orders}
        if item.outlet_id not in reserved_outlets and len(reserved_outlets) + 1 > partner.delivery_capacity_outlets:
            raise HTTPException(
                status_code=409,
                detail={
                    "message": "Distributor delivery capacity is fully allocated.",
                    "available_outlet_slots": max(0, partner.delivery_capacity_outlets - len(reserved_outlets)),
                },
            )

    if payload.status == "ALLOCATED":
        partner = repo.distributors.get(item.partner_id) if item.partner_id else None
        if partner is None:
            raise HTTPException(
                status_code=409,
                detail="A replenishment request must have an eligible distributor assigned before stock allocation.",
            )
        if partner.market_id != item.market_id or partner.sku_id != item.sku_id:
            raise HTTPException(
                status_code=409,
                detail="The assigned distributor does not serve this request's market and SKU.",
            )

        active_allocations = [
            order for order in repo.list_retailer_requests(item.launch_id)
            if order.id != item.id
            and order.partner_id == partner.id
            and order.status in {"ALLOCATED", "DISPATCHED"}
        ]
        active_outlet_ids = {order.outlet_id for order in active_allocations}
        occupied_outlet_ids = set(active_outlet_ids)
        occupied_outlet_ids.add(item.outlet_id)
        if len(occupied_outlet_ids) > partner.delivery_capacity_outlets:
            raise HTTPException(
                status_code=409,
                detail={
                    "message": "Distributor delivery capacity would be exceeded.",
                    "partner_id": partner.id,
                    "capacity_outlets": partner.delivery_capacity_outlets,
                    "active_allocated_outlets": len(active_outlet_ids),
                    "outlets_after_this_allocation": len(occupied_outlet_ids),
                },
            )

    previous = item.status
    previous = item.status
    item.status = payload.status
    repo.add_audit_event(AuditEvent(
        id=f"audit-{uuid4().hex[:10]}", event_type="REPLENISHMENT_STATUS_UPDATED",
        object_type="RETAILER_REQUEST", object_id=item.id, actor_id=payload.actor_id,
        actor_role=payload.actor_role, occurred_at=utc_now(), reason=payload.reason,
        details={"launch_id": item.launch_id, "market_id": item.market_id, "from_status": previous, "to_status": item.status, "quantity": item.quantity},
    ))
    return serialize_request(item, repo.outlets, repo.distributors)


@router.post("/demand/pool-preview")
def pool_demand_preview(payload: PoolPreviewRequest, request: Request) -> dict:
    service(request).require_launch(payload.launch_id)
    repo = request.app.state.repository
    unique_ids = list(dict.fromkeys(payload.request_ids))
    if len(unique_ids) < 2:
        raise HTTPException(status_code=422, detail="Select at least two distinct replenishment requests.")
    selected = [repo.get_retailer_request(item_id) for item_id in unique_ids]
    if any(item is None for item in selected):
        raise HTTPException(status_code=404, detail="One or more replenishment requests were not found.")
    items = [item for item in selected if item is not None]
    if any(item.launch_id != payload.launch_id or item.status != "NEW" for item in items):
        raise HTTPException(status_code=409, detail="Only new requests from this Coverage Mission can be pooled.")
    if len({item.market_id for item in items}) != 1 or len({item.sku_id for item in items}) != 1:
        raise HTTPException(status_code=422, detail="Pooled requests must share a market and SKU.")
    order_count = len(items)
    total_units = sum(item.quantity for item in items)
    individual_total = round(payload.individual_delivery_cost_per_drop * order_count, 2)
    pooled_total = round(payload.pooled_route_total_cost, 2)
    saving = round(individual_total - pooled_total, 2)
    saving_percent = round(saving / individual_total * 100, 1) if individual_total > 0 else None
    return {
        "launch_id": payload.launch_id, "market_id": items[0].market_id, "sku_id": items[0].sku_id,
        "request_ids": unique_ids, "outlet_count": order_count, "total_quantity": total_units,
        "individual_drops": order_count, "pooled_drops": 1,
        "individual_delivery_cost_per_drop": payload.individual_delivery_cost_per_drop,
        "individual_total_cost": individual_total, "pooled_route_total_cost": pooled_total,
        "estimated_saving": saving, "estimated_saving_percent": saving_percent,
        "cost_per_outlet_pooled": round(pooled_total / order_count, 2),
        "assumption_label": "USER-ENTERED COST ASSUMPTIONS — NOT A SUPPLIER QUOTE",
        "data_label": "SYNTHETIC DEMO — DEMAND AND REQUEST RECORDS",
    }



@router.get("/evidence/photos")
def list_photo_evidence(launch_id: str, request: Request) -> dict:
    svc = service(request)
    svc.require_launch(launch_id)
    repo = request.app.state.repository
    rows = []
    for item in repo.list_photo_evidence(launch_id):
        outlet = repo.outlets.get(item.outlet_id)
        rows.append({
            "id": item.id,
            "launch_id": item.launch_id,
            "market_id": item.market_id,
            "outlet_id": item.outlet_id,
            "retailer_request_id": item.retailer_request_id,
            "outlet_name": getattr(outlet, "name", item.outlet_id),
            "sku_id": item.sku_id,
            "actor_id": item.actor_id,
            "submitted_at": item.submitted_at.isoformat(),
            "image_data_url": item.image_data_url,
            "status": item.status,
            "reviewed_at": item.reviewed_at.isoformat() if item.reviewed_at else None,
            "reviewed_by": item.reviewed_by,
            "review_reason": item.review_reason,
            "stock_observation_id": item.stock_observation_id,
            "data_label": "JUDGE-SUBMITTED DEMO PHOTO â€” NOT GBFOODS PILOT DATA",
        })
    return {"launch_id": launch_id, "items": rows, "data_label": "SHARED IN-MEMORY JUDGE DEMO"}


@router.post("/evidence/photos", status_code=201)
def submit_photo_evidence(payload: PhotoEvidenceCreate, request: Request) -> dict:
    svc = service(request)
    launch = svc.require_launch(payload.launch_id)
    repo = request.app.state.repository
    outlet = repo.outlets.get(payload.outlet_id)
    if outlet is None or outlet.market_id not in launch.market_ids:
        raise HTTPException(status_code=404, detail="Outlet is not part of this Coverage Mission.")
    if payload.outlet_id not in launch.target_outlet_ids_by_market.get(outlet.market_id, []):
        raise HTTPException(status_code=422, detail="Outlet is not a target outlet for this Coverage Mission.")

    if payload.retailer_request_id:
        linked_request = repo.get_retailer_request(payload.retailer_request_id)
        if linked_request is None:
            raise HTTPException(status_code=404, detail="Linked retailer order was not found.")
        if linked_request.launch_id != launch.id or linked_request.outlet_id != outlet.id or linked_request.sku_id != launch.sku_id:
            raise HTTPException(status_code=422, detail="The linked order does not match this outlet and SKU.")
        if linked_request.status != "DELIVERED":
            raise HTTPException(status_code=409, detail="Shelf evidence can only be attached to an order confirmed as DELIVERED.")
    item = PhotoEvidence(
        id=f"photo-{uuid4().hex[:12]}",
        launch_id=launch.id,
        market_id=outlet.market_id,
        outlet_id=outlet.id,
        sku_id=launch.sku_id,
        actor_id=payload.actor_id,
        submitted_at=utc_now(),
        image_data_url=payload.image_data_url,
        retailer_request_id=payload.retailer_request_id,
    )
    repo.add_photo_evidence(item)
    repo.add_audit_event(AuditEvent(
        id=f"audit-{uuid4().hex[:12]}",
        event_type="PHOTO_EVIDENCE_SUBMITTED",
        object_type="OUTLET_PHOTO_EVIDENCE",
        object_id=item.id,
        actor_id=payload.actor_id,
        actor_role="FIELD_CONTRIBUTOR",
        occurred_at=utc_now(),
        reason="A judge submitted a product / shelf photo for human review.",
        details={"launch_id": launch.id, "market_id": outlet.market_id, "outlet_id": outlet.id, "sku_id": launch.sku_id, "retailer_request_id": payload.retailer_request_id, "source_kind": SourceKind.CUSTOMER_PROVIDED.value},
    ))
    return {"id": item.id, "outlet_id": item.outlet_id, "retailer_request_id": item.retailer_request_id, "status": item.status, "submitted_at": item.submitted_at.isoformat(), "data_label": "JUDGE-SUBMITTED DEMO PHOTO"}


@router.patch("/evidence/photos/{evidence_id}/review")
def review_photo_evidence(evidence_id: str, payload: PhotoEvidenceReview, request: Request) -> dict:
    repo = request.app.state.repository
    item = repo.get_photo_evidence(evidence_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Photo evidence was not found.")
    if payload.actor_role not in {"RTM_MANAGER", "BRAND_MANAGER", "ADMIN"}:
        raise HTTPException(status_code=403, detail="Only a manufacturer manager can review photo evidence.")
    if item.status != "PENDING_REVIEW":
        raise HTTPException(status_code=409, detail="This photo has already been reviewed.")

    observation_id = None
    if payload.decision == "APPROVE":
        observation = StockObservation(
            id=f"stock-photo-{uuid4().hex[:10]}",
            outlet_id=item.outlet_id,
            market_id=item.market_id,
            sku_id=item.sku_id,
            quantity=payload.quantity,
            status=payload.stock_status,
            observed_at=item.submitted_at,
            evidence_type=EvidenceType.FIELD_VERIFIED,
            source_kind=SourceKind.CUSTOMER_PROVIDED,
            source_label="JUDGE PHOTO â€” VISUALLY REVIEWED BY MANAGER",
            confidence=0.9,
        )
        repo.add_observation(observation)
        observation_id = observation.id
        item.status = "APPROVED"
        item.stock_observation_id = observation.id
    else:
        item.status = "REJECTED"

    item.reviewed_at = utc_now()
    item.reviewed_by = payload.actor_id
    item.review_reason = payload.reason
    repo.add_audit_event(AuditEvent(
        id=f"audit-{uuid4().hex[:12]}",
        event_type="PHOTO_EVIDENCE_" + item.status,
        object_type="OUTLET_PHOTO_EVIDENCE",
        object_id=item.id,
        actor_id=payload.actor_id,
        actor_role=payload.actor_role,
        occurred_at=item.reviewed_at,
        reason=payload.reason,
        details={"launch_id": item.launch_id, "market_id": item.market_id, "outlet_id": item.outlet_id, "stock_observation_id": observation_id},
    ))
    readiness_status = service(request).readiness(item.launch_id, item.market_id).status.value if observation_id else None
    return {
        "id": item.id,
        "status": item.status,
        "reviewed_at": item.reviewed_at.isoformat(),
        "reviewed_by": item.reviewed_by,
        "stock_observation_id": observation_id,
        "readiness_status": readiness_status,
        "data_label": "HUMAN-REVIEWED JUDGE DEMO EVIDENCE",
    }

@router.post("/demo/reset")
def reset_demo(request: Request) -> dict:
    request.app.state.repository.reset(build_demo_seed())
    return {"status": "reset", "launch_id": "demo-gino-launch", "data_label": "SYNTHETIC DEMO — SIMULATED OPERATING RECORDS"}


@router.get("/launches/{launch_id}/audit")
def get_audit(launch_id: str, request: Request) -> dict:
    launch = service(request).require_launch(launch_id)
    events = request.app.state.repository.list_audit_events()
    filtered = [
        {
            "id": event.id, "event_type": event.event_type, "object_type": event.object_type,
            "object_id": event.object_id, "actor_id": event.actor_id, "actor_role": event.actor_role,
            "occurred_at": event.occurred_at.isoformat(), "reason": event.reason, "details": event.details,
        }
        for event in events
        if event.object_id == launch.id or event.details.get("launch_id") == launch.id or event.object_id.startswith(f"{launch.id}:")
    ]
    return {"launch_id": launch_id, "events": filtered, "data_label": launch.demo_label}
