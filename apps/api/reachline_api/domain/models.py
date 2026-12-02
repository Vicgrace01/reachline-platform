from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any


class EvidenceType(StrEnum):
    FIELD_VERIFIED = "FIELD_VERIFIED"
    DISTRIBUTOR_CONFIRMED = "DISTRIBUTOR_CONFIRMED"
    RETAILER_SELF_REPORTED = "RETAILER_SELF_REPORTED"
    AGENCY_REPORT = "AGENCY_REPORT"
    PUBLIC_CONTEXT = "PUBLIC_CONTEXT"


class SourceKind(StrEnum):
    SYNTHETIC_DEMO = "SYNTHETIC_DEMO"
    PUBLIC_GEO_DATA = "PUBLIC_GEO_DATA"
    PUBLIC_RESEARCH = "PUBLIC_RESEARCH"
    GBFOODS_DOCUMENTED = "GBFOODS_DOCUMENTED"
    CUSTOMER_PROVIDED = "CUSTOMER_PROVIDED"


class StockStatus(StrEnum):
    IN_STOCK = "IN_STOCK"
    OUT_OF_STOCK = "OUT_OF_STOCK"
    UNKNOWN = "UNKNOWN"


class ReadinessStatus(StrEnum):
    READY = "READY"
    CONDITIONAL = "CONDITIONAL"
    HOLD = "HOLD"
    INSUFFICIENT_EVIDENCE = "INSUFFICIENT_EVIDENCE"


class ActivationStatus(StrEnum):
    PLANNED = "PLANNED"
    HELD = "HELD"
    RELEASED = "RELEASED"


@dataclass(frozen=True, slots=True)
class ReadinessPolicy:
    policy_version: str = "rtm-readiness-v1"
    min_availability_ratio: float = 0.75
    min_evidence_coverage: float = 0.80
    max_evidence_age_hours: int = 24
    conditional_band: float = 0.05

    def __post_init__(self) -> None:
        for name, value in (
            ("min_availability_ratio", self.min_availability_ratio),
            ("min_evidence_coverage", self.min_evidence_coverage),
            ("conditional_band", self.conditional_band),
        ):
            if not 0 <= value <= 1:
                raise ValueError(f"{name} must be between 0 and 1")
        if self.max_evidence_age_hours <= 0:
            raise ValueError("max_evidence_age_hours must be positive")


@dataclass(slots=True)
class Market:
    id: str
    name: str
    description: str
    latitude: float
    longitude: float
    geography_source: SourceKind = SourceKind.SYNTHETIC_DEMO
    population_estimate: int | None = None


@dataclass(slots=True)
class Outlet:
    id: str
    market_id: str
    name: str
    channel: str
    latitude: float
    longitude: float
    synthetic: bool = True
    priority_tier: str = "STANDARD"


@dataclass(slots=True)
class Distributor:
    id: str
    name: str
    market_id: str
    sku_id: str
    available_stock_qty: int
    required_stock_qty: int
    delivery_capacity_outlets: int
    required_delivery_outlets: int


@dataclass(slots=True)
class RetailerRequest:
    id: str
    launch_id: str
    market_id: str
    outlet_id: str
    sku_id: str
    quantity: int
    status: str
    created_at: datetime
    partner_id: str | None = None
    requested_window: str = "NEXT_AVAILABLE"
    note: str = ""
    actor_id: str = "demo-retailer"
    source_kind: SourceKind = SourceKind.SYNTHETIC_DEMO


@dataclass(slots=True)
class StockObservation:
    id: str
    outlet_id: str
    market_id: str
    sku_id: str
    quantity: int | None
    status: StockStatus
    observed_at: datetime
    evidence_type: EvidenceType
    source_kind: SourceKind
    source_label: str
    confidence: float = 1.0

    def __post_init__(self) -> None:
        if self.quantity is not None and self.quantity < 0:
            raise ValueError("quantity cannot be negative")
        if not 0 <= self.confidence <= 1:
            raise ValueError("confidence must be between 0 and 1")
        if self.status == StockStatus.IN_STOCK and (self.quantity is None or self.quantity <= 0):
            raise ValueError("IN_STOCK observations require quantity greater than zero")
        if self.status == StockStatus.OUT_OF_STOCK and self.quantity not in (None, 0):
            raise ValueError("OUT_OF_STOCK observations must have quantity 0 or None")


@dataclass(slots=True)
class LaunchWave:
    id: str
    name: str
    brand: str
    product_name: str
    sku_id: str
    category: str
    pack_size: str
    market_ids: list[str]
    target_outlet_ids_by_market: dict[str, list[str]]
    distributor_by_market: dict[str, str]
    policy: ReadinessPolicy
    activation_status_by_market: dict[str, ActivationStatus] = field(default_factory=dict)
    demo_label: str = "DEMO DATA — SIMULATED OPERATING RECORDS"


@dataclass(slots=True)
class AuditEvent:
    id: str
    event_type: str
    object_type: str
    object_id: str
    actor_id: str
    actor_role: str
    occurred_at: datetime
    reason: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class OutletEvidenceState:
    outlet_id: str
    state: str
    observed_at: datetime | None
    evidence_type: EvidenceType | None
    source_kind: SourceKind | None
    quantity: int | None
    reason: str


@dataclass(frozen=True, slots=True)
class ReadinessResult:
    launch_id: str
    market_id: str
    status: ReadinessStatus
    target_outlet_count: int
    verified_in_stock_count: int
    verified_out_of_stock_count: int
    fresh_verified_count: int
    stale_count: int
    unverified_count: int
    unknown_count: int
    evidence_coverage_ratio: float
    availability_ratio: float | None
    availability_percent: float | None
    evidence_coverage_percent: float
    distributor_stock_qty: int
    required_stock_qty: int
    delivery_capacity_outlets: int
    required_delivery_outlets: int
    blockers: tuple[str, ...]
    warnings: tuple[str, ...]
    explanation: str
    policy_version: str
    calculated_at: datetime
    evidence: tuple[OutletEvidenceState, ...]
    source_label: str


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
