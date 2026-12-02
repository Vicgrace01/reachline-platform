from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta, timezone

from .models import (
    Distributor,
    EvidenceType,
    LaunchWave,
    Outlet,
    OutletEvidenceState,
    ReadinessResult,
    ReadinessStatus,
    SourceKind,
    StockObservation,
    StockStatus,
)


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def evaluate_market_readiness(
    *,
    launch: LaunchWave,
    market_id: str,
    outlets: Iterable[Outlet],
    observations: Iterable[StockObservation],
    distributor: Distributor | None,
    now: datetime,
) -> ReadinessResult:
    """Evaluate a market using explicit rules; missing evidence never means out of stock."""
    policy = launch.policy
    now_utc = _utc(now)
    target_outlets = [o for o in outlets if o.market_id == market_id]
    target_ids = {o.id for o in target_outlets}
    latest_by_outlet: dict[str, StockObservation] = {}

    for observation in observations:
        if observation.market_id != market_id or observation.outlet_id not in target_ids:
            continue
        current = latest_by_outlet.get(observation.outlet_id)
        if current is None or _utc(observation.observed_at) > _utc(current.observed_at):
            latest_by_outlet[observation.outlet_id] = observation

    cutoff = now_utc - timedelta(hours=policy.max_evidence_age_hours)
    in_stock = 0
    out_of_stock = 0
    stale = 0
    unverified = 0
    fresh_verified = 0
    evidence_states: list[OutletEvidenceState] = []

    for outlet in target_outlets:
        observation = latest_by_outlet.get(outlet.id)
        if observation is None:
            evidence_states.append(
                OutletEvidenceState(
                    outlet_id=outlet.id,
                    state="UNKNOWN",
                    observed_at=None,
                    evidence_type=None,
                    source_kind=None,
                    quantity=None,
                    reason="No stock observation has been recorded.",
                )
            )
            continue

        observed_at = _utc(observation.observed_at)
        if observed_at > now_utc:
            unverified += 1
            state = "UNKNOWN"
            reason = "Observation timestamp is in the future and cannot be used."
        elif observed_at < cutoff:
            stale += 1
            state = "STALE"
            reason = f"Last observation is older than {policy.max_evidence_age_hours} hours."
        elif observation.evidence_type != EvidenceType.FIELD_VERIFIED:
            unverified += 1
            state = "UNVERIFIED"
            reason = "This source does not verify on-shelf availability."
        elif observation.status == StockStatus.UNKNOWN:
            unverified += 1
            state = "UNKNOWN"
            reason = "The latest field observation did not confirm stock status."
        else:
            fresh_verified += 1
            if observation.status == StockStatus.IN_STOCK and (observation.quantity or 0) > 0:
                in_stock += 1
                state = "IN_STOCK"
                reason = "Fresh field-verified stock is present."
            else:
                out_of_stock += 1
                state = "OUT_OF_STOCK"
                reason = "Fresh field verification confirms no stock."

        evidence_states.append(
            OutletEvidenceState(
                outlet_id=outlet.id,
                state=state,
                observed_at=observed_at,
                evidence_type=observation.evidence_type,
                source_kind=observation.source_kind,
                quantity=observation.quantity,
                reason=reason,
            )
        )

    total = len(target_outlets)
    evidence_coverage = fresh_verified / total if total else 0.0
    availability_denominator = in_stock + out_of_stock
    availability = in_stock / availability_denominator if availability_denominator else None
    unknown = max(total - fresh_verified, 0)

    blockers: list[str] = []
    warnings: list[str] = []
    distributor_stock = distributor.available_stock_qty if distributor else 0
    required_stock = distributor.required_stock_qty if distributor else 0
    delivery_capacity = distributor.delivery_capacity_outlets if distributor else 0
    required_delivery = distributor.required_delivery_outlets if distributor else total

    if distributor is None:
        blockers.append("No distributor is assigned to this market.")
    else:
        if distributor.available_stock_qty < distributor.required_stock_qty:
            blockers.append(
                "Assigned distributor stock is below the quantity required for this launch wave."
            )
        if distributor.delivery_capacity_outlets < distributor.required_delivery_outlets:
            blockers.append(
                "Assigned distributor delivery capacity is below the required outlet count."
            )

    if stale:
        warnings.append(f"{stale} outlet observations are stale and need a fresh check.")
    if unverified:
        warnings.append(f"{unverified} outlet observations are not valid shelf-stock evidence.")
    if total - len(latest_by_outlet):
        warnings.append(f"{total - len(latest_by_outlet)} target outlets have no stock observation.")

    min_coverage = policy.min_evidence_coverage
    min_availability = policy.min_availability_ratio
    status: ReadinessStatus

    if blockers:
        status = ReadinessStatus.HOLD
    elif total == 0 or evidence_coverage < min_coverage:
        status = ReadinessStatus.INSUFFICIENT_EVIDENCE
    elif availability is None:
        status = ReadinessStatus.INSUFFICIENT_EVIDENCE
    elif availability < min_availability:
        gap = min_availability - availability
        status = (
            ReadinessStatus.CONDITIONAL
            if gap <= policy.conditional_band
            else ReadinessStatus.HOLD
        )
        if status == ReadinessStatus.HOLD:
            blockers.append(
                "Verified on-shelf availability is materially below the configured launch threshold."
            )
        else:
            warnings.append(
                "Verified availability is close to, but below, the configured launch threshold."
            )
    elif stale or unverified or unknown:
        status = ReadinessStatus.CONDITIONAL
    else:
        status = ReadinessStatus.READY

    availability_percent = round(availability * 100, 1) if availability is not None else None
    coverage_percent = round(evidence_coverage * 100, 1)

    if status == ReadinessStatus.READY:
        explanation = (
            f"{in_stock} of {total} target outlets are verified in stock "
            f"({availability_percent}% of verified outlets). Evidence coverage is "
            f"{coverage_percent}%, and distributor capacity checks pass. A manager can approve activation."
        )
    elif status == ReadinessStatus.CONDITIONAL:
        explanation = (
            "The market is close to the configured launch requirements, but one or more "
            "checks need attention before full activation. Review the warnings and refresh evidence."
        )
    elif status == ReadinessStatus.INSUFFICIENT_EVIDENCE:
        explanation = (
            f"Only {coverage_percent}% of target outlets have fresh, field-verified stock evidence. "
            "Readiness cannot be established; missing evidence is not treated as out of stock."
        )
    else:
        explanation = (
            "Activation should be held because a confirmed launch constraint prevents the market "
            "from meeting the configured requirements. Review the blockers and assign corrective action."
        )

    source_label = "SYNTHETIC DEMO — SIMULATED OPERATING RECORDS"
    return ReadinessResult(
        launch_id=launch.id,
        market_id=market_id,
        status=status,
        target_outlet_count=total,
        verified_in_stock_count=in_stock,
        verified_out_of_stock_count=out_of_stock,
        fresh_verified_count=fresh_verified,
        stale_count=stale,
        unverified_count=unverified,
        unknown_count=unknown,
        evidence_coverage_ratio=round(evidence_coverage, 4),
        availability_ratio=round(availability, 4) if availability is not None else None,
        availability_percent=availability_percent,
        evidence_coverage_percent=coverage_percent,
        distributor_stock_qty=distributor_stock,
        required_stock_qty=required_stock,
        delivery_capacity_outlets=delivery_capacity,
        required_delivery_outlets=required_delivery,
        blockers=tuple(blockers),
        warnings=tuple(warnings),
        explanation=explanation,
        policy_version=policy.policy_version,
        calculated_at=now_utc,
        evidence=tuple(evidence_states),
        source_label=source_label,
    )
