from datetime import datetime
from decimal import Decimal


def compute_inventory_status(
    available_qty: Decimal,
    min_threshold: Decimal,
) -> str:
    if available_qty <= 0:
        return "OUT_OF_STOCK"
    if available_qty <= min_threshold:
        return "LOW_STOCK"
    return "AVAILABLE"


def compute_availability(
    local_available_qty: Decimal,
    rdc_available_qty: Decimal,
) -> str:
    if local_available_qty > 0:
        return "IN_STOCK"
    if rdc_available_qty > 0:
        return "COMING_SOON"
    return "UNAVAILABLE"


def merge_harvested_at(
    existing_available: Decimal,
    existing_harvested_at: datetime | None,
    incoming_harvested_at: datetime | None,
) -> datetime | None:
    """Decision D6 / ADR-1: when stock is received into a non-empty inventory,
    keep the older harvested_at date (conservative for anti-gaspi).
    """
    if incoming_harvested_at is None:
        return existing_harvested_at
    if existing_available <= 0 or existing_harvested_at is None:
        return incoming_harvested_at
    return min(existing_harvested_at, incoming_harvested_at)
