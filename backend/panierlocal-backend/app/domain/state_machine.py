from dataclasses import dataclass

TERMINAL_STATES: frozenset[str] = frozenset({"REJECTED", "CANCELLED", "DELIVERED"})

# Decision D1 actor matrix: (from_status, to_status) -> allowed roles
TRANSITION_ACTORS: dict[tuple[str, str], frozenset[str]] = {
    ("PENDING", "CONFIRMED"): frozenset({"SUPPLIER"}),
    ("PENDING", "REJECTED"): frozenset({"SUPPLIER"}),
    ("PENDING", "CANCELLED"): frozenset({"CUSTOMER", "ADMIN"}),
    ("CONFIRMED", "PREPARING"): frozenset({"SUPPLIER", "LOCAL_MGR"}),
    ("CONFIRMED", "CANCELLED"): frozenset({"CUSTOMER", "ADMIN"}),
    ("PREPARING", "READY"): frozenset({"SUPPLIER", "LOCAL_MGR"}),
    ("READY", "OUT_FOR_DELIVERY"): frozenset({"DELIVERY_AGENT"}),
    ("OUT_FOR_DELIVERY", "DELIVERED"): frozenset({"DELIVERY_AGENT"}),
}

TRANSITION_ORDER: tuple[str, ...] = (
    "CONFIRMED",
    "REJECTED",
    "PREPARING",
    "READY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
)


@dataclass(frozen=True)
class TransitionCheckResult:
    allowed: bool
    error_code: str | None = None  # "ILLEGAL_TRANSITION" | "FORBIDDEN"
    http_status: int | None = None
    message: str | None = None


def check_transition(
    from_status: str,
    to_status: str,
    actor_role: str,
    is_authorized_for_resource: bool,
) -> TransitionCheckResult:
    key = (from_status, to_status)
    allowed_roles = TRANSITION_ACTORS.get(key)
    if allowed_roles is None:
        return TransitionCheckResult(
            allowed=False,
            error_code="ILLEGAL_TRANSITION",
            http_status=409,
            message=f"Transition from {from_status} to {to_status} is not allowed",
        )
    if actor_role not in allowed_roles or not is_authorized_for_resource:
        return TransitionCheckResult(
            allowed=False,
            error_code="FORBIDDEN",
            http_status=403,
            message=f"Role {actor_role} cannot perform transition {from_status} -> {to_status}",
        )
    return TransitionCheckResult(allowed=True)


def allowed_transitions(
    current_status: str,
    actor_role: str,
    is_authorized_for_resource: bool,
    all_active_ready: bool = True,
    has_assigned_agent: bool = True,
) -> list[str]:
    if current_status in TERMINAL_STATES or not is_authorized_for_resource:
        return []
    result: list[str] = []
    for target in TRANSITION_ORDER:
        roles = TRANSITION_ACTORS.get((current_status, target))
        if roles is None or actor_role not in roles:
            continue
        if target == "OUT_FOR_DELIVERY" and (not all_active_ready or not has_assigned_agent):
            continue
        result.append(target)
    return result
