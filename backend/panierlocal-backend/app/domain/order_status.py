INACTIVE_SUB_ORDER_STATUSES: frozenset[str] = frozenset({"REJECTED", "CANCELLED"})

STATUS_RANK: dict[str, int] = {
    "PENDING": 0,
    "CONFIRMED": 1,
    "PREPARING": 2,
    "READY": 3,
    "OUT_FOR_DELIVERY": 4,
    "DELIVERED": 5,
}


def derive_order_status(sub_order_statuses: list[str]) -> str:
    active = [s for s in sub_order_statuses if s not in INACTIVE_SUB_ORDER_STATUSES]
    if not active:
        return "CANCELLED"
    return min(active, key=lambda s: STATUS_RANK[s])
