from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from reachline_api.domain.models import (
    ActivationStatus,
    AuditEvent,
    Distributor,
    EvidenceType,
    LaunchWave,
    Market,
    Outlet,
    ReadinessPolicy,
    RetailerRequest,
    SourceKind,
    StockObservation,
    StockStatus,
    utc_now,
)


@dataclass(slots=True)
class DemoSeed:
    launch: LaunchWave
    markets: list[Market]
    outlets: list[Outlet]
    distributors: list[Distributor]
    observations: list[StockObservation]
    audit_events: list[AuditEvent]
    retailer_requests: list[RetailerRequest]


def build_demo_seed() -> DemoSeed:
    now = utc_now()
    # Coordinates are illustrative demo cluster centres, not verified outlet locations.
    market_specs = [
        ("market-a", "Demo Cluster A", "Synthetic west-side market cluster", 6.5244, 3.3792, 11),
        ("market-b", "Demo Cluster B", "Synthetic central market cluster", 6.6018, 3.3515, 27),
        ("market-c", "Demo Cluster C", "Synthetic east-side market cluster", 6.5570, 3.4010, 18),
    ]
    markets: list[Market] = []
    outlets: list[Outlet] = []
    distributors: list[Distributor] = []
    observations: list[StockObservation] = []
    target_ids: dict[str, list[str]] = {}
    distributor_by_market: dict[str, str] = {}

    for market_index, (market_id, name, description, lat, lon, in_stock_count) in enumerate(
        market_specs
    ):
        markets.append(
            Market(
                id=market_id,
                name=name,
                description=description,
                latitude=lat,
                longitude=lon,
                geography_source=SourceKind.SYNTHETIC_DEMO,
                population_estimate=None,
            )
        )
        distributor_id = f"distributor-{market_index + 1}"
        distributor_by_market[market_id] = distributor_id
        distributors.append(
            Distributor(
                id=distributor_id,
                name=f"Demo Distributor {market_index + 1}",
                market_id=market_id,
                sku_id="gino-tomato-mix-classic-50g",
                available_stock_qty=500 + market_index * 100,
                required_stock_qty=180,
                delivery_capacity_outlets=30,
                required_delivery_outlets=30,
            )
        )
        # Demo candidates are synthetic profiles used to exercise matching.
        # They are not real or GBfoods-approved distribution partners.
        distributors.extend([
            Distributor(
                id=f"distributor-regional-{market_index + 1}",
                name=f"Demo Regional Supply Partner {market_index + 1}",
                market_id=market_id,
                sku_id="gino-tomato-mix-classic-50g",
                available_stock_qty=900 + market_index * 80,
                required_stock_qty=180,
                delivery_capacity_outlets=45,
                required_delivery_outlets=30,
            ),
            Distributor(
                id=f"distributor-local-{market_index + 1}",
                name=f"Demo Local Distribution Partner {market_index + 1}",
                market_id=market_id,
                sku_id="gino-tomato-mix-classic-50g",
                available_stock_qty=320 + market_index * 40,
                required_stock_qty=180,
                delivery_capacity_outlets=16,
                required_delivery_outlets=30,
            ),
        ])
        market_outlet_ids: list[str] = []
        for outlet_index in range(1, 31):
            outlet_id = f"outlet-{market_id[-1]}-{outlet_index:02d}"
            market_outlet_ids.append(outlet_id)
            outlets.append(
                Outlet(
                    id=outlet_id,
                    market_id=market_id,
                    name=f"Demo Retail Outlet {market_id[-1].upper()}-{outlet_index:02d}",
                    channel="GENERAL_TRADE",
                    latitude=lat + ((outlet_index % 6) - 2.5) * 0.0011,
                    longitude=lon + ((outlet_index % 5) - 2) * 0.0013,
                    synthetic=True,
                    priority_tier="A" if outlet_index <= 10 else "B",
                )
            )
            in_stock = outlet_index <= in_stock_count
            observations.append(
                StockObservation(
                    id=f"stock-initial-{outlet_id}",
                    outlet_id=outlet_id,
                    market_id=market_id,
                    sku_id="gino-tomato-mix-classic-50g",
                    quantity=12 if in_stock else 0,
                    status=StockStatus.IN_STOCK if in_stock else StockStatus.OUT_OF_STOCK,
                    observed_at=now - timedelta(hours=2),
                    evidence_type=EvidenceType.FIELD_VERIFIED,
                    source_kind=SourceKind.SYNTHETIC_DEMO,
                    source_label="SIMULATED FIELD VERIFICATION",
                    confidence=1.0,
                )
            )
        target_ids[market_id] = market_outlet_ids

    launch = LaunchWave(
        id="demo-gino-launch",
        name="Gino Tomato Mix Classic 50g — Lagos Retail Coverage Demo",
        brand="Gino",
        product_name="Tomato Mix Classic",
        sku_id="gino-tomato-mix-classic-50g",
        category="Tomato Mix",
        pack_size="50g",
        market_ids=[item[0] for item in market_specs],
        target_outlet_ids_by_market=target_ids,
        distributor_by_market=distributor_by_market,
        policy=ReadinessPolicy(
            policy_version="rtm-readiness-v1",
            min_availability_ratio=0.75,
            min_evidence_coverage=0.80,
            max_evidence_age_hours=24,
            conditional_band=0.05,
        ),
        activation_status_by_market={
            market_id: ActivationStatus.HELD for market_id, *_ in market_specs
        },
    )
    # Synthetic retailer demand gives the retailer and pooled-order screens a real
    # API-backed workflow. These are demonstration requests, not GBfoods transactions.
    retailer_requests = [
        RetailerRequest("req-a-001", "demo-gino-launch", "market-a", "outlet-a-24", "gino-tomato-mix-classic-50g", 4, "NEW", now - timedelta(minutes=24), "distributor-1", note="Replenishment requested."),
        RetailerRequest("req-a-002", "demo-gino-launch", "market-a", "outlet-a-25", "gino-tomato-mix-classic-50g", 3, "NEW", now - timedelta(minutes=18), "distributor-1", note="Replenishment requested."),
        RetailerRequest("req-a-003", "demo-gino-launch", "market-a", "outlet-a-26", "gino-tomato-mix-classic-50g", 6, "NEW", now - timedelta(minutes=11), "distributor-1", note="Replenishment requested."),
        RetailerRequest("req-b-001", "demo-gino-launch", "market-b", "outlet-b-04", "gino-tomato-mix-classic-50g", 8, "DELIVERED", now - timedelta(days=2), "distributor-2", note="Delivered in synthetic demo."),
        RetailerRequest("req-b-002", "demo-gino-launch", "market-b", "outlet-b-08", "gino-tomato-mix-classic-50g", 5, "DISPATCHED", now - timedelta(hours=5), "distributor-2", note="In transit in synthetic demo."),
        RetailerRequest("req-b-003", "demo-gino-launch", "market-b", "outlet-b-12", "gino-tomato-mix-classic-50g", 7, "ACCEPTED", now - timedelta(hours=3), "distributor-2", note="Accepted by distributor."),
        RetailerRequest("req-c-001", "demo-gino-launch", "market-c", "outlet-c-06", "gino-tomato-mix-classic-50g", 4, "DELIVERED", now - timedelta(days=1), "distributor-3", note="Delivered in synthetic demo."),
        RetailerRequest("req-c-002", "demo-gino-launch", "market-c", "outlet-c-13", "gino-tomato-mix-classic-50g", 5, "REJECTED", now - timedelta(hours=8), "distributor-3", note="Capacity unavailable in synthetic demo."),
    ]
    audit_events = [
        AuditEvent(
            id="audit-demo-seed",
            event_type="DEMO_SEEDED",
            object_type="LAUNCH_WAVE",
            object_id=launch.id,
            actor_id="system",
            actor_role="SYSTEM",
            occurred_at=now,
            reason="Deterministic synthetic demo seed created.",
            details={"source_kind": SourceKind.SYNTHETIC_DEMO.value},
        )
    ]
    return DemoSeed(launch, markets, outlets, distributors, observations, audit_events, retailer_requests)
