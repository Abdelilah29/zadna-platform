from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import OrderStatus, UserRole
from app.models.identity import User
from app.schemas.logistics import (
    DeliveryAssignedOut,
    DeliveryAvailabilityOut,
    DeliveryAvailabilityRequest,
    DeliveryConfirmOut,
    DeliveryConfirmRequest,
    DeliveryFailOut,
    DeliveryFailRequest,
    DeliveryStartOut,
    DeliverySummaryOut,
)
from app.services import delivery_service

router = APIRouter(prefix="/deliveries", tags=["Delivery Agent"])


@router.get("/assigned", response_model=list[DeliveryAssignedOut])
def get_assigned_deliveries(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> list[DeliveryAssignedOut]:
    return delivery_service.list_assigned_deliveries(db, current_user, status_filter)


@router.post("/{order_id}/start", response_model=DeliveryStartOut)
def start_delivery(
    order_id: UUID,
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> DeliveryStartOut:
    return delivery_service.start_delivery(db, order_id, current_user)


@router.post("/{order_id}/confirm", response_model=DeliveryConfirmOut)
def confirm_delivery(
    order_id: UUID,
    payload: DeliveryConfirmRequest,
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> DeliveryConfirmOut:
    return delivery_service.confirm_delivery(db, order_id, current_user, payload)


@router.post("/{order_id}/fail", response_model=DeliveryFailOut)
def fail_delivery(
    order_id: UUID,
    payload: DeliveryFailRequest,
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> DeliveryFailOut:
    return delivery_service.fail_delivery(db, order_id, current_user, payload)


@router.patch("/availability", response_model=DeliveryAvailabilityOut)
def update_availability(
    payload: DeliveryAvailabilityRequest,
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> DeliveryAvailabilityOut:
    return delivery_service.set_agent_availability(db, current_user, payload.is_available)


@router.get("/summary", response_model=DeliverySummaryOut)
def get_summary(
    current_user: User = Depends(require_roles(UserRole.DELIVERY_AGENT)),
    db: Session = Depends(get_db),
) -> DeliverySummaryOut:
    return delivery_service.get_delivery_summary(db, current_user)
