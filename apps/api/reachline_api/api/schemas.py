from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator

from reachline_api.domain.models import EvidenceType, StockStatus


class StockEvidenceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    launch_id: str = Field(min_length=1)
    outlet_id: str = Field(min_length=1)
    quantity: int | None = Field(default=None, ge=0)
    status: StockStatus
    evidence_type: EvidenceType = EvidenceType.FIELD_VERIFIED
    observed_at: datetime | None = None
    actor_id: str = Field(default="demo-field-user", min_length=1)
    reason: str = Field(default="Demo field stock confirmation.", min_length=3, max_length=500)

    @model_validator(mode="after")
    def validate_stock_quantity(self) -> "StockEvidenceCreate":
        if self.status == StockStatus.IN_STOCK and (self.quantity is None or self.quantity <= 0):
            raise ValueError("IN_STOCK requires quantity greater than zero")
        if self.status == StockStatus.OUT_OF_STOCK and self.quantity not in (None, 0):
            raise ValueError("OUT_OF_STOCK requires quantity 0 or null")
        return self


class ActivationReleaseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    actor_id: str = Field(min_length=1)
    actor_role: str
    reason: str = Field(min_length=3, max_length=500)


class RetailerRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    launch_id: str = Field(min_length=1)
    market_id: str = Field(min_length=1)
    outlet_id: str = Field(min_length=1)
    quantity: int = Field(ge=1, le=500)
    requested_window: str = Field(default="NEXT_AVAILABLE", min_length=1, max_length=80)
    note: str = Field(default="Retailer replenishment request.", max_length=300)
    actor_id: str = Field(default="demo-retailer", min_length=1)


class RetailerRequestStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str = Field(pattern="^(ACCEPTED|REJECTED|ALLOCATED|DISPATCHED|DELIVERED)$")
    actor_id: str = Field(min_length=1)
    actor_role: str = Field(min_length=1)
    reason: str = Field(min_length=3, max_length=500)


class PoolPreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    launch_id: str = Field(min_length=1)
    request_ids: list[str] = Field(min_length=2, max_length=50)
    individual_delivery_cost_per_drop: float = Field(ge=0, le=100000000)
    pooled_route_total_cost: float = Field(ge=0, le=100000000)
    actor_id: str = Field(default="demo-rtm-manager", min_length=1)
