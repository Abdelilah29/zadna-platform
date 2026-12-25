from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.db import get_db
from app.models.enums import SubOrderStatus, UserRole
from app.models.identity import User
from app.schemas.catalog import (
    SupplierProductCreate,
    SupplierProductOut,
    SupplierProductUpdate,
)
from app.schemas.common import PaginationEnvelope
from app.schemas.orders import SupplierDashboardOut, SupplierSubOrderOut
from app.services import catalog_service, order_service

router = APIRouter(prefix="/suppliers", tags=["Supplier Portal"])


@router.get("/dashboard", response_model=SupplierDashboardOut)
def supplier_dashboard(
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> SupplierDashboardOut:
    return order_service.get_supplier_dashboard(db, current_user)


@router.get("/products", response_model=PaginationEnvelope[SupplierProductOut])
def list_my_products(
    q: str | None = None,
    category: str | None = None,
    is_active: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[SupplierProductOut]:
    return catalog_service.list_supplier_products(
        db,
        current_user.id,
        page,
        page_size,
        q=q,
        category_slug=category,
        is_active=is_active,
    )


@router.post(
    "/products",
    response_model=SupplierProductOut,
    status_code=status.HTTP_201_CREATED,
)
def create_my_product(
    payload: SupplierProductCreate,
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> SupplierProductOut:
    return catalog_service.create_supplier_product(db, current_user, payload)


@router.patch("/products/{product_id}", response_model=SupplierProductOut)
def update_my_product(
    product_id: UUID,
    payload: SupplierProductUpdate,
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> SupplierProductOut:
    return catalog_service.update_supplier_product(db, current_user.id, product_id, payload)


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_my_product(
    product_id: UUID,
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> None:
    catalog_service.deactivate_supplier_product(db, current_user.id, product_id)


@router.get("/sub-orders", response_model=PaginationEnvelope[SupplierSubOrderOut])
def list_my_sub_orders(
    status_filter: SubOrderStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.SUPPLIER)),
    db: Session = Depends(get_db),
) -> PaginationEnvelope[SupplierSubOrderOut]:
    return order_service.list_supplier_sub_orders(db, current_user, status_filter, page, page_size)
