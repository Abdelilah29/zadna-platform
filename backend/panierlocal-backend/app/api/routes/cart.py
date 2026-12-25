from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import UserRole
from app.models.identity import User
from app.schemas.shopping import CartItemUpsertRequest, CartOut
from app.services import cart_service

router = APIRouter(prefix="/cart", tags=["Cart"])


@router.get("", response_model=CartOut)
def get_cart(
    wilaya_code: int | None = Query(default=None, ge=1, le=58),
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> CartOut:
    return cart_service.get_cart(db, current_user.id, wilaya_code)


@router.put("/items", response_model=CartOut)
def upsert_cart_item(
    payload: CartItemUpsertRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> CartOut:
    return cart_service.upsert_cart_item(db, current_user.id, payload)


@router.delete("/items/{product_id}", response_model=CartOut)
def remove_cart_item(
    product_id: UUID,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> CartOut:
    return cart_service.remove_cart_item(db, current_user.id, product_id)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def clear_cart(
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> None:
    cart_service.clear_cart(db, current_user.id)
