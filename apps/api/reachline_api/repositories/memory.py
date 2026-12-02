from __future__ import annotations

from threading import RLock

from reachline_api.domain.photo_evidence import PhotoEvidence

from reachline_api.domain.models import (
    AuditEvent,
    Distributor,
    LaunchWave,
    Market,
    Outlet,
    StockObservation,
    RetailerRequest,
)


class DemoRepository:
    """Thread-safe in-memory repository used only for the deterministic demo."""

    def __init__(self) -> None:
        self._lock = RLock()
        self.launches: dict[str, LaunchWave] = {}
        self.markets: dict[str, Market] = {}
        self.outlets: dict[str, Outlet] = {}
        self.distributors: dict[str, Distributor] = {}
        self.observations: dict[str, StockObservation] = {}
        self.audit_events: list[AuditEvent] = []
        self.retailer_requests: dict[str, RetailerRequest] = {} 
        self.photo_evidence: dict[str, PhotoEvidence] = {}

    def reset(self, seed: "DemoSeed") -> None:
        with self._lock:
            self.launches = {seed.launch.id: seed.launch}
            self.markets = {item.id: item for item in seed.markets}
            self.outlets = {item.id: item for item in seed.outlets}
            self.distributors = {item.id: item for item in seed.distributors}
            self.observations = {item.id: item for item in seed.observations}
            self.audit_events = list(seed.audit_events)
            self.retailer_requests = {item.id: item for item in seed.retailer_requests}
            self.photo_evidence = {}

    def get_launch(self, launch_id: str) -> LaunchWave | None:
        return self.launches.get(launch_id)

    def get_market(self, market_id: str) -> Market | None:
        return self.markets.get(market_id)

    def get_distributor_for_market(self, launch: LaunchWave, market_id: str) -> Distributor | None:
        distributor_id = launch.distributor_by_market.get(market_id)
        return self.distributors.get(distributor_id) if distributor_id else None

    def outlets_for_market(self, market_id: str) -> list[Outlet]:
        return [item for item in self.outlets.values() if item.market_id == market_id]

    def observations_for_launch(self, launch: LaunchWave) -> list[StockObservation]:
        return [item for item in self.observations.values() if item.sku_id == launch.sku_id]

    def add_observation(self, observation: StockObservation) -> None:
        with self._lock:
            self.observations[observation.id] = observation

    def add_audit_event(self, event: AuditEvent) -> None:
        with self._lock:
            self.audit_events.append(event)

    def add_retailer_request(self, request: RetailerRequest) -> None:
        with self._lock:
            self.retailer_requests[request.id] = request

    def get_retailer_request(self, request_id: str) -> RetailerRequest | None:
        return self.retailer_requests.get(request_id)

    def list_retailer_requests(self, launch_id: str | None = None) -> list[RetailerRequest]:
        rows = list(self.retailer_requests.values())
        if launch_id:
            rows = [item for item in rows if item.launch_id == launch_id]
        return sorted(rows, key=lambda item: item.created_at, reverse=True)

    def list_audit_events(self, object_id: str | None = None) -> list[AuditEvent]:
        if object_id is None:
            return list(self.audit_events)
        return [event for event in self.audit_events if event.object_id == object_id]



    def add_photo_evidence(self, item: PhotoEvidence) -> None:
        with self._lock:
            self.photo_evidence[item.id] = item

    def get_photo_evidence(self, evidence_id: str) -> PhotoEvidence | None:
        return self.photo_evidence.get(evidence_id)

    def list_photo_evidence(self, launch_id: str | None = None) -> list[PhotoEvidence]:
        rows = list(self.photo_evidence.values())
        if launch_id:
            rows = [item for item in rows if item.launch_id == launch_id]
        return sorted(rows, key=lambda item: item.submitted_at, reverse=True)[:4]

# Import is intentionally at the bottom to keep the repository interface independent
# from the seeding implementation at runtime.
from reachline_api.services.demo_seed import DemoSeed  # noqa: E402
