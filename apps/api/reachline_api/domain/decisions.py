from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .models import ReadinessResult, ReadinessStatus


class NextWaveDecision(StrEnum):
    SCALE = "SCALE"
    REPAIR = "REPAIR"
    REPOSITION = "REPOSITION"
    PAUSE = "PAUSE"
    WAIT_FOR_EVIDENCE = "WAIT_FOR_EVIDENCE"


@dataclass(frozen=True, slots=True)
class NextWaveResult:
    decision: NextWaveDecision
    explanation: str
    evidence: tuple[str, ...]


def recommend_next_wave(
    readiness: ReadinessResult,
    *,
    sell_through_rate: float | None,
    repeat_order_rate: float | None,
    minimum_sell_through_rate: float = 0.20,
    minimum_repeat_order_rate: float = 0.25,
) -> NextWaveResult:
    """A transparent rule-based recommendation; rates are fractions in [0, 1]."""
    for label, value in (
        ("sell_through_rate", sell_through_rate),
        ("repeat_order_rate", repeat_order_rate),
    ):
        if value is not None and not 0 <= value <= 1:
            raise ValueError(f"{label} must be between 0 and 1")

    evidence: list[str] = [
        f"Readiness status: {readiness.status.value}.",
        f"Verified availability: {readiness.availability_percent}%.",
    ]
    if readiness.status == ReadinessStatus.INSUFFICIENT_EVIDENCE:
        return NextWaveResult(
            NextWaveDecision.WAIT_FOR_EVIDENCE,
            "Do not decide to scale or reposition until the market has sufficient fresh evidence.",
            tuple(evidence),
        )
    if readiness.status in (ReadinessStatus.HOLD, ReadinessStatus.CONDITIONAL):
        return NextWaveResult(
            NextWaveDecision.REPAIR,
            "Resolve the readiness blockers or warnings before committing to another expansion wave.",
            tuple(evidence + list(readiness.blockers) + list(readiness.warnings)),
        )
    if sell_through_rate is None or repeat_order_rate is None:
        return NextWaveResult(
            NextWaveDecision.WAIT_FOR_EVIDENCE,
            "Readiness is positive, but sell-through and repeat-order evidence are required before scaling.",
            tuple(evidence),
        )

    evidence.append(f"Sell-through rate: {sell_through_rate:.1%}.")
    evidence.append(f"Repeat-order rate: {repeat_order_rate:.1%}.")
    if sell_through_rate < minimum_sell_through_rate:
        return NextWaveResult(
            NextWaveDecision.REPOSITION,
            "Products are available, but sell-through is below the configured threshold. Investigate price, pack, proposition and competition.",
            tuple(evidence),
        )
    if repeat_order_rate < minimum_repeat_order_rate:
        return NextWaveResult(
            NextWaveDecision.REPAIR,
            "Initial sales have not yet translated into sufficient repeat ordering. Investigate replenishment and sustained demand.",
            tuple(evidence),
        )
    return NextWaveResult(
        NextWaveDecision.SCALE,
        "Availability, sell-through and repeat-order evidence meet the configured demonstration thresholds. Scale cautiously to a comparable market.",
        tuple(evidence),
    )
