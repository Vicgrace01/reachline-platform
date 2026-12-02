from datetime import timedelta

from reachline_api.domain.models import EvidenceType, ReadinessStatus, SourceKind, StockObservation, StockStatus, utc_now
from reachline_api.services.demo_seed import build_demo_seed
from reachline_api.domain.readiness import evaluate_market_readiness


def _evaluate(seed, market_id, observations=None, now=None):
    launch = seed.launch
    distributor_id = launch.distributor_by_market[market_id]
    return evaluate_market_readiness(
        launch=launch,
        market_id=market_id,
        outlets=[o for o in seed.outlets if o.market_id == market_id],
        observations=observations if observations is not None else seed.observations,
        distributor=next(d for d in seed.distributors if d.id == distributor_id),
        now=now or utc_now(),
    )


def test_seeded_market_statuses_are_deterministic():
    seed = build_demo_seed()
    assert _evaluate(seed, "market-a").status == ReadinessStatus.HOLD
    assert _evaluate(seed, "market-b").status == ReadinessStatus.READY
    assert _evaluate(seed, "market-c").status == ReadinessStatus.HOLD


def test_missing_evidence_is_not_counted_as_out_of_stock():
    seed = build_demo_seed()
    market_id = "market-a"
    market_observations = [o for o in seed.observations if o.market_id == market_id][:10]
    result = _evaluate(seed, market_id, observations=market_observations)
    assert result.status == ReadinessStatus.INSUFFICIENT_EVIDENCE
    assert result.unknown_count == 20
    assert result.verified_out_of_stock_count == 0
    assert result.availability_ratio == 1.0


def test_stale_evidence_is_not_counted_as_current_availability():
    seed = build_demo_seed()
    old = utc_now() - timedelta(hours=48)
    market_observations = [
        StockObservation(
            id=f"stale-{i}", outlet_id=f"outlet-a-{i:02d}", market_id="market-a",
            sku_id="gino-tomato-mix-classic-50g", quantity=12, status=StockStatus.IN_STOCK,
            observed_at=old, evidence_type=EvidenceType.FIELD_VERIFIED,
            source_kind=SourceKind.SYNTHETIC_DEMO, source_label="SYNTHETIC", confidence=1.0,
        )
        for i in range(1, 31)
    ]
    result = _evaluate(seed, "market-a", observations=market_observations)
    assert result.status == ReadinessStatus.INSUFFICIENT_EVIDENCE
    assert result.stale_count == 30
    assert result.fresh_verified_count == 0
    assert result.availability_ratio is None


def test_distributor_confirmed_stock_does_not_prove_shelf_availability():
    seed = build_demo_seed()
    distributor_only = [
        StockObservation(
            id=f"dist-{i}", outlet_id=f"outlet-a-{i:02d}", market_id="market-a",
            sku_id="gino-tomato-mix-classic-50g", quantity=12, status=StockStatus.IN_STOCK,
            observed_at=utc_now(), evidence_type=EvidenceType.DISTRIBUTOR_CONFIRMED,
            source_kind=SourceKind.SYNTHETIC_DEMO, source_label="SYNTHETIC", confidence=1.0,
        )
        for i in range(1, 31)
    ]
    result = _evaluate(seed, "market-a", observations=distributor_only)
    assert result.status == ReadinessStatus.INSUFFICIENT_EVIDENCE
    assert result.verified_in_stock_count == 0
    assert result.unverified_count == 30


def test_future_observation_is_not_accepted():
    seed = build_demo_seed()
    future = utc_now() + timedelta(hours=1)
    future_records = [
        StockObservation(
            id=f"future-{i}", outlet_id=f"outlet-a-{i:02d}", market_id="market-a",
            sku_id="gino-tomato-mix-classic-50g", quantity=12, status=StockStatus.IN_STOCK,
            observed_at=future, evidence_type=EvidenceType.FIELD_VERIFIED,
            source_kind=SourceKind.SYNTHETIC_DEMO, source_label="SYNTHETIC", confidence=1.0,
        )
        for i in range(1, 31)
    ]
    result = _evaluate(seed, "market-a", observations=future_records)
    assert result.status == ReadinessStatus.INSUFFICIENT_EVIDENCE
    assert result.unverified_count == 30
