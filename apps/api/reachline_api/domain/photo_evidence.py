from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(slots=True)
class PhotoEvidence:
    id: str
    launch_id: str
    market_id: str
    outlet_id: str
    sku_id: str
    actor_id: str
    submitted_at: datetime
    image_data_url: str
    retailer_request_id: str | None = None
    status: str = "PENDING_REVIEW"
    reviewed_at: datetime | None = None
    reviewed_by: str | None = None
    review_reason: str | None = None
    stock_observation_id: str | None = None
