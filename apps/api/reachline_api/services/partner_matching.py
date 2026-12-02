from __future__ import annotations

from fastapi import HTTPException

from reachline_api.repositories.memory import DemoRepository


class PartnerMatchingService:
    """Explainable stock, capacity and observed-performance matching."""

    def __init__(self, repository: DemoRepository) -> None:
        self.repository = repository

    def match(self, launch_id: str, request_ids: list[str]) -> dict:
        launch = self.repository.get_launch(launch_id)
        if launch is None:
            raise HTTPException(status_code=404, detail="Launch wave not found.")

        unique_ids = list(dict.fromkeys(request_ids))
        if len(unique_ids) != len(request_ids):
            raise HTTPException(status_code=422, detail="Duplicate request IDs are not allowed.")
        if not unique_ids:
            raise HTTPException(status_code=422, detail="Select at least one NEW request.")

        selected = [self.repository.get_retailer_request(item_id) for item_id in unique_ids]
        if any(item is None for item in selected):
            raise HTTPException(status_code=404, detail="One or more replenishment requests were not found.")
        orders = [item for item in selected if item is not None]

        if any(item.launch_id != launch_id for item in orders):
            raise HTTPException(status_code=422, detail="All requests must belong to this Coverage Mission.")
        if len({item.market_id for item in orders}) != 1:
            raise HTTPException(status_code=422, detail="Select requests from one market.")
        if len({item.sku_id for item in orders}) != 1 or orders[0].sku_id != launch.sku_id:
            raise HTTPException(status_code=422, detail="Selected requests must share the active mission SKU.")
        if any(item.status != "NEW" for item in orders):
            raise HTTPException(status_code=409, detail="Only NEW requests can be matched or reassigned.")

        market_id = orders[0].market_id
        if market_id not in launch.market_ids:
            raise HTTPException(status_code=422, detail="Selected market is outside the active Coverage Mission.")

        required_outlets = len({item.outlet_id for item in orders})
        history = self.repository.list_retailer_requests(launch_id)
        candidates: list[dict] = []

        for partner in self.repository.distributors.values():
            if partner.market_id != market_id or partner.sku_id != launch.sku_id:
                continue

            assigned = [item for item in history if item.partner_id == partner.id]
            accepted = sum(item.status in {"ACCEPTED", "ALLOCATED", "DISPATCHED", "DELIVERED"} for item in assigned)
            delivered = sum(item.status == "DELIVERED" for item in assigned)
            acceptance_rate = round(accepted / len(assigned) * 100, 1) if assigned else None
            delivery_rate = round(delivered / accepted * 100, 1) if accepted else None

            reserved_outlet_ids = {
                item.outlet_id
                for item in assigned
                if item.status in {"ALLOCATED", "DISPATCHED"}
            }
            reserved_delivery_outlets = len(reserved_outlet_ids)
            remaining_delivery_capacity = max(
                partner.delivery_capacity_outlets - reserved_delivery_outlets,
                0,
            )

            stock_ok = partner.available_stock_qty >= partner.required_stock_qty
            capacity_ok = remaining_delivery_capacity >= required_outlets
            eligible = stock_ok and capacity_ok
            reasons = [
                "Market and mission SKU match.",
                (
                    f"Declared stock threshold met: {partner.available_stock_qty:,} / {partner.required_stock_qty:,} stock units."
                    if stock_ok else
                    f"Declared stock is below threshold: {partner.available_stock_qty:,} / {partner.required_stock_qty:,} stock units."
                ),
                (
                    f"Delivery capacity covers {required_outlets} selected outlets: {remaining_delivery_capacity} free of {partner.delivery_capacity_outlets} total; {reserved_delivery_outlets} already allocated or in transit."
                    if capacity_ok else
                    f"Capacity shortfall: {remaining_delivery_capacity} free of {partner.delivery_capacity_outlets} total; {reserved_delivery_outlets} already allocated or in transit, for {required_outlets} selected outlets."
                ),
                (
                    f"Observed delivery completion: {delivery_rate:.1f}%."
                    if delivery_rate is not None else
                    "No accepted/delivered request history is recorded."
                ),
                (
                    f"Observed request acceptance: {acceptance_rate:.1f}%."
                    if acceptance_rate is not None else
                    "No assigned request history is recorded."
                ),
            ]
            stock_ratio = partner.available_stock_qty / partner.required_stock_qty if partner.required_stock_qty > 0 else 0.0
            capacity_ratio = remaining_delivery_capacity / max(required_outlets, 1)

            candidates.append({
                "partner_id": partner.id,
                "name": partner.name,
                "market_id": partner.market_id,
                "sku_id": partner.sku_id,
                "available_stock_qty": partner.available_stock_qty,
                "required_stock_qty": partner.required_stock_qty,
                "delivery_capacity_outlets": partner.delivery_capacity_outlets,
                "reserved_delivery_outlets": reserved_delivery_outlets,
                "remaining_delivery_capacity_outlets": remaining_delivery_capacity,
                "required_delivery_outlets": required_outlets,
                "stock_threshold_met": stock_ok,
                "capacity_sufficient": capacity_ok,
                "eligible": eligible,
                "assigned_requests": len(assigned),
                "accepted_requests": accepted,
                "delivered_requests": delivered,
                "acceptance_rate_percent": acceptance_rate,
                "delivery_completion_rate_percent": delivery_rate,
                "stock_headroom_ratio": round(stock_ratio, 2),
                "capacity_headroom_ratio": round(capacity_ratio, 2),
                "reasons": reasons,
                "data_label": "SYNTHETIC DEMO PARTNER PROFILE",
            })

        # No opaque composite score. Rank by eligibility, observed delivery,
        # acceptance, capacity headroom and stock headroom.
        candidates.sort(key=lambda item: (
            -int(item["eligible"]),
            -(item["delivery_completion_rate_percent"] if item["delivery_completion_rate_percent"] is not None else 0),
            -(item["acceptance_rate_percent"] if item["acceptance_rate_percent"] is not None else 0),
            -item["capacity_headroom_ratio"],
            -item["stock_headroom_ratio"],
            item["name"].casefold(),
        ))
        for rank, candidate in enumerate(candidates, start=1):
            candidate["rank"] = rank

        recommended = next((item["partner_id"] for item in candidates if item["eligible"]), None)
        return {
            "launch_id": launch_id,
            "market_id": market_id,
            "sku_id": launch.sku_id,
            "request_ids": unique_ids,
            "selected_outlet_count": required_outlets,
            "requested_quantity_cartons": sum(item.quantity for item in orders),
            "recommended_partner_id": recommended,
            "stock_unit_note": (
                "Partner stock is recorded in stock units while retailer requests are in cartons. "
                "No units-per-carton conversion is configured. Matching checks the partner's declared "
                "stock threshold and outlet capacity; it does not claim stock exactly covers the selected cartons."
            ),
            "candidates": candidates,
            "data_label": "SYNTHETIC DEMO â€” MATCHING INPUTS AND PARTNER PROFILES",
        }