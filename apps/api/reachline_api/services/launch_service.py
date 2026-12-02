from __future__ import annotations

from dataclasses import asdict
from datetime import datetime
from hashlib import sha256
import json
from uuid import uuid4

from fastapi import HTTPException, status

from reachline_api.domain.decisions import recommend_next_wave
from reachline_api.domain.models import (
    ActivationStatus,
    AuditEvent,
    EvidenceType,
    LaunchWave,
    ReadinessResult,
    SourceKind,
    StockObservation,
    StockStatus,
    utc_now,
)
from reachline_api.domain.readiness import evaluate_market_readiness
from reachline_api.repositories.memory import DemoRepository


class LaunchService:
    def __init__(self, repository: DemoRepository) -> None:
        self.repository = repository

    def require_launch(self, launch_id: str) -> LaunchWave:
        launch = self.repository.get_launch(launch_id)
        if launch is None:
            raise HTTPException(status_code=404, detail="Launch wave not found.")
        return launch

    def readiness(self, launch_id: str, market_id: str, now: datetime | None = None) -> ReadinessResult:
        launch = self.require_launch(launch_id)
        if market_id not in launch.market_ids:
            raise HTTPException(status_code=404, detail="Market is not part of this launch wave.")
        return evaluate_market_readiness(
            launch=launch,
            market_id=market_id,
            outlets=self.repository.outlets_for_market(market_id),
            observations=self.repository.observations_for_launch(launch),
            distributor=self.repository.get_distributor_for_market(launch, market_id),
            now=now or utc_now(),
        )

    def workspace(self, launch_id: str) -> dict:
        launch = self.require_launch(launch_id)
        market_rows = []
        for market_id in launch.market_ids:
            market = self.repository.get_market(market_id)
            result = self.readiness(launch_id, market_id)
            market_rows.append(
                {
                    "market": asdict(market) if market else None,
                    "readiness": _readiness_dict(result, include_outlet_evidence=False),
                    "activation_status": launch.activation_status_by_market.get(
                        market_id, ActivationStatus.PLANNED
                    ).value,
                }
            )
        return {
            "launch": {
                "id": launch.id,
                "name": launch.name,
                "brand": launch.brand,
                "product_name": launch.product_name,
                "sku_id": launch.sku_id,
                "category": launch.category,
                "pack_size": launch.pack_size,
                "policy_version": launch.policy.policy_version,
                "policy": {
                    "min_availability_percent": launch.policy.min_availability_ratio * 100,
                    "min_evidence_coverage_percent": launch.policy.min_evidence_coverage * 100,
                    "max_evidence_age_hours": launch.policy.max_evidence_age_hours,
                },
            },
            "markets": market_rows,
            "data_label": launch.demo_label,
            "source_kinds": [SourceKind.SYNTHETIC_DEMO.value],
        }

    def add_stock_observation(
        self,
        *,
        launch_id: str,
        outlet_id: str,
        quantity: int | None,
        status_value: StockStatus,
        evidence_type: EvidenceType,
        observed_at: datetime | None,
        actor_id: str,
        reason: str,
    ) -> dict:
        launch = self.require_launch(launch_id)
        outlet = self.repository.outlets.get(outlet_id)
        if outlet is None:
            raise HTTPException(status_code=404, detail="Outlet not found.")
        if outlet.market_id not in launch.market_ids:
            raise HTTPException(status_code=422, detail="Outlet is not part of this launch wave.")
        if outlet_id not in launch.target_outlet_ids_by_market.get(outlet.market_id, []):
            raise HTTPException(status_code=422, detail="Outlet is not a target outlet for this market.")

        observation = StockObservation(
            id=f"stock-{uuid4().hex[:12]}",
            outlet_id=outlet_id,
            market_id=outlet.market_id,
            sku_id=launch.sku_id,
            quantity=quantity,
            status=status_value,
            observed_at=observed_at or utc_now(),
            evidence_type=evidence_type,
            source_kind=SourceKind.SYNTHETIC_DEMO,
            source_label="SIMULATED FIELD UPDATE",
            confidence=1.0 if evidence_type == EvidenceType.FIELD_VERIFIED else 0.6,
        )
        self.repository.add_observation(observation)
        self.repository.add_audit_event(
            AuditEvent(
                id=f"audit-{uuid4().hex[:12]}",
                event_type="STOCK_EVIDENCE_ADDED",
                object_type="OUTLET",
                object_id=outlet_id,
                actor_id=actor_id,
                actor_role="FIELD_CONTRIBUTOR",
                occurred_at=utc_now(),
                reason=reason,
                details={
                    "launch_id": launch_id,
                    "market_id": outlet.market_id,
                    "quantity": quantity,
                    "status": status_value.value,
                    "evidence_type": evidence_type.value,
                    "source_kind": SourceKind.SYNTHETIC_DEMO.value,
                },
            )
        )
        result = self.readiness(launch_id, outlet.market_id)
        return {
            "observation_id": observation.id,
            "outlet_id": outlet_id,
            "market_id": outlet.market_id,
            "source_label": observation.source_label,
            "readiness": _readiness_dict(result, include_outlet_evidence=False),
        }

    def release_activation(
        self,
        *,
        launch_id: str,
        market_id: str,
        actor_id: str,
        actor_role: str,
        reason: str,
    ) -> dict:
        launch = self.require_launch(launch_id)
        result = self.readiness(launch_id, market_id)
        if result.status.value != "READY":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "message": "Activation cannot be released until readiness is READY.",
                    "current_status": result.status.value,
                    "blockers": list(result.blockers),
                    "warnings": list(result.warnings),
                },
            )
        if actor_role not in {"BRAND_MANAGER", "RTM_MANAGER", "ADMIN"}:
            raise HTTPException(status_code=403, detail="A manager role is required to release activation.")
        if not reason.strip():
            raise HTTPException(status_code=422, detail="An approval reason is required.")

        launch.activation_status_by_market[market_id] = ActivationStatus.RELEASED
        digest_payload = {
            "launch_id": launch_id,
            "market_id": market_id,
            "status": result.status.value,
            "policy_version": result.policy_version,
            "availability_ratio": result.availability_ratio,
            "evidence_coverage_ratio": result.evidence_coverage_ratio,
            "fresh_verified_count": result.fresh_verified_count,
        }
        input_digest = sha256(
            json.dumps(digest_payload, sort_keys=True, default=str).encode("utf-8")
        ).hexdigest()
        event = AuditEvent(
            id=f"audit-{uuid4().hex[:12]}",
            event_type="ACTIVATION_RELEASE_APPROVED",
            object_type="LAUNCH_MARKET",
            object_id=f"{launch_id}:{market_id}",
            actor_id=actor_id,
            actor_role=actor_role,
            occurred_at=utc_now(),
            reason=reason,
            details={**digest_payload, "input_digest": input_digest},
        )
        self.repository.add_audit_event(event)
        return {
            "launch_id": launch_id,
            "market_id": market_id,
            "activation_status": ActivationStatus.RELEASED.value,
            "approved_by": actor_id,
            "approval_reason": reason,
            "input_digest": input_digest,
            "audit_event_id": event.id,
        }

    def next_wave(self, launch_id: str, market_id: str) -> dict:
        readiness = self.readiness(launch_id, market_id)
        # Seeded demo rates are explicitly synthetic. Production requires transaction-backed rates.
        rate_map = {
            "market-a": (0.18, 0.12),
            "market-b": (0.34, 0.42),
            "market-c": (0.23, 0.20),
        }
        sell_through, repeat_order = rate_map.get(market_id, (None, None))
        recommendation = recommend_next_wave(
            readiness,
            sell_through_rate=sell_through,
            repeat_order_rate=repeat_order,
        )
        return {
            "launch_id": launch_id,
            "market_id": market_id,
            "decision": recommendation.decision.value,
            "explanation": recommendation.explanation,
            "evidence": list(recommendation.evidence),
            "data_label": "SYNTHETIC DEMO — SIMULATED OUTCOME RATES",
        }


def _readiness_dict(result: ReadinessResult, *, include_outlet_evidence: bool) -> dict:
    payload = {
        "launch_id": result.launch_id,
        "market_id": result.market_id,
        "status": result.status.value,
        "target_outlet_count": result.target_outlet_count,
        "verified_in_stock_count": result.verified_in_stock_count,
        "verified_out_of_stock_count": result.verified_out_of_stock_count,
        "fresh_verified_count": result.fresh_verified_count,
        "stale_count": result.stale_count,
        "unverified_count": result.unverified_count,
        "unknown_count": result.unknown_count,
        "evidence_coverage_ratio": result.evidence_coverage_ratio,
        "evidence_coverage_percent": result.evidence_coverage_percent,
        "availability_ratio": result.availability_ratio,
        "availability_percent": result.availability_percent,
        "distributor_stock_qty": result.distributor_stock_qty,
        "required_stock_qty": result.required_stock_qty,
        "delivery_capacity_outlets": result.delivery_capacity_outlets,
        "required_delivery_outlets": result.required_delivery_outlets,
        "blockers": list(result.blockers),
        "warnings": list(result.warnings),
        "explanation": result.explanation,
        "policy_version": result.policy_version,
        "calculated_at": result.calculated_at.isoformat(),
        "source_label": result.source_label,
    }
    if include_outlet_evidence:
        payload["outlet_evidence"] = [
            {
                "outlet_id": item.outlet_id,
                "state": item.state,
                "observed_at": item.observed_at.isoformat() if item.observed_at else None,
                "evidence_type": item.evidence_type.value if item.evidence_type else None,
                "source_kind": item.source_kind.value if item.source_kind else None,
                "quantity": item.quantity,
                "reason": item.reason,
            }
            for item in result.evidence
        ]
    return payload
