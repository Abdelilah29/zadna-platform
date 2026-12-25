from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.db import get_db
from app.core.errors import AppError
from app.models.enums import OrderStatus, UserRole
from app.models.identity import User
from app.schemas.common import PaginationEnvelope
from app.schemas.orders import (
    CheckoutRequest,
    CheckoutResponse,
    OrderOut,
    OrderRatingCreate,
    OrderRatingOut,
    TransitionRequest,
    TransitionResponse,
)
from app.services import order_service

router = APIRouter(tags=["Orders & Sub-Orders"])


@router.post(
    "/orders",
    response_model=CheckoutResponse,
    status_code=status.HTTP_201_CREATED,
)
def checkout(
    payload: CheckoutRequest,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    if not idempotency_key or not idempotency_key.strip():
        raise AppError(
            400,
            "BAD_REQUEST",
            "Idempotency-Key header is required for checkout",
        )
    result, created = order_service.checkout_cart(
        db=db,
        customer=current_user,
        payload=payload,
        idempotency_key=idempotency_key,
    )
    if not created:
        response.status_code = status.HTTP_200_OK
    return result


@router.get("/orders/my", response_model=PaginationEnvelope[OrderOut])
def list_my_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[OrderOut]:
    return order_service.list_customer_orders(db, current_user, status_filter, page, page_size)


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    return order_service.get_order_detail(db, order_id, current_user)


@router.post("/sub-orders/{sub_order_id}/transitions", response_model=TransitionResponse)
def transition_sub_order(
    sub_order_id: UUID,
    payload: TransitionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransitionResponse:
    return order_service.transition_sub_order(db, sub_order_id, current_user, payload)


@router.post(
    "/orders/{order_id}/rating",
    response_model=OrderRatingOut,
    status_code=status.HTTP_201_CREATED,
)
def rate_order(
    order_id: UUID,
    payload: OrderRatingCreate,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> OrderRatingOut:
    return order_service.rate_order(db, order_id, current_user, payload)
