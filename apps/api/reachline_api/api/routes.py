from __future__ import annotations

from dataclasses import asdict
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request

from reachline_api.api.schemas import (
    ActivationReleaseRequest,
    PoolPreviewRequest,
    RetailerRequestCreate,
    RetailerRequestStatusUpdate,
    StockEvidenceCreate,
)
from reachline_api.domain.models import AuditEvent, RetailerRequest, SourceKind, utc_now
from reachline_api.services.demo_seed import build_demo_seed
from reachline_api.services.launch_service import LaunchService, _readiness_dict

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
    partner = repo.get_distributor_for_market(launch, payload.market_id)
    item = RetailerRequest(
        id=f"req-{uuid4().hex[:10]}", launch_id=payload.launch_id, market_id=payload.market_id,
        outlet_id=payload.outlet_id, sku_id=launch.sku_id, quantity=payload.quantity,
        status="NEW", created_at=utc_now(), partner_id=partner.id if partner else None,
        requested_window=payload.requested_window, note=payload.note, actor_id=payload.actor_id,
    )
    repo.add_retailer_request(item)
    repo.add_audit_event(AuditEvent(
        id=f"audit-{uuid4().hex[:10]}", event_type="REPLENISHMENT_REQUEST_CREATED",
        object_type="RETAILER_REQUEST", object_id=item.id, actor_id=payload.actor_id,
        actor_role="RETAILER", occurred_at=utc_now(), reason="Retailer submitted a replenishment request.",
        details={"launch_id": payload.launch_id, "market_id": payload.market_id, "outlet_id": payload.outlet_id, "quantity": payload.quantity, "source_kind": SourceKind.SYNTHETIC_DEMO.value},
    ))
    return serialize_request(item, repo.outlets, repo.distributors)


@router.patch("/retailer/requests/{request_id}/status")
def update_retailer_request_status(request_id: str, payload: RetailerRequestStatusUpdate, request: Request) -> dict:
    repo = request.app.state.repository
    item = repo.get_retailer_request(request_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Replenishment request not found.")
    transitions = {
        "NEW": {"ACCEPTED", "REJECTED"}, "ACCEPTED": {"ALLOCATED", "REJECTED"},
        "ALLOCATED": {"DISPATCHED"}, "DISPATCHED": {"DELIVERED"},
    }
    if payload.status not in transitions.get(item.status, set()):
        raise HTTPException(status_code=409, detail=f"Cannot move request from {item.status} to {payload.status}.")
    allowed_roles = {"RTM_MANAGER", "BRAND_MANAGER", "DISTRIBUTOR", "FIELD_CONTRIBUTOR", "RETAILER", "ADMIN"}
    if payload.actor_role not in allowed_roles:
        raise HTTPException(status_code=403, detail="Role cannot update this replenishment request.")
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
